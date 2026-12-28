/**
 * حماية الشاشة — الطبقة الويب (صامتة تمامًا).
 *
 * الحماية الفعلية ضد Screenshot وتسجيل الشاشة و Recent Apps تُنفَّذ في الطبقة
 * الأصلية عبر FLAG_SECURE على Android (وحدود Apple على iOS) — راجع
 * `src/lib/security/screen-protection.ts` و`android/app/src/main/java/...`.
 *
 * ما يبقى هنا رادع خفيف داخل المتصفح فقط، بدون أي رسالة أو عنصر مرئي:
 *  - مسح الحافظة عند PrintScreen.
 *  - منع الطباعة/الحفظ خارج لوحة الإدارة.
 *  - منع قائمة الزر الأيمن والسحب على المحتوى الحساس.
 */

let installed = false;

async function wipeClipboard() {
  try {
    await navigator.clipboard?.writeText("");
  } catch { /* clipboard permission not granted */ }
}

export function installScreenGuard(_notify?: (msg: string) => void) {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "PrintScreen" || k === "Snapshot") {
      e.preventDefault();
      void wipeClipboard();
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && ["p", "s"].includes(k.toLowerCase()) && !document.body.dataset.allowPrint) {
      e.preventDefault();
      return;
    }
    if (mod && e.shiftKey && k.toLowerCase() === "s") {
      e.preventDefault();
      void wipeClipboard();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === "PrintScreen" || e.key === "Snapshot") void wipeClipboard();
  };

  const onContextMenu = (e: MouseEvent) => {
    if ((e.target as HTMLElement)?.closest("[data-allow-context]")) return;
    e.preventDefault();
  };
  const onDragStart = (e: DragEvent) => e.preventDefault();

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("dragstart", onDragStart);
}

/** الطباعة مسموحة داخل لوحة الإدارة فقط (الفواتير). */
export function setPrintAllowed(allowed: boolean) {
  if (typeof document === "undefined") return;
  if (allowed) document.body.dataset.allowPrint = "1";
  else delete document.body.dataset.allowPrint;
}
