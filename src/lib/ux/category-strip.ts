/**
 * شريط المجموعات الأفقي — المرحلة السابعة (بند 15) + الاختيار اليومي التلقائي.
 * - مجموعة اليوم تُختار تلقائيًا بالتناوب حسب توقيت اليمن (UTC+3): السكر ثم الدقيق ثم الباقي.
 * - يمكن للعميل بعدها اختيار «الكل» أو أي مجموعة يدويًا (يُحفظ اختياره لليوم نفسه).
 * - التمرير يحترم اتجاه RTL ويُبقي المجموعة النشطة ظاهرة.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSystemConfig } from "@/lib/config/system-config";

const STORAGE_KEY = "shop.lastCategoryId";
const STORAGE_DAY_KEY = "shop.lastCategoryDay";

/** ترتيب بدء الدوران اليومي (الأسماء كما هي في قاعدة البيانات). */
const ROTATION_SEED = ["السكر", "الدقيق"];

export interface CategoryLike { id: string; name: string }

/** رقم اليوم بتوقيت اليمن (UTC+3) — يتغير عند منتصف الليل المحلي. */
export function yemenDayNumber(now: Date = new Date()): number {
  return Math.floor((now.getTime() + 3 * 3600_000) / 86_400_000);
}

/** مجموعة اليوم بالتناوب دون تغيير ترتيب العرض. */
export function dailyCategoryId(
  categories: readonly CategoryLike[],
  day: number = yemenDayNumber(),
): string | null {
  if (!categories.length) return null;
  const norm = (s: string) => s.trim();
  const seeded: CategoryLike[] = [];
  for (const name of ROTATION_SEED) {
    const hit = categories.find((c) => norm(c.name) === name);
    if (hit && !seeded.includes(hit)) seeded.push(hit);
  }
  const order = [...seeded, ...categories.filter((c) => !seeded.includes(c))];
  return order[((day % order.length) + order.length) % order.length]!.id;
}

export function useCategoryStrip(categories: readonly CategoryLike[] | undefined) {
  const { config } = useSystemConfig();
  const ux = config.ux;
  const [activeCat, setActive] = useState<string | null>(null);
  const initialized = useRef(false);

  // التهيئة مرة واحدة: اختيار اليوم المحفوظ ← مجموعة اليوم التلقائية ← الافتراضي ← الكل.
  useEffect(() => {
    if (initialized.current || !categories?.length) return;
    initialized.current = true;
    const today = String(yemenDayNumber());
    let next: string | null = null;

    if (ux.rememberLastCategory && typeof window !== "undefined") {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const savedDay = window.localStorage.getItem(STORAGE_DAY_KEY);
      if (saved && savedDay === today && categories.some((c) => c.id === saved)) next = saved;
    }
    if (!next && ux.dailyCategoryRotation) {
      next = dailyCategoryId(categories);
    }
    if (!next && ux.defaultCustomerCategory) {
      const wanted = ux.defaultCustomerCategory.trim();
      next = categories.find((c) => c.name.trim() === wanted)?.id ?? null;
    }
    setActive(next);
  }, [categories, ux.rememberLastCategory, ux.defaultCustomerCategory, ux.dailyCategoryRotation]);

  const setActiveCat = useCallback(
    (id: string | null) => {
      setActive(id);
      if (typeof window === "undefined") return;
      if (ux.rememberLastCategory && id) {
        window.localStorage.setItem(STORAGE_KEY, id);
        window.localStorage.setItem(STORAGE_DAY_KEY, String(yemenDayNumber()));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem(STORAGE_DAY_KEY);
      }
    },
    [ux.rememberLastCategory],
  );

  /** إبقاء العنصر النشط ضمن مجال الرؤية داخل شريط RTL. */
  const stripRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [activeCat, categories]);

  const todayCat = categories?.length && ux.dailyCategoryRotation ? dailyCategoryId(categories) : null;

  return { activeCat, setActiveCat, stripRef, rtl: ux.categoryStripRtl, todayCat };
}
