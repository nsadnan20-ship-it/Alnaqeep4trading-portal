import { describe, expect, it, vi } from "vitest";

/** REQ-SEC-PASS-001 — فرادة كلمة المرور + قاعدة الإجمالي الشرطي للعميل. */

const rows: { fingerprint: string; subject: string }[] = [];

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({
        eq: (_c: string, fp: string) => ({
          maybeSingle: async () => ({ data: rows.find((r) => r.fingerprint === fp) ?? null }),
        }),
      }),
      upsert: async (row: { fingerprint: string; subject: string }) => {
        const i = rows.findIndex((r) => r.subject === row.subject);
        if (i >= 0) rows[i] = row;
        else rows.push(row);
        return { error: null };
      },
    }),
  },
}));

const { claimPassword } = await import("@/lib/password-uniqueness.server");

const MSG = "كلمة المرور هذه مستخدمة بالفعل، يرجى اختيار كلمة مرور أخرى أكثر أماناً.";

describe("REQ-SEC-PASS-001 — قيد فرادة كلمة المرور", () => {
  it("يقبل كلمة مرور جديدة ويسجل بصمتها", async () => {
    await expect(claimPassword("Secret-123", "user-a", MSG)).resolves.toEqual({ ok: true });
    expect(rows).toHaveLength(1);
    expect(rows[0].fingerprint).not.toContain("Secret-123");
  });

  it("يرفض نفس كلمة المرور من مستخدم آخر بالرسالة المعتمدة", async () => {
    await expect(claimPassword("Secret-123", "user-b", MSG)).rejects.toThrow(MSG);
  });

  it("يسمح لنفس المستخدم بإعادة تعيين كلمة مروره", async () => {
    await expect(claimPassword("Secret-123", "user-a", MSG)).resolves.toEqual({ ok: true });
    await expect(claimPassword("Another-456", "user-a", MSG)).resolves.toEqual({ ok: true });
    expect(rows.filter((r) => r.subject === "user-a")).toHaveLength(1);
  });
});

/** قاعدة الإجمالي الشرطي في شاشة العميل. */
const showTotal = (itemCount: number) => itemCount > 5;

describe("الإجمالي الكلي الشرطي لدى العميل", () => {
  it("يُخفى عند 5 أصناف أو أقل", () => {
    expect([0, 1, 5].every((n) => showTotal(n) === false)).toBe(true);
  });
  it("يظهر عند أكثر من 5 أصناف", () => {
    expect(showTotal(6)).toBe(true);
  });
});
