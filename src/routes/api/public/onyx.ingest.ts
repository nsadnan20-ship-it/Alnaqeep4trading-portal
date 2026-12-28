import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "node:crypto";
import { canonicalizeRows } from "@/lib/platform/ssot";
import {
  apiError,
  apiOk,
  apiMethodNotAllowed,
  apiPreflight,
  bearerToken,
} from "@/lib/api/http";
import {
  ONYX_LIMITS,
  isOnyxDataset,
  type OnyxDataset,
} from "@/lib/integrations/onyx/normalize";


// Isolated Onyx Pro ingest endpoint.
// Auth: bearer API key whose SHA-256 hash matches public.onyx_config.api_key_hash.
// Kill switch: public.onyx_config.enabled = false rejects everything with 423.
// Writes ONLY into ai_sync_batches + ai_*_snapshot (Phase 1.1 tables). No writes
// to any Al-Amri Store core table. Every attempt is logged in onyx_sync_log.

type Dataset = OnyxDataset;

interface Payload {
  dataset: Dataset;
  period_start?: string | null;
  period_end?: string | null;
  notes?: string | null;
  rows: Record<string, unknown>[];
}

// الحدود مصدرها طبقة التكامل الموحّدة (نفس القيم السابقة تمامًا).
const { MAX_ROWS, MAX_PAYLOAD_BYTES, RATE_LIMIT_PER_MIN } = ONYX_LIMITS;

