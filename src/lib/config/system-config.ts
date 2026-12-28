/**
 * إعدادات النظام المركزية (System Configuration) — المرحلة السابعة (بند 15)
 * -------------------------------------------------------------------------
 * قاعدة معمارية ملزمة: كل سلوك في المرحلة السابعة هو **إعداد نظام** وليس
 * ميزة مثبّتة في الكود (Hardcoded Feature). أي قيمة قابلة للتغيير مستقبلًا
 * تُعرَّف هنا بقيمة افتراضية، وتُخزَّن التعديلات في
 * `admin_settings.system_config` (JSONB) دون أي تغيير في الهندسة المعمارية.
 *
 * قواعد:
 *  - لا تقرأ أي صفحة القيم من ثوابت محلية؛ المصدر الوحيد هو `useSystemConfig()`
 *    أو `resolveSystemConfig(settings)`.
 *  - الدمج عميق وآمن: أي مفتاح غير موجود في قاعدة البيانات يأخذ القيمة
 *    الافتراضية، فلا ينكسر أي سلوك قائم عند الترقية.
 */
import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsPrivateRepo } from "@/lib/data";

/** سياسة التعامل مع الصفوف المكررة داخل ملف الاستيراد أو مقابل قاعدة البيانات. */
export type DuplicatePolicy = "ignore" | "update" | "merge" | "reject" | "ask";

/** أنظمة ERP المدعومة أو المهيّأة للدعم مستقبلًا (بند 11 — Multi ERP Ready). */
export type ErpSource = "onyx" | "sap" | "oracle" | "odoo" | "generic";

export interface ImportSecurityConfig {
  /** الحد الأقصى لحجم الملف بالميغابايت */
  maxFileSizeMb: number;
  /** الامتدادات المسموحة */
  allowedExtensions: string[];
  /** أنواع MIME المسموحة (فارغة = تجاوز الفحص) */
  allowedMimeTypes: string[];
  /** منع حقن الصيغ في الخلايا (Formula/CSV Injection) */
  blockFormulaInjection: boolean;
  /** منع مسارات الملفات الملتوية (Path Traversal) */
  blockPathTraversal: boolean;
  /** حد المعدل: عدد عمليات الاستيراد المسموحة خلال النافذة */
  rateLimitPerWindow: number;
  /** طول نافذة حد المعدل بالدقائق */
  rateLimitWindowMinutes: number;
}

export interface LargeFileConfig {
  /** حجم الدفعة الواحدة */
  chunkSize: number;
  /** الحد الأقصى لعدد الصفوف في الملف الواحد */
  maxRows: number;
  /** عدد محاولات إعادة المحاولة لكل دفعة فاشلة */
  retryAttempts: number;
  /** زمن الانتظار الأولي بين المحاولات (ms) — يتضاعف تصاعديًا */
  retryBackoffMs: number;
  /** استئناف المهام غير المكتملة من آخر مؤشر */
  resumeEnabled: boolean;
}

export interface ImportPlatformConfig {
  /** تنفيذ التحقق في منطقة مؤقتة قبل الحفظ (بند 6) */
  sandboxEnabled: boolean;
  /** السياسة الافتراضية للتكرار */
  defaultDuplicatePolicy: DuplicatePolicy;
  /** سياسة مستقلة لكل وحدة/جدول (بند 7) */
  duplicatePolicyByModule: Record<string, DuplicatePolicy>;
  /** إنتاج تقرير جودة بعد كل استيراد (بند 9) */
  qualityReportEnabled: boolean;
  /** الحد الأدنى المقبول لدرجة الجودة قبل السماح بالتطبيق (0-100) */
  qualityMinScore: number;
  /** منع الاستيراد من خارج المركز الموحّد (بند 2 و 3) */
  centralizedOnly: boolean;
  security: ImportSecurityConfig;
  largeFile: LargeFileConfig;
}

export interface ExportPlatformConfig {
  /** أقصى عدد صفوف يُصدَّر من المتصفح مباشرة */
  maxClientRows: number;
  /** الصيغ المتاحة افتراضيًا */
  formats: Array<"excel" | "csv" | "pdf" | "print">;
  /** إلزام ترويسة البيانات الوصفية في كل ملف */
  requireMetaHeader: boolean;
  /** إلزام تسجيل منفّذ التصدير في التقارير الحساسة */
  requireActorForSensitive: boolean;
}

