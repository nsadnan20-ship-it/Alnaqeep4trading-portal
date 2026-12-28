/**
 * API Contracts — العقود الموثقة بين منتجي Program 1.
 * ---------------------------------------------------
 * قاعدة ملزمة: لا يستورد أي منتج كودًا داخليًا من المنتج الآخر.
 * كل تواصل بين «Al-Amri Orders» و«Smart Merchant Assistant» يمر عبر
 * الأنواع والعقود المعرّفة هنا (نفس المخطط المستخدم في نقاط النهاية الفعلية).
 *
 * الإصدار: v1 — أي تغيير كاسر يتطلب عقدًا جديدًا (v2) مع فترة تعايش.
 */

export const CONTRACT_VERSION = "v1" as const;

export type ContractDirection = "orders→assistant" | "assistant→orders";
export type ContractTransport = "http" | "database-view" | "server-function";

export interface ContractDef {
  id: string;
  name: string;
  direction: ContractDirection;
  transport: ContractTransport;
  endpoint: string;
  /** الصلاحية أو آلية المصادقة المطلوبة */
  auth: string;
  description: string;
  requestShape: string;
  responseShape: string;
}

/* ─────────── 1) تغذية بيانات التشغيل من Orders إلى Assistant ─────────── */

/** لقطة صنف تُرسل من Orders إلى Assistant للتحليل. */
export interface ProductSnapshotDTO {
  sku: string;
  name: string | null;
  unit: string | null;
  category: string | null;
  price: number | null;
  cost: number | null;
  stock: number | null;
}

/** لقطة طلب مجمّعة (بدون بيانات شخصية) للتحليل التنفيذي. */
export interface OrderFactDTO {
  order_id: string;
  order_date: string;
  customer_code: string;
  total: number;
  lines: { sku: string; quantity: number; amount: number }[];
}

export interface OperationalFeedRequest {
  since?: string;
  datasets: ("products" | "orders" | "customers")[];
  limit?: number;
}

export interface OperationalFeedResponse {
  contract: typeof CONTRACT_VERSION;
  generated_at: string;
  products?: ProductSnapshotDTO[];
  orders?: OrderFactDTO[];
  customers?: { code: string; city: string | null; tier: string | null }[];
}

/* ─────────── 2) نتائج الذكاء من Assistant إلى Orders ─────────── */

export interface RecommendationDTO {
  id: string;
  kind: "restock" | "price" | "offer" | "customer";
  sku?: string;
  title: string;
  detail: string;
  confidence: number;
  created_at: string;
}

export interface StockAdviceRequest {
  skus: string[];
}

export interface StockAdviceResponse {
  contract: typeof CONTRACT_VERSION;
  items: { sku: string; suggested_order_qty: number; days_of_cover: number | null; status: "ok" | "low" | "excess" }[];
}

/* ─────────── سجل العقود (يُستخدم في التوثيق والاختبارات) ─────────── */

export const API_CONTRACTS: ContractDef[] = [
  {
    id: "operational-feed",
    name: "Operational Data Feed",
    direction: "orders→assistant",
    transport: "http",
    endpoint: "POST /api/public/onyx/ingest (وضع التغذية الداخلية) — عقد OperationalFeedRequest",
    auth: "مفتاح تكامل (api_key_hash) + تحقق من الحد المعدلي",
    description: "يزوّد منصة الذكاء بلقطات الأصناف والطلبات والعملاء دون بيانات شخصية حساسة.",
    requestShape: "OperationalFeedRequest",
    responseShape: "OperationalFeedResponse",
  },
  {
    id: "stock-advice",
    name: "Stock Advice",
    direction: "assistant→orders",
    transport: "server-function",
    endpoint: "serverFn: getStockAdvice — عقد StockAdviceRequest",
    auth: "جلسة مستخدم + صلاحية ai.insights.view",
    description: "يعيد توصيات إعادة الطلب وأيام التغطية لأصناف محددة لعرضها داخل منتج الطلبات.",
    requestShape: "StockAdviceRequest",
    responseShape: "StockAdviceResponse",
  },
  {
    id: "recommendations",
    name: "AI Recommendations Read Model",
    direction: "assistant→orders",
    transport: "database-view",
    endpoint: "public.ai_insights (قراءة فقط عبر DAL: aiRepo)",
    auth: "RLS + صلاحية ai.insights.view",
    description: "نموذج قراءة موحّد للتوصيات يستهلكه منتج الطلبات دون معرفة بمنطق الذكاء الداخلي.",
    requestShape: "—",
    responseShape: "RecommendationDTO[]",
  },
];
