/**
 * تقرير جودة البيانات — المرحلة السابعة (بند 9)
 * ---------------------------------------------
 * يُنتَج بعد كل عملية تحقق/استيراد ويُخزَّن ضمن `import_jobs.meta.quality`.
 */
import type { ImportKey } from "@/lib/import-upsert";

export interface ColumnQuality {
  column: string;
  filled: number;
  empty: number;
  fillRate: number;
  distinct: number;
}

export interface DataQualityReport {
  rowsRead: number;
  rowsValid: number;
  rowsRejected: number;
  duplicatesInFile: number;
  missingKeyValues: number;
  emptyCells: number;
  totalCells: number;
  columns: ColumnQuality[];
  /** 0-100 */
  score: number;
  notes: string[];
  generatedAt: string;
}

export interface QualityInput {
  rows: readonly Record<string, unknown>[];
  valid: readonly Record<string, unknown>[];
  rejected: number;
  duplicates: number;
  key?: ImportKey | null;
}

const isEmpty = (v: unknown) => v == null || (typeof v === "string" && v.trim() === "");

export function buildQualityReport(input: QualityInput): DataQualityReport {
  const { rows, valid, rejected, duplicates, key } = input;
  const cols = new Set<string>();
  for (const r of rows.slice(0, 500)) for (const k of Object.keys(r)) cols.add(k);

  const columns: ColumnQuality[] = [];
  let emptyCells = 0;
  let totalCells = 0;
  for (const c of cols) {
    let filled = 0;
    const distinct = new Set<string>();
    for (const r of rows) {
      const v = r[c];
      totalCells++;
      if (isEmpty(v)) emptyCells++;
      else {
        filled++;
        if (distinct.size < 5000) distinct.add(String(v));
      }
    }
    columns.push({
      column: c,
      filled,
      empty: rows.length - filled,
      fillRate: rows.length ? filled / rows.length : 0,
      distinct: distinct.size,
    });
  }

  let missingKeyValues = 0;
  if (key) {
    for (const r of rows) {
      if (key.cols.some((c) => isEmpty(r[c]))) missingKeyValues++;
    }
  }

  const notes: string[] = [];
  if (rejected) notes.push(`${rejected} صف مرفوض في التحقق — راجع تقرير الأخطاء.`);
  if (duplicates) notes.push(`${duplicates} صف مكرر داخل الملف تمت معالجته حسب سياسة التكرار.`);
  if (missingKeyValues) notes.push(`${missingKeyValues} صف بدون قيمة مفتاح كاملة.`);
  const weak = columns.filter((c) => c.fillRate < 0.5 && c.column !== "");
  if (weak.length) notes.push(`أعمدة منخفضة التعبئة: ${weak.slice(0, 6).map((c) => c.column).join("، ")}`);

  const total = Math.max(rows.length, 1);
  const validityScore = valid.length / total;
  const keyScore = 1 - missingKeyValues / total;
  const dupScore = 1 - Math.min(duplicates / total, 1);
  const fillScore = totalCells ? 1 - emptyCells / totalCells : 1;
  const score = Math.round(
    (validityScore * 0.4 + keyScore * 0.25 + dupScore * 0.15 + fillScore * 0.2) * 100,
  );

  return {
    rowsRead: rows.length,
    rowsValid: valid.length,
    rowsRejected: rejected,
    duplicatesInFile: duplicates,
    missingKeyValues,
    emptyCells,
    totalCells,
    columns: columns.sort((a, b) => a.fillRate - b.fillRate),
    score: Math.max(0, Math.min(100, score)),
    notes,
    generatedAt: new Date().toISOString(),
  };
}
