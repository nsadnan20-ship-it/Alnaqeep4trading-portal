import { describe, expect, it } from "vitest";
import { classifyAppError, shouldRetryQuery } from "../errors/app-error";

describe("classifyAppError", () => {
  it("shows invalid credentials only on explicit auth confirmation", () => {
    expect(
      classifyAppError(
        { message: "Invalid login credentials", status: 400 },
        { online: true },
      ).kind,
    ).toBe("invalid_credentials");
  });

  it("does not mislabel a generic 400 as a wrong password", () => {
    const result = classifyAppError(
      { message: "Bad request", status: 400 },
      { online: true },
    );
    expect(result.kind).not.toBe("invalid_credentials");
    expect(result.message).not.toContain("بيانات الدخول غير صحيحة");
  });

  it("uses the exact offline recovery message", () => {
    const result = classifyAppError(new TypeError("Failed to fetch"), { online: false });
    expect(result.kind).toBe("offline");
    expect(result.message).toBe(
      "لا يوجد اتصال بالإنترنت — تم حفظ عملك وسيُستأنف تلقائيًا",
    );
  });

  it("classifies server and database failures separately", () => {
    expect(
      classifyAppError(
        { message: "Database gateway error", status: 503 },
        { online: true },
      ),
    ).toMatchObject({
      kind: "service_unavailable",
      message: "الخدمة متوقفة مؤقتًا — نحاول إعادة الاتصال",
      retryable: true,
    });
  });

  it("distinguishes expired sessions and missing permissions", () => {
    expect(
      classifyAppError({ message: "JWT expired", status: 401 }, { online: true }).kind,
    ).toBe("session_expired");
    expect(
      classifyAppError({ message: "permission denied", status: 403 }, { online: true }).kind,
    ).toBe("forbidden");
  });

  it("does not expose an unknown technical message", () => {
    const result = classifyAppError(
      new Error("unexpected opaque failure"),
      { online: true },
    );
    expect(result.kind).toBe("unknown");
    expect(result.referenceId).toMatch(/^AMR-/);
    expect(result.message).toContain(result.referenceId);
    expect(result.message).not.toContain("opaque failure");
  });

  it("retries only transient query failures", () => {
    expect(
      shouldRetryQuery(0, { message: "Internal server error", status: 500 }),
    ).toBe(true);
    expect(
      shouldRetryQuery(0, { message: "Invalid login credentials", status: 400 }),
    ).toBe(false);
    expect(
      shouldRetryQuery(0, { message: "permission denied", status: 403 }),
    ).toBe(false);
  });
});
