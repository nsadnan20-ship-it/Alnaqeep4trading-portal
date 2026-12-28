/**
 * الكميات غير المعتمدة (Pending Quantities)
 * -----------------------------------------
 * مصدر واحد للكميات التي أدخلها العميل ولم يضغط «اعتماد الكمية».
 * تُحفظ محليًا لتبقى بعد التنقل أو انقطاع الاتصال، وعند مغادرة القسم
 * تُعتمد الكمية تلقائيًا وتُضاف للطلب بدل منع التنقل.
 */

const KEY = "alamri_pending_qty_v1";
const EVT = "alamri:pending-qty";

/** بيانات الصنف اللازمة لإضافته للطلب تلقائيًا. */
export interface PendingItem {
  productId: string;
  sku?: string | null;
  barcode?: string | null;
  name: string;
  price: number;
  image: string | null;
  unit: string;
}

export interface PendingEntry {
  q: string;
  item?: PendingItem;
}

export type PendingMap = Record<string, string>;

function readRaw(): Record<string, PendingEntry> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, unknown>;
    const out: Record<string, PendingEntry> = {};
    for (const [id, v] of Object.entries(parsed ?? {})) {
      // تنظيف: تجاهل أي قيمة قديمة/تالفة أو صفرية حتى لا تبقى قيم مخفية.
      if (typeof v === "string") {
        if (Number(v) > 0) out[id] = { q: v };
      } else if (v && typeof v === "object") {
        const e = v as PendingEntry;
        if (Number(e.q) > 0) out[id] = { q: String(e.q), item: e.item };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function persist(all: Record<string, PendingEntry>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(EVT));
  } catch {
    /* تجاهل قيود التخزين */
  }
}

/** خريطة مبسّطة: رقم الصنف -> الكمية النصية. */
export function readPending(): PendingMap {
  const all = readRaw();
  const out: PendingMap = {};
  for (const [id, e] of Object.entries(all)) out[id] = e.q;
  return out;
}

export function writePending(id: string, value: string, item?: PendingItem): void {
  if (typeof window === "undefined") return;
  const all = readRaw();
  const n = Number(value);
  if (value && Number.isFinite(n) && n > 0) all[id] = { q: value, item: item ?? all[id]?.item };
  else delete all[id];
  persist(all);
}

/** عدد الأصناف التي تحمل كمية غير معتمدة. */
export function pendingCount(): number {
  return Object.keys(readRaw()).length;
}

export function clearPending(): void {
  if (typeof window === "undefined") return;
  persist({});
}

/**
 * اعتماد تلقائي: يضيف كل الكميات المعلّقة (>0) للطلب ثم ينظّف المخزن.
 * يعيد عدد الأصناف التي أُضيفت فعليًا (منع التكرار من خلال add الذي
 * يُحدّث الصنف الموجود بدل تكراره).
 */
export function flushPending(
  add: (item: PendingItem, qty: number) => void,
  resolve?: (id: string) => PendingItem | undefined,
): number {
  if (typeof window === "undefined") return 0;
  const all = readRaw();
  let n = 0;
  for (const [id, e] of Object.entries(all)) {
    const qty = Number(e.q);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const item = e.item ?? resolve?.(id);
    if (!item) continue;
    add(item, qty);
    n++;
  }
  clearPending();
  return n;
}

export const PENDING_QTY_MESSAGE = "تمت إضافة الكمية للطلب تلقائيًا";
