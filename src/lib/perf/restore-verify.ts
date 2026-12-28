/**
 * المرحلة 7 — التحقق الفعلي من سلامة البيانات بعد الاستعادة (DR).
 * -----------------------------------------------------------------
 * منطق حتمي قابل للاختبار: مقارنة بصمة نقطة الاستعادة بالحالة الحالية
 * (عدد السجلات + مجموع تحقّق للحقول الحرجة) وإصدار تقرير سلامة.
 */

export interface TableFingerprint {
  table: string;
  rows: number;
  checksum: string;
}

/** بصمة مستقرة لمجموعة سجلات (ترتيب مستقل عن ترتيب الاستعلام). */
export function fingerprintRows(table: string, rows: Array<Record<string, unknown>>, keys?: string[]): TableFingerprint {
  const cols = keys ?? (rows[0] ? Object.keys(rows[0]).sort() : []);
  const lines = rows
    .map((r) => cols.map((c) => `${c}=${normalize(r[c])}`).join("|"))
    .sort();
  return { table, rows: rows.length, checksum: hash(lines.join("\n")) };
}

function normalize(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") return String(Number(v.toFixed(4)));
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") return JSON.stringify(v);
  return String(v).trim();
}

/** FNV-1a 32-bit — سريع وحتمي، يكفي لمقارنة السلامة. */
function hash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export interface RestoreVerification {
  ok: boolean;
  tables: Array<{
    table: string;
    expectedRows: number;
    actualRows: number;
    expectedChecksum: string;
    actualChecksum: string;
    match: boolean;
  }>;
  problems: string[];
}

/** مقارنة بصمة ما قبل الاستعادة (المخزنة في نقطة الاستعادة) بما بعدها. */
export function verifyRestore(
  expected: TableFingerprint[],
  actual: TableFingerprint[],
): RestoreVerification {
  const actualMap = new Map(actual.map((a) => [a.table, a]));
  const problems: string[] = [];
  const tables = expected.map((e) => {
    const a = actualMap.get(e.table) ?? { table: e.table, rows: -1, checksum: "" };
    const match = a.rows === e.rows && a.checksum === e.checksum;
    if (!match) {
      problems.push(
        a.rows === -1
          ? `الجدول ${e.table} غير موجود بعد الاستعادة.`
          : `عدم تطابق في ${e.table}: متوقع ${e.rows} سجل (${e.checksum}) والفعلي ${a.rows} (${a.checksum}).`,
      );
    }
    return {
      table: e.table,
      expectedRows: e.rows,
      actualRows: a.rows,
      expectedChecksum: e.checksum,
      actualChecksum: a.checksum,
      match,
    };
  });
  return { ok: problems.length === 0, tables, problems };
}
