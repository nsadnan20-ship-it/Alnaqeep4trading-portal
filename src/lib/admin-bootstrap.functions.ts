import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// One-time bootstrap: if there is no admin yet, promote the caller to admin.
// Safe because it self-locks once any admin exists.
export const bootstrapFirstAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // القفل الموحد لتهيئة المالك (المرحلة الأولى) — يمنع أي ترقية بعد الإقفال.
    {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: locked } = await supabaseAdmin.rpc("owner_bootstrap_status" as any);
      if (locked === true) return { promoted: false, reason: "bootstrap_locked" as const };
    }

    const { count, error: cErr } = await supabase
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin");
    if (cErr) throw cErr;

    if ((count ?? 0) > 0) {
      return { promoted: false, reason: "admin_exists" as const };
    }

    // No admin yet — use admin client to insert (RLS on user_roles requires admin)
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: userId, role: "admin" });
    if (error) throw error;
    await supabaseAdmin.rpc("finish_owner_bootstrap" as any, { _user_id: userId, _ok: true });
    return { promoted: true };
  });
