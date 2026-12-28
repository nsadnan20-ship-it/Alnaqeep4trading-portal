/**
 * تسجيل الخروج المركزي — المرحلة السابعة (بند 14).
 * كل أزرار الخروج في التطبيق تستخدم هذا الـ hook:
 * تأكيد موحّد ← إلغاء الاستعلامات ← تفريغ الذاكرة المؤقتة ← إنهاء الجلسة ← تحويل.
 */
import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useConfirmExit, type ConfirmExitState } from "@/lib/ux/exit-guard";

export function useSignOutFlow(): { confirmState: ConfirmExitState; requestSignOut: () => void } {
  const confirmState = useConfirmExit();
  const nav = useNavigate();
  const qc = useQueryClient();

  const requestSignOut = useCallback(() => {
    confirmState.request(
      async () => {
        await qc.cancelQueries();
        qc.clear();
        await supabase.auth.signOut();
        nav({ to: "/auth", replace: true });
      },
      {
        title: "تأكيد تسجيل الخروج",
        description: "سيتم إنهاء الجلسة الحالية على هذا الجهاز.",
        confirmLabel: "تسجيل الخروج",
      },
    );
  }, [confirmState, nav, qc]);

  return { confirmState, requestSignOut };
}
