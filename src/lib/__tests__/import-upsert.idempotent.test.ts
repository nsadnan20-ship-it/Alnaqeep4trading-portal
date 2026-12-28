// =============================================================================
// Idempotency guarantee test for the Unified Import Engine.
// Re-importing the same file (products / prices / stock) MUST NOT create
// duplicates or drift row counts across runs.
// =============================================================================
import { describe, it, expect } from "vitest";
import {
  runImportJob,
  normalizeRow,
  dedupeRows,
  prepareUpsertBatch,
  onConflictOf,
} from "../import-upsert";

/**
 * Minimal in-memory Supabase-shaped fake that records every RPC + write so the
 * test can assert idempotency independently of the real database.
 */
function makeFakeClient() {
  const state = {
    // Simulated tables keyed by their unique key.
    tables: new Map<string, Map<string, any>>(),
    jobs: [] as any[],
    jobRows: [] as any[],
    rpcCalls: [] as Array<{ fn: string; args: any }>,
  };

  const client: any = {
    from(table: string) {
      return {
        insert(payload: any) {
          if (table === "import_jobs") {
            const id = `job-${state.jobs.length + 1}`;
            const row = { id, ...payload };
            state.jobs.push(row);
            return {
              select: () => ({
                single: async () => ({ data: { id }, error: null }),
              }),
            };
          }
          if (table === "import_job_rows") {
            state.jobRows.push(...(Array.isArray(payload) ? payload : [payload]));
            return Promise.resolve({ data: null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        update(patch: any) {
          return {
            eq: async () => {
              const job = state.jobs.find((j) => j.id === patch?.id);
              if (job) Object.assign(job, patch);
              return { data: null, error: null };
            },
          };
        },
        select() {
          return {
            eq: () => ({
              maybeSingle: async () => ({ data: { status: "running" }, error: null }),
            }),
          };
        },
      };
    },
    async rpc(fn: string, args: any) {
      state.rpcCalls.push({ fn, args });
      if (fn === "import_acquire_lock") return { data: true, error: null };
      if (fn === "import_release_lock") return { data: true, error: null };
      if (fn === "import_job_finalize") return { data: true, error: null };
      if (fn === "import_upsert_chunk") {
        const { _table, _rows, _on_conflict } = args;
        const keys = String(_on_conflict).split(",");
        const tbl = state.tables.get(_table) ?? new Map<string, any>();
        let inserted = 0;
        let updated = 0;
        for (const r of _rows as any[]) {
          const k = keys.map((c) => String(r[c] ?? "")).join("\u0001");
          if (tbl.has(k)) {
            // Partial update semantics — merge, mimicking COALESCE.
            const prev = tbl.get(k);
            const merged = { ...prev };
            for (const [col, val] of Object.entries(r)) {
              if (val !== null && val !== undefined && val !== "") merged[col] = val;
            }
            tbl.set(k, merged);
            updated++;
          } else {
            tbl.set(k, { ...r });
            inserted++;
          }
        }
        state.tables.set(_table, tbl);
        return { data: { inserted, updated }, error: null };
      }
      return { data: null, error: null };
    },
  };
  return { client, state };
}

describe("Unified Import Engine — pure helpers", () => {
  it("normalizeRow fills nullable key columns with sentinels", () => {
    const r = normalizeRow("ai_stock_snapshot", { sku: "A", warehouse: null, quantity: 10 } as any);
    expect(r.warehouse).toBe("");
  });

  it("dedupeRows collapses duplicate keys with last-write-wins", () => {
    const rows = [
      { sku: "A", warehouse: "W1", quantity: 1 },
      { sku: "A", warehouse: "W1", quantity: 5 },
      { sku: "B", warehouse: "W1", quantity: 2 },
    ];
    const norm = rows.map((r) => normalizeRow("ai_stock_snapshot", r as any));
    const { unique, duplicated } = dedupeRows("ai_stock_snapshot", norm);
    expect(duplicated).toBe(1);
    expect(unique).toHaveLength(2);
    expect(unique.find((r: any) => r.sku === "A")!.quantity).toBe(5);
  });

  it("prepareUpsertBatch exposes the correct onConflict for products", () => {
    const p = prepareUpsertBatch("products", [{ sku: "X", name: "n1" }]);
    expect(p.onConflict).toBe("sku");
    expect(onConflictOf("product_prices")).toBe("product_id,tier");
  });
});

describe("Unified Import Engine — idempotent re-import (products / prices / stock)", () => {
  const PRODUCTS = [
    { sku: "SKU-1", name: "منتج 1", stock: 10 },
    { sku: "SKU-2", name: "منتج 2", stock: 20 },
    { sku: "SKU-3", name: "منتج 3", stock: 30 },
    // In-file duplicate: last write should win, no error thrown.
    { sku: "SKU-1", name: "منتج 1 - محدّث", stock: 11 },
  ];
  const PRICES = [
    { product_id: "p1", tier: "wholesale_wholesale", price: 100 },
    { product_id: "p1", tier: "wholesale", price: 110 },
    { product_id: "p1", tier: "retail", price: 120 },
    { product_id: "p2", tier: "retail", price: 200 },
  ];
  const STOCK = [
    { sku: "SKU-1", warehouse: "3", quantity: 50 },
    { sku: "SKU-2", warehouse: "3", quantity: 60 },
    { sku: "SKU-3", warehouse: null, quantity: 70 }, // exercises nullable-key sentinel
  ];

  async function runTwice(table: string, rows: any[]) {
    const { client, state } = makeFakeClient();
    const first = await runImportJob({ client, table, rows, source: "test" });
    const sizeAfterFirst = state.tables.get(table)!.size;
    const second = await runImportJob({ client, table, rows, source: "test" });
    const sizeAfterSecond = state.tables.get(table)!.size;
    return { first, second, sizeAfterFirst, sizeAfterSecond, state };
  }

  it("products: second import updates existing rows, inserts zero new ones", async () => {
    const { first, second, sizeAfterFirst, sizeAfterSecond } = await runTwice("products", PRODUCTS);
    // 4 rows in file collapse to 3 unique SKUs
    expect(first.deduped).toBe(1);
    expect(first.inserted).toBe(3);
    expect(first.updated).toBe(0);
    expect(sizeAfterFirst).toBe(3);
    // second run must NOT grow the table and must NOT insert anything new
    expect(sizeAfterSecond).toBe(3);
    expect(second.inserted).toBe(0);
    expect(second.updated).toBe(3);
    expect(second.deduped).toBe(1);
  });

  it("product_prices: repeated imports keep the same 4 rows (product_id,tier)", async () => {
    const { first, second, sizeAfterFirst, sizeAfterSecond } = await runTwice("product_prices", PRICES);
    expect(first.inserted).toBe(4);
    expect(sizeAfterFirst).toBe(4);
    expect(sizeAfterSecond).toBe(4);
    expect(second.inserted).toBe(0);
    expect(second.updated).toBe(4);
  });

  it("ai_stock_snapshot: nullable warehouse still yields stable unique keys", async () => {
    const { first, second, sizeAfterFirst, sizeAfterSecond } = await runTwice("ai_stock_snapshot", STOCK);
    expect(sizeAfterFirst).toBe(3);
    expect(second.inserted).toBe(0);
    expect(sizeAfterSecond).toBe(3);
    expect(first.inserted + second.updated).toBe(6); // 3 inserts + 3 updates across the two runs
  });

  it("running the SAME file three times converges to the same table state", async () => {
    const { client, state } = makeFakeClient();
    for (let i = 0; i < 3; i++) {
      await runImportJob({ client, table: "products", rows: PRODUCTS, source: "test" });
    }
    expect(state.tables.get("products")!.size).toBe(3);
  });
});
