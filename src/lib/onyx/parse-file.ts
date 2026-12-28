/**
 * محوّل ملفات أونكس إلى صفوف البيئة المعزولة.
 * يستخدم قاموس الحقول الموحّد للمطابقة الذكية للأعمدة، ثم يبني صفوفًا
 * موحّدة تُخزَّن في `onyx_dataset_rows` فقط — بلا أي مساس بالبيانات الحية.
 */
import { readSheetRecords, readSheetNames } from "@/lib/platform/sheets";
import { matchHeaders } from "@/lib/platform/fields";
import type { OnyxRow, OnyxRowKind } from "./sandbox-analysis";

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const x = Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(x) ? x : null;
};
const txt = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, 240) : null;
};
const toDate = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const d = new Date(Date.UTC(1899, 11, 30) as unknown as number);
    d.setUTCDate(d.getUTCDate() + Math.trunc(v));
    return d.toISOString().slice(0, 10);
  }
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

export type OnyxKindChoice = OnyxRowKind | "auto";

/** استنتاج نوع البيانات من الحقول المكتشفة داخل الورقة. */
export function inferKind(fields: Set<string>, sheetName: string): OnyxRowKind {
  const s = sheetName.toLowerCase();
  if (/(مبيع|فوات|sale|invoice)/i.test(sheetName) || /sale|invoice/.test(s)) return "sales";
  if (/(مشتر|مورد|purchase|vendor|supplier)/i.test(sheetName)) return "purchases";
  if (/(عمل|ذمم|customer|client)/i.test(sheetName)) return "customers";
  if (/(مخزون|رصيد|جرد|stock|inventory)/i.test(sheetName)) return "stock";
  if (fields.has("customer_name") || fields.has("customer_code")) return "sales";
  if (fields.has("supplier_name") || fields.has("supplier_code")) return "purchases";
  if ((fields.has("price") || fields.has("price_retail") || fields.has("cost")) && fields.has("name")) return "products";
  if (fields.has("stock") || fields.has("quantity")) return "stock";
  return "products";
}

export interface ParsedOnyxFile {
  rows: OnyxRow[];
  sheets: { name: string; rows: number; kind: OnyxRowKind }[];
  unmatchedHeaders: string[];
}

/** تحليل ملف Excel/CSV بالكامل (كل الأوراق) إلى صفوف معزولة. */
export async function parseOnyxFile(file: File, kindChoice: OnyxKindChoice = "auto"): Promise<ParsedOnyxFile> {
  const names = await readSheetNames(file);
  const out: OnyxRow[] = [];
  const sheets: ParsedOnyxFile["sheets"] = [];
  const unmatched = new Set<string>();

  for (const sheet of names) {
    const records = await readSheetRecords(file, { sheet });
    if (!records.length) continue;
    const headers = Object.keys(records[0] ?? {});
    const { map, unmatched: um } = matchHeaders(headers);
    um.forEach((h) => unmatched.add(h));
    const fields = new Set(Object.values(map));
    const kind = kindChoice === "auto" ? inferKind(fields, sheet) : kindChoice;

    const inv = new Map<string, string>();
    for (const [header, field] of Object.entries(map)) if (!inv.has(field)) inv.set(field, header);
    const pick = (field: string, r: Record<string, unknown>) => {
      const h = inv.get(field);
      return h ? r[h] : undefined;
    };

    let count = 0;
    for (const r of records as Record<string, unknown>[]) {
      const sku = txt(pick("sku", r) ?? pick("barcode", r));
      const name = txt(pick("name", r));
      const quantity =
        num(pick("quantity", r)) ?? num(pick("stock", r)) ?? num(pick("qty_out", r)) ?? num(pick("qty_in", r));
      const price = num(pick("price", r)) ?? num(pick("price_retail", r)) ?? num(pick("price_wholesale", r));
      const cost = num(pick("cost", r));
      const amount = num(pick("amount", r)) ?? num(pick("balance", r));
      const customer = txt(pick("customer_name", r) ?? pick("customer_code", r) ?? pick("full_name", r));
      const supplier = txt(pick("supplier_name", r) ?? pick("supplier_code", r));
      const doc_date = toDate(pick("movement_date", r) ?? pick("snapshot_date", r) ?? pick("last_deal_date", r));

      if (!sku && !name && !customer && !supplier && quantity == null && amount == null) continue;
      out.push({
        kind,
        sku,
        name,
        category: txt(pick("category", r)),
        warehouse: txt(pick("warehouse", r)),
        customer,
        supplier,
        quantity,
        price,
        cost,
        amount,
        doc_date,
      });
      count += 1;
    }
    sheets.push({ name: sheet, rows: count, kind });
  }

  return { rows: out, sheets, unmatchedHeaders: [...unmatched] };
}
