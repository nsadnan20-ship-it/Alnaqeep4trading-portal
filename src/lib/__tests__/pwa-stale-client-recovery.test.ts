import { describe, expect, it, vi } from "vitest";
import {
  isLegacyPwaCache,
  removeLegacyPwaCaches,
  unregisterLegacyWorkers,
} from "@/lib/pwa-recovery";

describe("تعافي عميل PWA قديم", () => {
  it("يميّز كاش الإصدار الحالي من كاشات العامري القديمة", () => {
    expect(isLegacyPwaCache("alamri-v4")).toBe(true);
    expect(isLegacyPwaCache("alamri-v5-20260826")).toBe(true);
    expect(isLegacyPwaCache("unrelated-cache")).toBe(false);
  });

  it("يحذف كاشات العامري القديمة فقط ويحافظ على الحالي والبيانات الأخرى", async () => {
    const remove = vi.fn(async (_name: string) => true);
    const storage = {
      keys: vi.fn(async () => ["alamri-v4", "alamri-v5-20260826", "other-app"]),
      delete: remove,
    };

    await expect(removeLegacyPwaCaches(storage)).resolves.toBe(true);
    expect(remove.mock.calls.map(([name]) => name)).toEqual(["alamri-v4", "alamri-v5-20260826"]);
  });

  it("يلغي العامل المسيطر القديم حتى تجلب إعادة الفتح HTML من الشبكة", async () => {
    const unregister = vi.fn(async () => true);
    await expect(
      unregisterLegacyWorkers({
        getRegistrations: vi.fn(async () => [{ unregister }] as unknown as ServiceWorkerRegistration[]),
      }),
    ).resolves.toBe(true);
    expect(unregister).toHaveBeenCalledOnce();
  });
});