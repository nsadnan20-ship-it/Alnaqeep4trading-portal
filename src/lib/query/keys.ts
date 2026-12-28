/**
 * مفاتيح الاستعلامات وسياسات الـ Cache — المرحلة السادسة (بند 7 و 8)
 * -----------------------------------------------------------------
 * مصدر واحد لمفاتيح TanStack Query ولمُدد `staleTime` / `gcTime`
 * حسب نوع البيانات، بدل مدة واحدة لكل الاستعلامات.
 */

/** سياسات التخزين المؤقت حسب طبيعة البيانات. */
export const CACHE = {
  /** بيانات شبه ثابتة: الإعدادات، المظهر، التصنيفات. */
  static: { staleTime: 10 * 60_000, gcTime: 30 * 60_000 },
  /** بيانات مرجعية تتغير ببطء: الأصناف، المستخدمون، الصلاحيات. */
  reference: { staleTime: 5 * 60_000, gcTime: 15 * 60_000 },
  /** تقارير وتحليلات: مكلفة الحساب وتتحمل قِدَمًا قصيرًا. */
  reports: { staleTime: 3 * 60_000, gcTime: 10 * 60_000 },
  /** بيانات تشغيلية حيّة: الطلبات، الإشعارات، الصحة. */
  live: { staleTime: 15_000, gcTime: 5 * 60_000 },
  /** بيانات حسّاسة (تدقيق/أخطاء/أجهزة): لا تُخزَّن طويلًا في ذاكرة مشتركة. */
  sensitive: { staleTime: 0, gcTime: 60_000 },
} as const;

export type CachePolicy = keyof typeof CACHE;

/** إرجاع خيارات الاستعلام لسياسة محددة. */
export function cachePolicy(policy: CachePolicy) {
  return CACHE[policy];
}

/**
 * مفاتيح الاستعلامات الموحّدة.
 * أي استعلام جديد يجب أن يستخدم مفتاحًا من هنا لتجنّب تكرار المفاتيح
 * وتعذّر الإبطال (invalidation) الدقيق.
 */
export const qk = {
  settings: () => ["settings", "admin_settings"] as const,
  appearance: () => ["settings", "appearance"] as const,

  categories: (scope: string = "all") => ["catalog", "categories", scope] as const,
  products: (scope: Record<string, unknown> | string = "all") => ["catalog", "products", scope] as const,
  product: (id: string) => ["catalog", "product", id] as const,

  orders: (scope: Record<string, unknown> | string = "all") => ["orders", "list", scope] as const,
  order: (id: string) => ["orders", "detail", id] as const,

  customers: (scope: Record<string, unknown> | string = "all") => ["customers", "list", scope] as const,
  devices: (scope: string = "all") => ["customers", "devices", scope] as const,
  users: () => ["users", "list"] as const,

  reports: (id: string, params?: Record<string, unknown>) =>
    (params ? (["reports", id, params] as const) : (["reports", id] as const)),

  ai: (section: string, params?: Record<string, unknown>) =>
    (params ? (["ai", section, params] as const) : (["ai", section] as const)),

  onyx: (section: string) => ["onyx", section] as const,

  audit: (scope: Record<string, unknown> | string = "all") => ["monitoring", "audit", scope] as const,
  errors: (scope: Record<string, unknown> | string = "all") => ["monitoring", "errors", scope] as const,
  importJobs: (scope: Record<string, unknown> | string = "all") => ["monitoring", "import", scope] as const,
  health: () => ["monitoring", "health"] as const,
} as const;
