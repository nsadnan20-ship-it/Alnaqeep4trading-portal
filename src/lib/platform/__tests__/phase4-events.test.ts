import { describe, it, expect, beforeEach } from "vitest";
import { cacheKey, cached, jitteredTtl, invalidate, _clearCache, cacheStats } from "../cache";
import { backoffSeconds, runWithBudget, BudgetExceededError, queueBudget, QUEUES } from "../queues";
import { consumersFor, registerConsumer, _resetConsumers } from "../outbox";

describe("ميزانية الطوابير", () => {
  it("لكل طابور ميزانية موارد صريحة", () => {
    for (const q of QUEUES) {
      const b = queueBudget(q);
      expect(b.batchSize).toBeGreaterThan(0);
      expect(b.timeoutMs).toBeGreaterThan(0);
      expect(b.maxMemoryMB).toBeGreaterThan(0);
      expect(b.maxAttempts).toBeGreaterThan(0);
    }
  });

  it("التأخير التصاعدي يتضاعف مع كل محاولة", () => {
    expect(backoffSeconds(1, 15)).toBe(15);
    expect(backoffSeconds(2, 15)).toBe(30);
    expect(backoffSeconds(4, 15)).toBe(120);
  });

  it("تجاوز المهلة يُنهي المهمة بلطف بخطأ ميزانية", async () => {
    await expect(
      runWithBudget({ timeoutMs: 20 }, () => new Promise((r) => setTimeout(r, 200))),
    ).rejects.toBeInstanceOf(BudgetExceededError);
  });

  it("المهمة السريعة تنجح دون تدخل", async () => {
    await expect(runWithBudget({ timeoutMs: 200 }, async () => "ok")).resolves.toBe("ok");
  });
});

describe("توجيه المستهلكين", () => {
  beforeEach(() => _resetConsumers());

  it("يطابق الموضوع الكامل والبادئة", () => {
    registerConsumer({ name: "a", topics: ["order.created"], handle: async () => {} });
    registerConsumer({ name: "b", topics: ["import.*"], handle: async () => {} });
    expect(consumersFor("order.created").map((c) => c.name)).toEqual(["a"]);
    expect(consumersFor("import.finished").map((c) => c.name)).toEqual(["b"]);
    expect(consumersFor("other.topic")).toHaveLength(0);
  });
});

describe("حماية الكاش", () => {
  beforeEach(() => _clearCache());

  it("المفتاح يفصل بين المؤسسات والإصدارات واللقطات", () => {
    expect(cacheKey({ organizationId: "org1", entity: "orders", entityId: "1", version: 2, snapshotId: "s" }))
      .toBe("org1:orders:1:2:s");
    expect(cacheKey({ entity: "orders" })).toBe("default:orders:-:-:-");
    expect(cacheKey({ organizationId: "a", entity: "x" })).not.toBe(cacheKey({ organizationId: "b", entity: "x" }));
  });

  it("Jitter يبقى ضمن النطاق المتوقع", () => {
    expect(jitteredTtl(1000, 0.2, () => 0)).toBe(900);
    expect(jitteredTtl(1000, 0.2, () => 1)).toBe(1100);
    expect(jitteredTtl(1000, 0, () => 0.7)).toBe(1000);
  });

  it("توحيد الطلبات: استدعاء واحد للمحمّل رغم التزامن", async () => {
    let calls = 0;
    const loader = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return ["value"];
    };
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => cached("k1", loader)));
    expect(calls).toBe(1);
    expect(results.every((r) => r[0] === "value")).toBe(true);
  });

  it("النتائج الفارغة تُخزَّن سلبيًا لمدة قصيرة ثم تنتهي", async () => {
    let calls = 0;
    const loader = async () => {
      calls += 1;
      return [] as string[];
    };
    await cached("k2", loader, { negativeTtlMs: 40, jitterRatio: 0 });
    await cached("k2", loader, { negativeTtlMs: 40, jitterRatio: 0 });
    expect(calls).toBe(1);
    expect(cacheStats().negative).toBe(1);
    await new Promise((r) => setTimeout(r, 60));
    await cached("k2", loader, { negativeTtlMs: 40, jitterRatio: 0 });
    expect(calls).toBe(2);
  });

  it("الإبطال بالبادئة يمسح المفاتيح المطابقة فقط", async () => {
    await cached("default:orders:1:-:-", async () => ["a"]);
    await cached("default:catalog:1:-:-", async () => ["b"]);
    expect(invalidate("default:orders")).toBe(1);
    expect(cacheStats().entries).toBe(1);
  });
});
