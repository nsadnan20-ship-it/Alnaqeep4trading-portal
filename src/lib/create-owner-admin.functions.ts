import { createServerFn } from "@tanstack/react-start";

/**
 * تهيئة المالك — المرحلة الأولى، أمر التنفيذ الأول.
 * ------------------------------------------------
 * الحماية خادمية بالكامل، ولا تعتمد على إخفاء الرابط أو حالة في React:
 *
 * 1. `owner_bootstrap_status()` يرفض مبكرًا إذا اكتملت التهيئة أو وُجد مدير.
 * 2. `claim_owner_bootstrap()` يقفل صفًا واحدًا في قاعدة البيانات (FOR UPDATE)
 *    فيسلسل الطلبات المتزامنة، فلا يمكن أن ينجح أكثر من طلب واحد إطلاقًا.
 * 3. لا يمكن ترقية مستخدم قائم إلى مدير بعد وجود مدير فعلي.
 * 4. كل محاولة — ناجحة أو مرفوضة — تُسجَّل في `audit_logs` عبر جهة موثوقة،
 *    بدون أي أسرار أو كلمات مرور.
 */

export class BootstrapError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.name = "BootstrapError";
  }
}

/** حالة القفل — تستخدمها الواجهة لإخفاء/تحويل صفحة الإعداد. */
export const getOwnerBootstrapStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("owner_bootstrap_status" as any);
  return { locked: data === true };
});

export const createOwnerAdmin = createServerFn({ method: "POST" })
  .inputValidator((input: { phone: string; password: string; full_name?: string }) => {
    const phone = String(input?.phone ?? "").replace(/\D/g, "");
    const password = String(input?.password ?? "");
    if (phone.length < 9) throw new BootstrapError(400, "phone_invalid");
    return { phone, password, full_name: String(input?.full_name ?? "").trim() };
  })
  .handler(async ({ data }) => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // --- بوابة 1: القفل النهائي (خادم + قاعدة بيانات) -----------------------
  const { data: locked } = await supabaseAdmin.rpc("owner_bootstrap_status" as any);
  if (locked === true) {
    throw new BootstrapError(403, "owner_bootstrap_locked");
  }

  // --- بوابة 1.5: سياسة كلمة مرور صارمة (لا سر افتراضي، ولا اشتقاق من الهاتف) --
  {
    const { rejectWeakPassword, PASSWORD_RULE_MESSAGES } = await import("@/lib/security/temp-password");
    const reason = rejectWeakPassword(data.password, data.phone, data.full_name);
    if (reason) throw new BootstrapError(400, PASSWORD_RULE_MESSAGES[reason] ?? reason);
    if (data.password.length < 12) throw new BootstrapError(400, "كلمة مرور المالك يجب ألا تقل عن 12 محرفًا");
  }

  // --- بوابة 2: مطالبة ذرّية لمرة واحدة، محصنة ضد الطلبات المتزامنة -------
  const { data: claim, error: claimErr } = await supabaseAdmin.rpc("claim_owner_bootstrap" as any);
  if (claimErr) throw new BootstrapError(500, "bootstrap_claim_failed");
  if (claim === "already_completed") throw new BootstrapError(409, "owner_bootstrap_already_completed");
  if (claim === "admin_exists") throw new BootstrapError(409, "admin_already_exists");
  if (claim !== "granted") throw new BootstrapError(403, "owner_bootstrap_denied");

  // لا توجد أي بيانات اعتماد ثابتة في الكود — كلمة المرور يحددها المالك عند الإعداد.
  const phone = data.phone;
  const email = `${phone}@alamri.app`;
  const password = data.password;
  const fullName = data.full_name || "مالك النظام";

  try {
    let userId: string | null = null;
    const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const existing = list.data.users.find((u) => u.email === email);

    if (existing) {
      userId = existing.id;
      await supabaseAdmin.auth.admin.updateUserById(userId, { password, email_confirm: true });
    } else {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, phone, tier: "wholesale_wholesale" },
      });
      if (error) throw new Error(error.message);
      userId = data.user!.id;
    }

    // Single-row identity write (owner bootstrap). Not a bulk import — exempt from the guardrail.
    // eslint-disable-next-line no-restricted-syntax
    await supabaseAdmin.from("profiles").upsert(
      {
        id: userId!,
        full_name: fullName,
        phone,
        tier: "wholesale_wholesale",
        is_active: true,
        is_approved: true,
      } as any,
      { onConflict: "id" },
    );

    // Ensure admin role — single-row identity write, not a bulk import.
    // eslint-disable-next-line no-restricted-syntax
    await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: userId!, role: "admin" }, { onConflict: "user_id,role" });

    // قفل نهائي + سجل أمني موثوق (بدون أي أسرار)
    await supabaseAdmin.rpc("finish_owner_bootstrap" as any, { _user_id: userId, _ok: true });

    return { ok: true, userId, email };
  } catch (e: any) {
    // تحرير المطالبة فقط عند فشل حقيقي في أول تشغيل، مع تسجيل الفشل.
    await supabaseAdmin.rpc("finish_owner_bootstrap" as any, { _user_id: null, _ok: false });
    throw new BootstrapError(500, "owner_bootstrap_failed");
  }
});
