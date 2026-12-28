import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/rbac-guard";

type Tier = "wholesale_wholesale" | "wholesale" | "retail";

function normalizePhone(input: string): string {
  return (input || "").replace(/\D/g, "").replace(/^00967/, "").replace(/^967/, "");
}

export const adminCreateCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { full_name: string; phone: string; password: string; shop_name?: string | null; tier: Tier; approve?: boolean }) => d)
  .handler(async ({ data, context }) => {
    await requirePermission(context as any, "customers.create", "adminCreateCustomer");

    const phone = normalizePhone(data.phone);
    if (!phone) throw new Error("phone_invalid");
    // REQ-SEC-PASS-002 — يُمنع اشتقاق كلمة المرور من الهاتف/الاسم أو استخدام كلمات شائعة.
    {
      const { rejectWeakPassword, PASSWORD_RULE_MESSAGES } = await import("@/lib/security/temp-password");
      const reason = rejectWeakPassword(data.password ?? "", phone, data.full_name);
      if (reason) throw new Error(PASSWORD_RULE_MESSAGES[reason] ?? reason);
    }
    const email = `${phone}@alamri.app`;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // REQ-SEC-PASS-001 — لا تُقبل كلمة مرور مستخدمة سابقًا من أي مستخدم آخر.
    {
      const { claimPassword } = await import("@/lib/password-uniqueness.server");
      const { PASSWORD_REUSED_MESSAGE } = await import("@/lib/password-uniqueness.functions");
      await claimPassword(data.password, phone, PASSWORD_REUSED_MESSAGE);
    }

    const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 500 });
    let userId = list.data.users.find((u) => u.email === email)?.id ?? null;

    if (!userId) {
      const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: data.full_name, phone, shop_name: data.shop_name ?? null, tier: data.tier },
      });
      if (error) throw new Error(error.message);
      userId = created.user!.id;
    } else {
      await supabaseAdmin.auth.admin.updateUserById(userId, { password: data.password, email_confirm: true });
    }

    // Single-row identity write for the newly-created customer. Not a bulk import.
    // eslint-disable-next-line no-restricted-syntax
    await supabaseAdmin.from("profiles").upsert(
      {
        id: userId!,
        full_name: data.full_name,
        phone,
        shop_name: data.shop_name ?? null,
        tier: data.tier as any,
        is_active: true,
        is_approved: data.approve ?? true,
      } as any,
      { onConflict: "id" },
    );

    // Single-row role assignment for the new customer — not a bulk import.
    // eslint-disable-next-line no-restricted-syntax
    await supabaseAdmin.from("user_roles").upsert({ user_id: userId!, role: "customer" as any }, { onConflict: "user_id,role" });

    return { ok: true, userId };
  });
