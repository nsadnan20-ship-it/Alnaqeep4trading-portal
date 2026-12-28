/**
 * بيئة أونكس المعزولة — دوال الخادم.
 * كل الكتابة والقراءة تتم حصريًا داخل جداول `onyx_datasets` و`onyx_dataset_rows`
 * (Sandbox) ولا تمس أي جدول تشغيلي. المطابقة مع المخزون الحي عملية صريحة
 * منفصلة عبر `onyx_reconcile_preview` / `onyx_reconcile_apply`.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/rbac-guard";

const rowSchema = z.object({
  kind: z.enum(["products", "stock", "sales", "purchases", "customers"]),
  sku: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  warehouse: z.string().nullable().optional(),
  customer: z.string().nullable().optional(),
  supplier: z.string().nullable().optional(),
  quantity: z.number().nullable().optional(),
  price: z.number().nullable().optional(),
  cost: z.number().nullable().optional(),
  amount: z.number().nullable().optional(),
  doc_date: z.string().nullable().optional(),
});

export type OnyxSandboxRow = z.infer<typeof rowSchema>;

export interface OnyxDiffItem {
  sku: string;
  name: string | null;
  live_qty: number;
  file_qty: number;
  diff: number;
  value_diff: number;
}

export interface OnyxReconcileSummary {
  dataset_id?: string;
  total_records?: number;
  matched?: number;
  unchanged?: number;
  modified?: number;
  new_records?: number;
  ambiguous?: number;
  missing_in_file?: number;
  qty_diff_total?: number;
  value_diff_total?: number;
  applied?: number;
  snapshot_id?: string;
  run_id?: string;
  diff_items?: OnyxDiffItem[];
  errors?: { sku: string; matches: number; error: string }[];
}

export const createOnyxDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().min(1).max(160),
        file_name: z.string().max(255).nullable().optional(),
        kind: z.string().max(40).default("mixed"),
        notes: z.string().max(500).nullable().optional(),
        rows: z.array(rowSchema).min(1).max(20000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-dataset-create");
    const { supabase, userId } = context;

    const { data: ds, error } = await supabase
      .from("onyx_datasets")
      .insert({
        name: data.name,
        file_name: data.file_name ?? null,
        kind: data.kind,
        notes: data.notes ?? null,
        row_count: data.rows.length,
        created_by: userId,
      })
      .select("id")
      .single();
    if (error || !ds) throw new Error(error?.message ?? "dataset_create_failed");

    const CHUNK = 1000;
    for (let i = 0; i < data.rows.length; i += CHUNK) {
      const chunk = data.rows.slice(i, i + CHUNK).map((r) => ({
        dataset_id: ds.id,
        kind: r.kind,
        sku: r.sku ?? null,
        name: r.name ?? null,
        category: r.category ?? null,
        warehouse: r.warehouse ?? null,
        customer: r.customer ?? null,
        supplier: r.supplier ?? null,
        quantity: r.quantity ?? null,
        price: r.price ?? null,
        cost: r.cost ?? null,
        amount: r.amount ?? null,
        doc_date: r.doc_date ?? null,
      }));
      const { error: rowsErr } = await supabase.from("onyx_dataset_rows").insert(chunk);
      if (rowsErr) throw new Error(rowsErr.message);
    }

    await supabase.from("onyx_datasets").update({ analyzed_at: new Date().toISOString() }).eq("id", ds.id);
    return { dataset_id: ds.id as string, rows: data.rows.length };
  });

export const listOnyxDatasets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-dataset-list");
    const { data, error } = await context.supabase
      .from("onyx_datasets")
      .select("id, name, file_name, kind, row_count, analyzed_at, created_at, source_label")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getOnyxDatasetRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dataset_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-dataset-read");
    const { data: rows, error } = await context.supabase
      .from("onyx_dataset_rows")
      .select("kind, sku, name, category, warehouse, customer, supplier, quantity, price, cost, amount, doc_date")
      .eq("dataset_id", data.dataset_id)
      .limit(20000);
    if (error) throw new Error(error.message);
    return (rows ?? []) as OnyxSandboxRow[];
  });

export const deleteOnyxDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dataset_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-dataset-delete");
    const { error } = await context.supabase.from("onyx_datasets").delete().eq("id", data.dataset_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** مطابقة المخزون: قراءة فقط — لا تعديل على البيانات التشغيلية. */
export const previewOnyxReconcile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dataset_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-reconcile-preview");
    const { data: res, error } = await (context.supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)("onyx_reconcile_preview", { _dataset_id: data.dataset_id });
    if (error) throw new Error(error.message);
    await context.supabase.from("onyx_reconcile_runs").insert({
      dataset_id: data.dataset_id,
      mode: "preview",
      summary: (res ?? {}) as never,
      created_by: context.userId,
    });
    return JSON.parse(JSON.stringify(res ?? {})) as OnyxReconcileSummary;
  });

/** التطبيق الصريح: هذه هي العملية الوحيدة التي تنقل أرقام أونكس إلى المخزون الحي. */
export const applyOnyxReconcile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dataset_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-reconcile-apply");
    const { data: res, error } = await (context.supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)("onyx_reconcile_apply", { _dataset_id: data.dataset_id });
    if (error) throw new Error(error.message);
    return JSON.parse(JSON.stringify(res ?? {})) as OnyxReconcileSummary;
  });

export const listOnyxReconcileRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context as never, "onyx.manage", "onyx-reconcile-log");
    const { data, error } = await context.supabase
      .from("onyx_reconcile_runs")
      .select("id, dataset_id, mode, summary, snapshot_id, created_at, source_label")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
