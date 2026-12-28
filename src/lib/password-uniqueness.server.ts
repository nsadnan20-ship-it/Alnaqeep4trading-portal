/**
 * REQ-SEC-PASS-001 — منطق فرادة كلمة المرور (خادمي بحت).
 * لا تُخزَّن كلمة المرور مطلقًا؛ تُخزَّن بصمة HMAC-SHA256 بمفتاح خادمي فقط.
 */
export const PASSWORD_REUSED_CODE = "PASSWORD_REUSED";

export async function passwordFingerprint(password: string): Promise<string> {
  const { createHmac } = await import("node:crypto");
  const pepper =
    process.env["PASSWORD_FINGERPRINT_PEPPER"] ??
    process.env["SUPABASE_PROJECT_ID"] ??
    "alamri-password-pepper";
  return createHmac("sha256", pepper).update(password.normalize("NFKC")).digest("hex");
}

/** يرمي عند إعادة استخدام كلمة مرور مملوكة لمستخدم آخر. */
export async function claimPassword(
  password: string,
  subject: string,
  message: string,
): Promise<{ ok: true }> {
  const fp = await passwordFingerprint(password);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: existing } = await supabaseAdmin
    .from("password_fingerprints")
    .select("fingerprint, subject")
    .eq("fingerprint", fp)
    .maybeSingle();

  if (existing && existing.subject !== subject) {
    throw new Error(`${PASSWORD_REUSED_CODE}: ${message}`);
  }

  await supabaseAdmin
    .from("password_fingerprints")
    .upsert({ fingerprint: fp, subject }, { onConflict: "subject" });

  return { ok: true };
}
