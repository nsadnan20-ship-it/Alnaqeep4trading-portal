/**
 * قارئ الملفات الشامل (Universal Readers) — بند 5
 * ------------------------------------------------
 * يقرأ أي ملف واردًا من أي مصدر ويحوّله إلى (عناوين + صفوف) موحّدة:
 *   Excel (xlsx/xls) · CSV/TSV/TXT · JSON · PDF نصي · PDF/صور بالتعرّف الضوئي (OCR)
 * لا يحتوي أي منطق كتابة — القراءة فقط.
 */
import { loadSheetEngine } from "./sheets";

export type ReaderKind = "sheet" | "csv" | "json" | "pdf" | "ocr";

export interface RawTable {
  kind: ReaderKind;
  sheet: string;
  sheets: string[];
  headers: string[];
  rows: Record<string, unknown>[];
  /** ملاحظات للمستخدم (مثل: تم استخدام التعرّف الضوئي) */
  notes: string[];
}

const ext = (name: string) => (/\.([A-Za-z0-9]+)$/.exec(name || "")?.[1] ?? "").toLowerCase();

/** بناء (عناوين + صفوف كائنات) من مصفوفة صفوف خام مع كشف صف الترويسة. */
export function aoaToTable(aoa: unknown[][]): { headers: string[]; rows: Record<string, unknown>[] } {
  const clean = aoa.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? "").trim() !== ""));
  if (!clean.length) return { headers: [], rows: [] };
  // صف الترويسة = أول صف تكون أغلب خلاياه نصية وغير مكرّرة
  let headerIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(clean.length, 10); i++) {
    const cells = clean[i].map((c) => String(c ?? "").trim());
    const filled = cells.filter(Boolean);
    if (filled.length < 2) continue;
    const textual = filled.filter((c) => !/^-?[\d.,٠-٩]+$/.test(c)).length;
    const unique = new Set(filled).size;
    const score = textual + unique - i * 0.5;
    if (score > bestScore) {
      bestScore = score;
      headerIdx = i;
    }
  }
  const rawHeaders = (clean[headerIdx] ?? []).map((c, i) => {
    const s = String(c ?? "").trim();
    return s || `عمود ${i + 1}`;
  });
  const headers: string[] = [];
  for (const h of rawHeaders) {
    let name = h;
    let n = 2;
    while (headers.includes(name)) name = `${h} (${n++})`;
    headers.push(name);
  }
  const rows = clean.slice(headerIdx + 1).map((r) => {
    const o: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      o[h] = r[i] ?? "";
    });
    return o;
  });
  return { headers, rows };
}

async function readSheet(file: File, sheetName?: string): Promise<RawTable> {
  const XLSX = await loadSheetEngine();
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheets = wb.SheetNames;
  const sheet = sheetName && sheets.includes(sheetName) ? sheetName : sheets[0];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, defval: "" });
  const { headers, rows } = aoaToTable(aoa as unknown[][]);
  return { kind: "sheet", sheet, sheets, headers, rows, notes: [] };
}

async function readDelimited(file: File): Promise<RawTable> {
  const text = await file.text();
  const XLSX = await loadSheetEngine();
  const wb = XLSX.read(text, { type: "string", raw: true });
  const name = wb.SheetNames[0];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: "" });
  const { headers, rows } = aoaToTable(aoa as unknown[][]);
  return { kind: "csv", sheet: name ?? "CSV", sheets: [name ?? "CSV"], headers, rows, notes: [] };
}

async function readJson(file: File): Promise<RawTable> {
  const parsed = JSON.parse(await file.text());
  const arr: Record<string, unknown>[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as any)?.data)
      ? (parsed as any).data
      : [parsed];
  const headers = Array.from(new Set(arr.flatMap((r) => Object.keys(r ?? {}))));
  return { kind: "json", sheet: "JSON", sheets: ["JSON"], headers, rows: arr, notes: [] };
}

/** استخراج جداول PDF نصيًا عبر تجميع العناصر حسب الإحداثي الرأسي. */
export async function pdfToAoa(file: File): Promise<unknown[][]> {
  const pdfjs: any = await import("pdfjs-dist/build/pdf.mjs");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const rows: unknown[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const byY: Record<string, { x: number; s: string }[]> = {};
    for (const it of content.items as any[]) {
      const s = String(it.str ?? "").trim();
      if (!s) continue;
      const y = Math.round((it.transform?.[5] ?? 0) * 2) / 2;
      (byY[y] ??= []).push({ x: it.transform?.[4] ?? 0, s });
    }
    for (const y of Object.keys(byY).map(Number).sort((a, b) => b - a)) {
      rows.push(byY[String(y)].sort((a, b) => b.x - a.x).map((c) => c.s));
    }
  }
  return rows;
}

/** التعرّف الضوئي على الحروف (يُحمَّل كسوليًا، عربي + إنجليزي). */
export async function ocrToAoa(file: File, onProgress?: (p: number) => void): Promise<unknown[][]> {
  const { createWorker }: any = await import("tesseract.js");
  const worker = await createWorker(["ara", "eng"], 1, {
    logger: (m: any) => {
      if (m?.status === "recognizing text" && typeof m.progress === "number") onProgress?.(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return String(data?.text ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(/\s{2,}|\t|\|/).map((c) => c.trim()).filter(Boolean));
  } finally {
    await worker.terminate();
  }
}

export interface ReadOptions {
  sheet?: string;
  /** السماح باستخدام OCR عند فشل الاستخراج النصي */
  allowOcr?: boolean;
  onOcrProgress?: (p: number) => void;
}

/** القراءة الشاملة — يختار المحرك المناسب تلقائيًا حسب نوع الملف. */
export async function readAnyFile(file: File, opts: ReadOptions = {}): Promise<RawTable> {
  const e = ext(file.name);
  const type = (file.type || "").toLowerCase();

  if (e === "json" || type.includes("json")) return readJson(file);
  if (["csv", "tsv", "txt"].includes(e) || type.includes("csv")) return readDelimited(file);
  if (["png", "jpg", "jpeg", "webp", "bmp", "tiff"].includes(e) || type.startsWith("image/")) {
    const aoa = await ocrToAoa(file, opts.onOcrProgress);
    const { headers, rows } = aoaToTable(aoa);
    return { kind: "ocr", sheet: "OCR", sheets: ["OCR"], headers, rows, notes: ["تمت القراءة بالتعرّف الضوئي — راجع البيانات قبل الاعتماد."] };
  }
  if (e === "pdf" || type.includes("pdf")) {
    const aoa = await pdfToAoa(file);
    const usable = aoa.filter((r) => r.length > 1);
    if (usable.length >= 2) {
      const { headers, rows } = aoaToTable(usable);
      return { kind: "pdf", sheet: "PDF", sheets: ["PDF"], headers, rows, notes: [] };
    }
    if (opts.allowOcr !== false) {
      const ocr = await ocrToAoa(file, opts.onOcrProgress);
      const { headers, rows } = aoaToTable(ocr);
      return {
        kind: "ocr",
        sheet: "PDF-OCR",
        sheets: ["PDF-OCR"],
        headers,
        rows,
        notes: ["ملف PDF مصوّر — تمت القراءة بالتعرّف الضوئي، يرجى مراجعة البيانات."],
      };
    }
    return { kind: "pdf", sheet: "PDF", sheets: ["PDF"], headers: [], rows: [], notes: ["تعذّر استخراج جدول من ملف PDF."] };
  }
  return readSheet(file, opts.sheet);
}
