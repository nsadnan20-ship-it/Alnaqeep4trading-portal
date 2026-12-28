import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/rbac-guard";

/**
 * استيراد العملاء (profiles) — مسار الكتابة الوحيد لجدول العملاء.
 * جدول `profiles` مرتبط بحسابات الدخول (FK إلى auth.users)، لذلك لا يمكن
 * كتابته عبر RPC الاستيراد العام. هنا نطابق العميل بـ«رقم العميل» ثم بالهاتف،
 * فنحدّث القائم، وننشئ حساب دخول للعميل الجديد بكلمة مرور مؤقتة عشوائية قوية
 * (لا تُشتق أبدًا من الهاتف أو أي بيانات شخصية) تُعاد للإدارة لتسليمها للعميل.
 */

export type CustomerImportRow = {
  customer_code?: string | number | null;
  full_name?: string | null;
  phone?: string | number | null;
  account_no?: string | number | null;
  city?: string | null;
  customer_group?: string | null;
  last_deal_date?: string | null;
  suspended?: boolean | null;
};

export type CustomerImportResult = {
  inserted: number;
  updated: number;
  failed: { row: number; reason: string }[];
  /** كلمات المرور المؤقتة للحسابات المنشأة حديثًا فقط — تُعرض للإدارة مرة واحدة. */
  credentials: { customer_code: string; phone: string; temp_password: string }[];
};

const txt = (v: unknown) => (v == null ? null : String(v).trim() || null);

function normalizePhone(input: unknown): string {
  return String(input ?? "")
    .replace(/\D/g, "")
    .replace(/^00967/, "")
    .replace(/^967/, "");
}

export const importCustomers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { rows: CustomerImportRow[]; baseIndex?: number }) => d)
  .handler(async ({ data, context }): Promise<CustomerImportResult> => {
    await requirePermission(context as any, "customers.create", "importCustomers");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const baseIndex = data.baseIndex ?? 0;
    const failed: { row: number; reason: string }[] = [];
    let inserted = 0;
    let updated = 0;
    const credentials: { customer_code: string; phone: string; temp_password: string }[] = [];
    const { generateTempPassword } = await import("@/lib/security/temp-password");

    const codes = data.rows.map((r) => txt(r.customer_code)).filter(Boolean) as string[];
    const phones = data.rows.map((r) => normalizePhone(r.phone)).filter(Boolean);

    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id, customer_code, phone")
      .or(
        [
          codes.length ? `customer_code.in.(${codes.map((c) => `"${c}"`).join(",")})` : "",
          phones.length ? `phone.in.(${phones.map((p) => `"${p}"`).join(",")})` : "",
        ]
          .filter(Boolean)
          .join(",") || "id.is.null",
      );

    const byCode = new Map<string, string>();
    const byPhone = new Map<string, string>();
    for (const p of (existing ?? []) as any[]) {
      if (p.customer_code) byCode.set(String(p.customer_code).trim(), p.id);
      if (p.phone) byPhone.set(String(p.phone).trim(), p.id);
    }

    for (let i = 0; i < data.rows.length; i++) {
      const r = data.rows[i];
      const rowNo = baseIndex + i;
      try {
        const code = txt(r.customer_code);
        if (!code) throw new Error("customer_code_required");
        const phone = normalizePhone(r.phone) || code;
        const fullName = txt(r.full_name) ?? `عميل ${code}`;

        let userId = byCode.get(code) ?? byPhone.get(phone) ?? null;

        if (!userId) {
          const email = `${phone}@alamri.app`;
          // كلمة مرور مؤقتة عشوائية قوية — لا تُشتق من الهاتف أو أي بيانات شخصية.
          const tempPassword = generateTempPassword();
          const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
            email,
            password: tempPassword,
            email_confirm: true,
            user_metadata: { full_name: fullName, phone, customer_code: code },
          });
          if (error) {
            // الحساب موجود مسبقًا في المصادقة — نستعيد معرّفه بدل الفشل.
            const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
            userId = list.data.users.find((u) => u.email === email)?.id ?? null;
            if (!userId) throw new Error(error.message);
          } else {
            userId = created.user!.id;
            credentials.push({ customer_code: code, phone, temp_password: tempPassword });
          }
        }

        const patch: Record<string, unknown> = {
          id: userId,
          customer_code: code,
          full_name: fullName,
          phone,
          account_no: txt(r.account_no),
          city: txt(r.city),
          customer_group: txt(r.customer_group),
          last_deal_date: txt(r.last_deal_date),
        };
        if (typeof r.suspended === "boolean") patch.suspended = r.suspended;
        // الخلايا الفارغة لا تحذف القيم القائمة.
        for (const k of Object.keys(patch)) if (patch[k] == null) delete patch[k];
        patch.id = userId;

        const isUpdate = byCode.has(code) || byPhone.has(phone);

        // Identity-bound write (profiles is FK-locked to auth.users) — this IS the
        // unified customer import path, not an ad-hoc bulk write.
        // eslint-disable-next-line no-restricted-syntax
        const { error: upErr } = await supabaseAdmin
          .from("profiles")
          .upsert(patch as any, { onConflict: "id" });
        if (upErr) throw new Error(upErr.message);

        // eslint-disable-next-line no-restricted-syntax
        await supabaseAdmin
          .from("user_roles")
          .upsert({ user_id: userId!, role: "customer" as any }, { onConflict: "user_id,role" });

        byCode.set(code, userId!);
        byPhone.set(phone, userId!);
        if (isUpdate) updated++;
        else inserted++;
      } catch (e: any) {
        failed.push({ row: rowNo, reason: e?.message ?? "row_failed" });
      }
    }

    return { inserted, updated, failed, credentials };
  });
