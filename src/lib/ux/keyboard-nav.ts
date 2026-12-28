/**
 * التنقل السريع بلوحة المفاتيح — يعمل في جميع شاشات النظام.
 * -------------------------------------------------------
 * Enter → الانتقال إلى الخانة التي أسفل الخانة الحالية.
 * Tab   → السلوك الافتراضي (الخانة الجانبية التالية).
 * الماوس يبقى مدعومًا بالكامل، ولا يتأثر أي زر أو نص متعدد الأسطر.
 */

const SELECTOR = [
  "input:not([type=hidden]):not([disabled]):not([readonly])",
  "select:not([disabled])",
  "textarea:not([disabled]):not([readonly])",
].join(",");

const SKIP_TYPES = new Set(["button", "submit", "reset", "image", "file", "checkbox", "radio"]);

function isVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

/** يعثر على أقرب خانة أسفل الخانة الحالية (مع مراعاة المحاذاة الأفقية). */
export function findFieldBelow(current: HTMLElement): HTMLElement | null {
  const from = current.getBoundingClientRect();
  const fromX = from.left + from.width / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of Array.from(document.querySelectorAll<HTMLElement>(SELECTOR))) {
    if (el === current || !isVisible(el)) continue;
    const type = (el as HTMLInputElement).type;
    if (type && SKIP_TYPES.has(type)) continue;
    const r = el.getBoundingClientRect();
    if (r.top <= from.top + 4) continue; // ليست في الأسفل
    const dy = r.top - from.top;
    const dx = Math.abs(r.left + r.width / 2 - fromX);
    const score = dy + dx * 2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

/** تثبيت المستمع العام. يعيد دالة إيقاف. */
export function installKeyboardNav(): () => void {
  if (typeof document === "undefined") return () => {};

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const t = e.target as HTMLElement | null;
    if (!t) return;
    const tag = t.tagName;
    if (tag !== "INPUT" && tag !== "SELECT") return; // textarea يحتفظ بسطر جديد
    const type = (t as HTMLInputElement).type;
    if (type && SKIP_TYPES.has(type)) return;
    if (t.getAttribute("data-kbnav") === "off" || t.closest("[data-kbnav='off']")) return;

    const next = findFieldBelow(t);
    if (!next) return; // لا توجد خانة أسفل — نترك السلوك الافتراضي (إرسال النموذج مثلًا)
    e.preventDefault();
    next.focus();
    if (next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement) next.select?.();
  };

  document.addEventListener("keydown", onKeyDown, true);
  return () => document.removeEventListener("keydown", onKeyDown, true);
}
