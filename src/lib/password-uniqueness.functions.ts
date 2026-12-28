import { createServerFn } from "@tanstack/react-start";

/**
 * REQ-SEC-PASS-001 — قيد فرادة كلمة المرور (Password Uniqueness Constraint).
 * التحقق خادمي حصرًا؛ الواجهة لا تملك أي تجاوز.
 */

export const PASSWORD_REUSED_MESSAGE =
  "كلمة المرور هذه مستخدمة بالفعل، يرجى اختيار كلمة مرور أخرى أكثر أماناً.";

export interface ClaimPasswordInput {
  password: string;
  /** هوية صاحب كلمة المرور: معرّف المستخدم إن وُجد، وإلا رقم الهاتف المُطبَّع */
  subject: string;
}

export const claimPasswordFingerprint = createServerFn({ method: "POST" })
  .inputValidator((d: ClaimPasswordInput) => {
    if (!d?.password || d.password.length < 6) throw new Error("password_short");
    if (!d?.subject) throw new Error("subject_required");
    return d;
  })
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { claimPassword } = await import("@/lib/password-uniqueness.server");
    return claimPassword(data.password, data.subject, PASSWORD_REUSED_MESSAGE);
  });
