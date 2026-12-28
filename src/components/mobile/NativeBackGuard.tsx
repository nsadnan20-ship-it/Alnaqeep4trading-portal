/**
 * حارس زر الرجوع في تطبيق الهاتف — يعرض تأكيد الخروج قبل إغلاق التطبيق.
 * لا يظهر ولا يؤثر على نسخة الويب (يعمل فقط داخل الغلاف الأصلي).
 */
import { useEffect, useState } from "react";
import { ConfirmExitDialog } from "@/components/ux/ConfirmExitDialog";
import { installBackGuard } from "@/lib/mobile/back-guard";
import type { ConfirmExitState } from "@/lib/ux/exit-guard";

export default function NativeBackGuard() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let remove: (() => void) | undefined;
    void installBackGuard(() => setOpen(true)).then((r) => { remove = r; });
    return () => { remove?.(); };
  }, []);

  const state: ConfirmExitState = {
    open,
    title: "تأكيد الخروج",
    description: "هل أنت متأكد أنك تريد الخروج من التطبيق؟",
    reasons: [],
    confirmLabel: "خروج",
    busy: false,
    request: () => setOpen(true),
    cancel: () => setOpen(false),
    confirm: async () => {
      setOpen(false);
      try {
        const { App } = await import("@capacitor/app");
        await App.exitApp();
      } catch {
        /* لا شيء على الويب */
      }
    },
  };

  return <ConfirmExitDialog state={state} />;
}
