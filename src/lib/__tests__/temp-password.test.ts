import { describe, it, expect } from "vitest";
import { generateTempPassword, rejectWeakPassword } from "@/lib/security/temp-password";

describe("temp password policy", () => {
  it("generates strong unique passwords", () => {
    const set = new Set(Array.from({ length: 200 }, () => generateTempPassword()));
    expect(set.size).toBe(200);
    for (const p of set) expect(p.length).toBeGreaterThanOrEqual(12);
  });

  it("rejects phone-derived, name and common passwords", () => {
    expect(rejectWeakPassword("701186280", "701186280")).toBe("password_is_phone");
    expect(rejectWeakPassword("pass701186280!", "701186280")).toBe("password_is_phone");
    expect(rejectWeakPassword("123456", "703206394")).toBe("password_short");
    expect(rejectWeakPassword("123456789", "703206394")).toBe("password_too_common");
    expect(rejectWeakPassword("alameri-shop", "703206394", "alameri")).toBe("password_is_name");
  });

  it("accepts generated passwords", () => {
    for (let i = 0; i < 50; i++) {
      expect(rejectWeakPassword(generateTempPassword(), "701186280", "أحمد")).toBeNull();
    }
  });
});