export interface AiPromptDef {
  id: string;
  title: string;
  /** الوحدة المستهدفة: assistant | executive | reports */
  scope: "assistant" | "executive" | "reports";
  prompt: string;
  enabled: boolean;
}

export interface AiPlatformConfig {
  enabled: boolean;
  defaultModel: string;
  fallbackModel: string;
  temperature: number;
  maxTokens: number;
  /** المساعد للقراءة فقط — لا يكتب في قاعدة البيانات */
  assistantReadOnly: boolean;
  recommendationsEnabled: boolean;
  predictionsEnabled: boolean;
  /** عدد أيام التغطية المستهدفة في محرك التوصيات */
  targetCoverDays: number;
  /** أفق التنبؤ بالأيام */
  forecastHorizonDays: number;
  auditEnabled: boolean;
  /** مكتبة الأوامر الجاهزة — إعداد نظام وليست ثوابت في الكود */
  prompts: AiPromptDef[];
}

export interface UxPlatformConfig {
  /** اسم المجموعة الافتراضية لصفحة العميل (قابل للتغيير من الإعدادات) */
  defaultCustomerCategory: string;
  /** حفظ آخر مجموعة اختارها العميل واستعادتها عند العودة */
  rememberLastCategory: boolean;
  /** شريط المجموعات الأفقي يدعم RTL */
  categoryStripRtl: boolean;
  /** تأكيد تسجيل الخروج */
  confirmLogout: boolean;
  /** تأكيد مغادرة التطبيق */
  confirmAppExit: boolean;
  /** تحذير إضافي عند وجود بيانات غير محفوظة */
  warnUnsavedChanges: boolean;
  /** توحيد هوية صفحة تسجيل الدخول مع ثيم التطبيق المركزي */
  unifiedAuthTheme: boolean;
  /** تفعيل قسم «العروض» في واجهة العميل */
  offersSectionEnabled: boolean;
  /** الاختيار اليومي التلقائي للمجموعة في واجهة العميل */
  dailyCategoryRotation: boolean;
}

export interface SystemConfig {
  import: ImportPlatformConfig;
  export: ExportPlatformConfig;
  ai: AiPlatformConfig;
  ux: UxPlatformConfig;
}

/** القيم الافتراضية — تعكس السلوك الحالي للنظام حرفيًا (لا كسر لأي وظيفة). */
export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  import: {
    sandboxEnabled: true,
    defaultDuplicatePolicy: "update",
    duplicatePolicyByModule: {
      products: "update",
      categories: "ignore",
      product_prices: "update",
      ai_products_snapshot: "update",
      ai_stock_snapshot: "update",
      ai_sales_snapshot: "update",
      ai_purchases_snapshot: "update",
      ai_stock_movements_snapshot: "update",
      ai_customer_receivables_snapshot: "update",
      ai_supplier_obligations_snapshot: "update",
      ai_cashiers_snapshot: "update",
      ai_customers_snapshot: "update",
    },
    qualityReportEnabled: true,
    qualityMinScore: 0,
    centralizedOnly: true,
    security: {
      maxFileSizeMb: 25,
      allowedExtensions: ["xlsx", "xls", "xlsm", "csv", "tsv", "txt", "json", "pdf", "png", "jpg", "jpeg", "webp"],
      allowedMimeTypes: [
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
        "text/csv",
        "application/csv",
        "text/plain",
        "application/pdf",
        "application/json",
        "text/tab-separated-values",
        "image/png",
        "image/jpeg",
        "image/webp",
        "application/octet-stream",
      ],
      blockFormulaInjection: true,
      blockPathTraversal: true,
      rateLimitPerWindow: 20,
      rateLimitWindowMinutes: 10,
    },
    largeFile: {
      chunkSize: 500,
      maxRows: 200_000,
      retryAttempts: 2,
      retryBackoffMs: 800,
      resumeEnabled: true,
    },
  },
  export: {
    maxClientRows: 20_000,
    formats: ["excel", "csv", "pdf", "print"],
    requireMetaHeader: true,
    requireActorForSensitive: true,
  },
  ai: {
    enabled: true,
    defaultModel: "google/gemini-2.5-flash",
    fallbackModel: "google/gemini-2.5-flash-lite",
    temperature: 0.2,
    maxTokens: 2048,
    assistantReadOnly: true,
    recommendationsEnabled: true,
    predictionsEnabled: true,
    targetCoverDays: 21,
    forecastHorizonDays: 30,
    auditEnabled: true,
    prompts: [
      { id: "stock-risk", title: "أصناف على وشك النفاد", scope: "assistant", enabled: true,
        prompt: "اعرض الأصناف التي ستنفد خلال أيام التغطية المستهدفة مع الكمية المقترحة للشراء." },
      { id: "frozen-capital", title: "رأس المال المجمّد", scope: "executive", enabled: true,
        prompt: "حلّل الأصناف بطيئة الحركة وقيمة رأس المال المجمّد فيها واقترح خطة تصريف." },
      { id: "top-customers", title: "أفضل العملاء", scope: "reports", enabled: true,
        prompt: "اعرض أعلى 20 عميلًا بالمبيعات خلال آخر 3 أشهر مع نسبة المساهمة." },
      { id: "liquidity-week", title: "قرار السيولة الأسبوعي", scope: "executive", enabled: true,
        prompt: "قارن الالتزامات المستحقة خلال 7 أيام بالسيولة المتاحة واقترح أولويات الدفع." },
    ],
  },
  ux: {
    defaultCustomerCategory: "الدقيق",
    rememberLastCategory: true,
    categoryStripRtl: true,
    confirmLogout: true,
    confirmAppExit: true,
    warnUnsavedChanges: true,
    unifiedAuthTheme: true,
    offersSectionEnabled: true,
    dailyCategoryRotation: true,
  },
};

