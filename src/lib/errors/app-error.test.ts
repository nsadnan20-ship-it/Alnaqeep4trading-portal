import { describe, expect, it } from "vitest";
import { classifyAppError } from "./app-error";

describe("classifyAppError", () => {
  it("يعرض خطأ بيانات الدخول فقط عند تأكيد مزود المصادقة", () => {
    const result = classifyAppError(
      { status: 400, code: "invalid_credentials", message: "Invalid login credentials" },
      { referenceId: "AMR-AUTH-1" },
    );
    expect(result.kind).toBe("invalid_credentials");
    expect(result.message).toBe("بيانات الدخول غير صحيحة");
    expect(result.retryable).toBe(false);
  });

  it("لا يحول كل خطأ 400 إلى كلمة مرور خاطئة", () => {
    const result = classifyAppError(
      { status: 400, message: "upstream malformed response" },
      { referenceId: "AMR-AUTH-2" },
    );
    expect(result.kind).toBe("unknown");
    expect(result.message).toContain("AMR-AUTH-2");
    expect(result.message).not.toContain("بيانات الدخول غير صحيحة");
  });

  it("يميّز انقطاع الإنترنت مع ضمان رسالة الاستمرار", () => {
    const result = classifyAppError(
      new TypeError("Failed to fetch"),
      { online: false, referenceId: "AMR-OFFLINE-1" },
    );
    expect(result.kind).toBe("offline");
    expect(result.message).toBe("لا يوجد اتصال بالإنترنت — تم حفظ عملك وسيُستأنف تلقائيًا");
    expect(result.retryable).toBe(true);
  });

  it("يميّز توقف الخادم أو قاعدة البيانات", () => {
    const result = classifyAppError(
      { status: 503, message: "Database unavailable" },
      { referenceId: "AMR-SERVICE-1" },
    );
    expect(result.kind).toBe("service_unavailable");
    expect(result.message).toBe("الخدمة متوقفة مؤقتًا — نحاول إعادة الاتصال");
    expect(result.retryable).toBe(true);
  });

  it("يميّز وضع الصيانة", () => {
    const result = classifyAppError(
      { code: "maintenance" },
      { referenceId: "AMR-MAINT-1" },
    );
    expect(result.kind).toBe("maintenance");
    expect(result.message).toBe("النظام تحت الصيانة مؤقتًا");
  });

  it("يميّز انتهاء الجلسة", () => {
    const result = classifyAppError(
      { status: 401, code: "jwt_expired" },
      { referenceId: "AMR-SESSION-1" },
    );
    expect(result.kind).toBe("session_expired");
    expect(result.message).toBe("انتهت الجلسة، يرجى تسجيل الدخول مجددًا");
  });

  it("يميّز نقص الصلاحية", () => {
    const result = classifyAppError(
      { status: 403, code: "permission_denied" },
      { referenceId: "AMR-PERM-1" },
    );
    expect(result.kind).toBe("forbidden");
    expect(result.message).toBe("ليس لديك صلاحية لتنفيذ هذا الإجراء");
  });

  it("يعرض سبب التحقق من البيانات بأمان", () => {
    const result = classifyAppError(
      { status: 422, code: "validation_error" },
      { validationMessage: "رقم الطلب مطلوب", referenceId: "AMR-DATA-1" },
    );
    expect(result.kind).toBe("validation");
    expect(result.message).toBe("رقم الطلب مطلوب");
  });

  it("يربط الخطأ غير المعروف برقم دعم دون كشف التفاصيل", () => {
    const result = classifyAppError(
      { message: "secret provider detail" },
      { referenceId: "AMR-UNKNOWN-1" },
    );
    expect(result.kind).toBe("unknown");
    expect(result.message).toBe("تعذّر إكمال العملية — مرجع الدعم: AMR-UNKNOWN-1");
    expect(result.message).not.toContain("secret provider detail");
  });
});
