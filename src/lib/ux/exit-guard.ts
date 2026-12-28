/**
 * خدمة تأكيد الخروج المركزية — المرحلة السابعة (بند 14)
 * ------------------------------------------------------
 * مصدر واحد لكل تأكيدات المغادرة في التطبيق:
 *  - تأكيد تسجيل الخروج.
 *  - تأكيد مغادرة/إغلاق التطبيق (beforeunload).
 *  - تحذير خاص عند وجود بيانات غير محفوظة (سلة، نموذج، استيراد جارٍ).
 *
 * السلوك كله محكوم بإعدادات النظام (`config.ux`) وليس ثوابت في الكود.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSystemConfig } from "@/lib/config/system-config";

type Reason = string;

/** سجل مصادر البيانات غير المحفوظة (مفتاح ← سبب معروض). */
const dirtySources = new Map<string, Reason>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function markDirty(key: string, reason: Reason) {
  dirtySources.set(key, reason);
  emit();
}

export function clearDirty(key: string) {
  if (dirtySources.delete(key)) emit();
}

export function dirtyReasons(): string[] {
  return [...dirtySources.values()];
}

export function hasUnsavedData(): boolean {
  return dirtySources.size > 0;
}

/** للاختبارات فقط. */
export function _resetExitGuard() {
  dirtySources.clear();
  emit();
}

/** تسجيل حالة "بيانات غير محفوظة" من أي مكوّن. */
export function useDirtyGuard(key: string, dirty: boolean, reason: string) {
  useEffect(() => {
    if (dirty) markDirty(key, reason);
    else clearDirty(key);
    return () => clearDirty(key);
  }, [key, dirty, reason]);
}

/** متابعة قائمة الأسباب الحيّة. */
export function useDirtyReasons(): string[] {
  const [reasons, setReasons] = useState<string[]>(dirtyReasons);
  useEffect(() => {
    const l = () => setReasons(dirtyReasons());
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  }, []);
  return reasons;
}

/** حارس مغادرة التطبيق (إغلاق التبويب/تحديث الصفحة). */
export function useAppExitGuard() {
  const { config } = useSystemConfig();
  const cfg = config.ux;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (e: BeforeUnloadEvent) => {
      const unsaved = cfg.warnUnsavedChanges && hasUnsavedData();
      if (!cfg.confirmAppExit && !unsaved) return;
      e.preventDefault();
      e.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [cfg.confirmAppExit, cfg.warnUnsavedChanges]);
}

export interface ConfirmExitState {
  open: boolean;
  title: string;
  description: string;
  reasons: string[];
  confirmLabel: string;
  request: (action: () => void | Promise<void>, opts?: { title?: string; description?: string; confirmLabel?: string }) => void;
  confirm: () => Promise<void>;
  cancel: () => void;
  busy: boolean;
}

/**
 * حوار التأكيد المركزي. يُستخدم لتسجيل الخروج وأي مغادرة حسّاسة أخرى.
 * إذا كان التأكيد معطّلًا في الإعدادات ولا توجد بيانات غير محفوظة،
 * يُنفَّذ الإجراء مباشرة دون إزعاج المستخدم.
 */
export function useConfirmExit(): ConfirmExitState {
  const { config } = useSystemConfig();
  const cfg = config.ux;
  const reasons = useDirtyReasons();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState({
    title: "تأكيد تسجيل الخروج",
    description: "هل تريد الخروج من حسابك الآن؟",
    confirmLabel: "تسجيل الخروج",
  });
  const actionRef = useRef<null | (() => void | Promise<void>)>(null);

  const request: ConfirmExitState["request"] = useCallback(
    (action, opts) => {
      const unsaved = cfg.warnUnsavedChanges && hasUnsavedData();
      if (!cfg.confirmLogout && !unsaved) {
        void action();
        return;
      }
      actionRef.current = action;
      setMeta({
        title: opts?.title ?? "تأكيد تسجيل الخروج",
        description: opts?.description ?? "هل تريد الخروج من حسابك الآن؟",
        confirmLabel: opts?.confirmLabel ?? "تسجيل الخروج",
      });
      setOpen(true);
    },
    [cfg.confirmLogout, cfg.warnUnsavedChanges],
  );

  const confirm = useCallback(async () => {
    const action = actionRef.current;
    setBusy(true);
    try {
      await action?.();
    } finally {
      setBusy(false);
      setOpen(false);
      actionRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    setOpen(false);
    actionRef.current = null;
  }, []);

  return {
    open,
    busy,
    title: meta.title,
    description: meta.description,
    confirmLabel: meta.confirmLabel,
    reasons: cfg.warnUnsavedChanges ? reasons : [],
    request,
    confirm,
    cancel,
  };
}