type Plain = Record<string, unknown>;

/** دمج عميق آمن: القيم المخزّنة تعلو على الافتراضية دون فقدان أي مفتاح. */
export function deepMerge<T>(base: T, patch: unknown): T {
  if (patch == null || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out: Plain = { ...(base as unknown as Plain) };
  for (const [k, v] of Object.entries(patch as Plain)) {
    const cur = out[k];
    if (cur && typeof cur === "object" && !Array.isArray(cur) && v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = deepMerge(cur, v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as unknown as T;
}

/** حل الإعداد النهائي من صف `admin_settings`. */
export function resolveSystemConfig(settings: unknown): SystemConfig {
  const raw = (settings as { system_config?: unknown } | null)?.system_config;
  return deepMerge(DEFAULT_SYSTEM_CONFIG, raw);
}

/** سياسة التكرار الفعّالة لوحدة/جدول محدد. */
export function duplicatePolicyFor(cfg: SystemConfig, moduleKey: string): DuplicatePolicy {
  return cfg.import.duplicatePolicyByModule[moduleKey] ?? cfg.import.defaultDuplicatePolicy;
}

export const DUPLICATE_POLICY_LABELS: Record<DuplicatePolicy, string> = {
  ignore: "تجاهل المكرر (Ignore)",
  update: "تحديث السجل (Update)",
  merge: "دمج الحقول غير الفارغة (Merge)",
  reject: "رفض الصف (Reject)",
  ask: "سؤال المستخدم (Ask User)",
};

export const ERP_SOURCE_LABELS: Record<ErpSource, string> = {
  onyx: "Onyx Pro",
  sap: "SAP",
  oracle: "Oracle",
  odoo: "Odoo",
  generic: "نظام عام / CSV",
};

/**
 * Hook مركزي: قراءة الإعداد وحفظه.
 * المصدر هو الجدول الداخلي المحمي `admin_settings_private` (مديرون فقط)،
 * ومَن لا يملك صلاحية القراءة يحصل على القيم الافتراضية دون كسر أي سلوك.
 */
/** هل توجد جلسة محفوظة؟ فحص محلي فوري بلا أي طلب شبكة. */
function hasStoredSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function useSystemConfig() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-settings-private"],
    queryFn: async () => (await settingsPrivateRepo.get().catch(() => null)) as Plain | null,
    staleTime: 5 * 60_000,
    // الزائر غير المسجّل يحصل على القيم الافتراضية أصلًا (RLS)، فلا داعي لطلب
    // شبكي في مسار بدء التشغيل.
    enabled: hasStoredSession(),
  });

  const config = useMemo(() => resolveSystemConfig(q.data), [q.data]);

  const save = useCallback(
    async (patch: Partial<SystemConfig> | Plain) => {
      const next = deepMerge(config, patch);
      await settingsPrivateRepo.update({ system_config: next as unknown as Plain });
      await qc.invalidateQueries({ queryKey: ["admin-settings-private"] });
      return next;
    },
    [config, qc],
  );

  return { config, isLoading: q.isLoading, save };
}