function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/onyx/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const sourceIp =
          request.headers.get("cf-connecting-ip") ||
          request.headers.get("x-forwarded-for") ||
          null;

        const logAttempt = async (
          dataset: string,
          status: "success" | "failed" | "rejected",
          rowsReceived: number,
          rowsWritten: number,
          error?: string,
          meta?: Record<string, unknown>,
        ) => {
          try {
            await supabaseAdmin.from("onyx_sync_log").insert({
              dataset,
              status,
              rows_received: rowsReceived,
              rows_written: rowsWritten,
              source_ip: sourceIp,
              error_message: error ?? null,
              meta: (meta ?? null) as any,
            });
          } catch {
            /* logging must never break the endpoint */
          }
        };

        // 1) Bearer API key
        const bearer = bearerToken(request);
        if (!bearer) {
          await logAttempt("unknown", "rejected", 0, 0, "missing_bearer");
          return apiError(401, "missing_bearer");
        }

        // 2) Load config
        const { data: cfg, error: cfgErr } = await supabaseAdmin
          .from("onyx_config")
          .select("enabled, api_key_hash")
          .limit(1)
          .maybeSingle();
        if (cfgErr || !cfg) {
          await logAttempt("unknown", "failed", 0, 0, "config_missing");
          return apiError(500, "config_missing");
        }
        if (!cfg.enabled) {
          await logAttempt("unknown", "rejected", 0, 0, "integration_disabled");
          return apiError(423, "integration_disabled");
        }
        if (!cfg.api_key_hash) {
          await logAttempt("unknown", "rejected", 0, 0, "no_api_key_configured");
          return apiError(401, "no_api_key_configured");
        }
        if (!safeEqualHex(sha256Hex(bearer), cfg.api_key_hash)) {
          await logAttempt("unknown", "rejected", 0, 0, "invalid_api_key");
          return apiError(401, "invalid_api_key");
        }

        // 3) حد المعدل: 10 طلبات/دقيقة لكل مفتاح (والمفتاح مربوط بالعميل).
        const subject = sha256Hex(bearer).slice(0, 32);
        const { data: allowed } = await supabaseAdmin.rpc("onyx_rate_check" as any, {
          _subject: subject,
          _limit: RATE_LIMIT_PER_MIN,
        });
        if (allowed === false) {
          await logAttempt("unknown", "rejected", 0, 0, "rate_limited");
          return apiError(429, "rate_limited", { limit: RATE_LIMIT_PER_MIN }, { "retry-after": "60" });
        }

        // 4) حد حجم الحمولة: 5 ميغابايت — يُفحص قبل أي تحليل أو كتابة.
        const declared = Number(request.headers.get("content-length") ?? "0");
        if (declared > MAX_PAYLOAD_BYTES) {
          await logAttempt("unknown", "rejected", 0, 0, "payload_too_large");
          return apiError(413, "payload_too_large", { max_bytes: MAX_PAYLOAD_BYTES });
        }

        // 5) Parse payload
        let raw: string;
        try {
          raw = await request.text();
        } catch {
          await logAttempt("unknown", "failed", 0, 0, "unreadable_body");
          return apiError(400, "unreadable_body");
        }
        if (new TextEncoder().encode(raw).length > MAX_PAYLOAD_BYTES) {
          await logAttempt("unknown", "rejected", 0, 0, "payload_too_large");
          return apiError(413, "payload_too_large", { max_bytes: MAX_PAYLOAD_BYTES });
        }

        let body: Payload;
        try {
          body = JSON.parse(raw) as Payload;
        } catch {
          await logAttempt("unknown", "failed", 0, 0, "invalid_json");
          return apiError(400, "invalid_json");
        }
        const dataset = body?.dataset;
        const rows = Array.isArray(body?.rows) ? body.rows : [];
        if (!isOnyxDataset(dataset)) {
          await logAttempt(String(dataset ?? "unknown"), "failed", rows.length, 0, "invalid_dataset");
          return apiError(400, "invalid_dataset");
        }
        if (rows.length === 0) {
          await logAttempt(dataset, "failed", 0, 0, "empty_rows");
          return apiError(400, "empty_rows");
        }
        if (rows.length > MAX_ROWS) {
          await logAttempt(dataset, "rejected", rows.length, 0, "too_many_rows");
          return apiError(413, "too_many_rows", { max: MAX_ROWS });
        }

        // 6) الحماية من التكرار: نفس الحمولة (أو نفس Idempotency-Key) لا تُكتب مرتين.
        const requestId = request.headers.get("idempotency-key");
        const payloadKey = sha256Hex(`${dataset}|${requestId ?? raw}`);
        const { data: prior } = await supabaseAdmin
          .from("onyx_idempotency")
          .select("batch_id, rows_written")
          .eq("payload_key", payloadKey)
          .maybeSingle();
        if (prior) {
          await logAttempt(dataset, "success", rows.length, 0, undefined, {
            idempotent_replay: true,
            batch_id: prior.batch_id,
          });
          return apiOk({ replay: true, batch_id: prior.batch_id, written: prior.rows_written, deduped: 0 });
        }


        // 7) العزل الكامل: كل ما يصل من أونكس يُخزَّن في البيئة التحليلية
        //    المستقلة (onyx_datasets / onyx_dataset_rows) — ولا يُكتب أبدًا
        //    في الجداول التشغيلية ولا في لقطات الذكاء المغذّاة من العمليات.
        const { data: ds, error: dsErr } = await supabaseAdmin
          .from("onyx_datasets")
          .insert({
            name: `${dataset} — ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
            kind: dataset,
            source_label: "onyx_api",
            notes: body.notes ?? "onyx_ingest",
            row_count: rows.length,
          })
          .select("id")
          .single();
        if (dsErr || !ds) {
          await logAttempt(dataset, "failed", rows.length, 0, dsErr?.message ?? "dataset_insert_failed");
          return apiError(500, "dataset_insert_failed");
        }

        try {
          const norm = canonicalizeRows(rows as any[]) as Record<string, unknown>[];
          const pick = (r: Record<string, unknown>, keys: string[]) => {
            for (const k of keys) {
              const v = r[k];
              if (v !== undefined && v !== null && v !== "") return v;
            }
            return null;
          };
          const toNum = (v: unknown): number | null => {
            if (v == null || v === "") return null;
            const x = Number(String(v).replace(/[^\d.-]/g, ""));
            return Number.isFinite(x) ? x : null;
          };
          const toTxt = (v: unknown): string | null => {
            const s = String(v ?? "").trim();
            return s ? s.slice(0, 240) : null;
          };
          const payload = norm.map((r) => ({
            dataset_id: ds.id,
            kind: dataset,
            sku: toTxt(pick(r, ["sku", "code", "item_code", "barcode"])),
            name: toTxt(pick(r, ["name", "item_name", "product_name"])),
            category: toTxt(pick(r, ["category", "group"])),
            warehouse: toTxt(pick(r, ["warehouse", "store", "branch"])),
            customer: toTxt(pick(r, ["customer_name", "customer_code", "customer", "full_name"])),
            supplier: toTxt(pick(r, ["supplier_name", "supplier_code", "supplier"])),
            quantity: toNum(pick(r, ["quantity", "qty", "stock"])),
            price: toNum(pick(r, ["price", "unit_price", "sell_price"])),
            cost: toNum(pick(r, ["cost", "unit_cost"])),
            amount: toNum(pick(r, ["amount", "total", "value"])),
            doc_date: toTxt(pick(r, ["doc_date", "movement_date", "snapshot_date", "date"])),
          }));

          let written = 0;
          for (let i = 0; i < payload.length; i += 1000) {
            const chunk = payload.slice(i, i + 1000);
            const { error: rowsErr } = await supabaseAdmin.from("onyx_dataset_rows").insert(chunk as any);
            if (rowsErr) throw new Error(rowsErr.message);
            written += chunk.length;
          }
          await supabaseAdmin
            .from("onyx_datasets")
            .update({ row_count: written, analyzed_at: new Date().toISOString() })
            .eq("id", ds.id);

          // تثبيت مفتاح عدم التكرار بعد نجاح الكتابة فقط.
          await supabaseAdmin.from("onyx_idempotency").insert({
            payload_key: payloadKey,
            dataset,
            batch_id: ds.id,
            rows_written: written,
            request_id: requestId,
          });
          await logAttempt(dataset, "success", rows.length, written, undefined, { dataset_id: ds.id });
          return apiOk({ dataset_id: ds.id, written, isolated: true });
        } catch (e: any) {
          await logAttempt(dataset, "failed", rows.length, 0, e?.message ?? "insert_failed", {
            dataset_id: ds.id,
          });
          return apiError(500, "insert_failed", { detail: e?.message ?? null });
        }
      },
      OPTIONS: () => apiPreflight(),
      GET: () => apiMethodNotAllowed(),
    },
  },
});
