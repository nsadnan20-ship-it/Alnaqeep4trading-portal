import { Inbox, ClipboardCheck, CheckCircle2, XCircle, Check } from "lucide-react";

/**
 * مراحل الطلب الموحّدة (ثلاث مراحل) — تُستخدم في شاشات العميل والإدارة
 * ومسؤول المبيعات والإشعارات بنفس الترتيب والألوان.
 *  1) تم استلام الطلب   → عند فتح الإدارة/المبيعات للطلب لأول مرة (سجل pending)
 *  2) جاري مراجعة الطلب → عند ضغط «مراجعة الطلب»
 *  3) تم تأكيد الطلب    → عند الاعتماد النهائي
 * الانتقال بين المراحل يدوي بالكامل حسب إجراء الموظف المختص.
 */
export const ORDER_STAGES = [
  { key: "pending", label: "تم استلام الطلب", icon: Inbox },
  { key: "reviewing", label: "جاري مراجعة الطلب", icon: ClipboardCheck },
  { key: "confirmed", label: "تم تأكيد الطلب", icon: CheckCircle2 },
] as const;

/** الحالات القديمة تُعامل كمرحلة «تم التأكيد» حفاظاً على الطلبات السابقة. */
const LEGACY_CONFIRMED = ["preparing", "out_for_delivery", "delivered"];

export function normalizeStatus(status: string): string {
  if (LEGACY_CONFIRMED.includes(status)) return "confirmed";
  if (status === "submitted") return "pending";
  return status;
}

export const STATUS_LABEL: Record<string, string> = {
  submitted: "تم استلام الطلب",
  pending: "تم استلام الطلب",
  reviewing: "جاري مراجعة الطلب",
  confirmed: "تم تأكيد الطلب",
  preparing: "تم تأكيد الطلب",
  out_for_delivery: "تم تأكيد الطلب",
  delivered: "تم تأكيد الطلب",
  cancelled: "ملغى",
};

/** لون ثابت لكل مرحلة — نفس اللون في كل الشاشات. */
export const STATUS_BADGE: Record<string, string> = {
  submitted: "bg-amber-100 text-amber-800",
  pending: "bg-amber-100 text-amber-800",
  reviewing: "bg-sky-100 text-sky-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  preparing: "bg-emerald-100 text-emerald-800",
  out_for_delivery: "bg-emerald-100 text-emerald-800",
  delivered: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-destructive/10 text-destructive",
};

const STAGE_COLORS = [
  { on: "bg-amber-500 border-amber-500 text-white", text: "text-amber-700" },
  { on: "bg-sky-600 border-sky-600 text-white", text: "text-sky-700" },
  { on: "bg-emerald-600 border-emerald-600 text-white", text: "text-emerald-700" },
];

export type OrderHistoryEntry = { status: string };

/**
 * يحسب آخر مرحلة مكتملة اعتماداً على الحالة وسجل الحالات.
 * «تم استلام الطلب» لا تُحتسب إلا بوجود سجل pending (أي فتح الإدارة للطلب).
 */
export function stageIndexOf(status: string, history?: OrderHistoryEntry[] | null): number {
  const s = normalizeStatus(status);
  if (s === "confirmed") return 2;
  if (s === "reviewing") return 1;
  const received = (history ?? []).some((h) => h?.status === "pending");
  return received ? 0 : -1;
}


export function OrderProgress({
  status,
  history,
  size = "md",
}: {
  status: string;
  history?: OrderHistoryEntry[] | null;
  size?: "sm" | "md";
}) {
  const s = normalizeStatus(status);
  const cancelled = s === "cancelled";
  const activeIdx = stageIndexOf(status, history);

  if (cancelled) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive">
        <XCircle className="w-5 h-5 shrink-0" />
        <span className="text-sm font-bold">تم إلغاء الطلب</span>
      </div>
    );
  }

  const dot = size === "sm" ? "w-7 h-7" : "w-9 h-9";
  const iconSize = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4";
  const label = size === "sm" ? "text-[10px]" : "text-xs";

  return (
    <div className="w-full" dir="rtl">
      <div className="relative flex items-start justify-between gap-0.5">
        <div
          className="absolute right-4 left-4 h-1 bg-muted rounded-full"
          style={{ top: size === "sm" ? "14px" : "18px" }}
        />
        <div
          className="absolute right-4 h-1 rounded-full bg-gradient-to-l from-violet-600 via-amber-500 to-emerald-600 transition-all duration-500"
          style={{
            top: size === "sm" ? "14px" : "18px",
            width: `calc((100% - 2rem) * ${Math.max(0, activeIdx) / (ORDER_STAGES.length - 1)})`,
          }}
        />
        {ORDER_STAGES.map((st, i) => {
          const done = i <= activeIdx;
          const active = i === activeIdx;
          const Icon = done ? Check : st.icon;
          const c = STAGE_COLORS[i];
          return (
            <div key={st.key} className="relative flex flex-col items-center gap-1 flex-1 min-w-0">
              <div
                className={`${dot} rounded-full flex items-center justify-center border-2 shrink-0 transition-all duration-300 ${
                  done
                    ? `${c.on}${active ? " shadow-lg scale-110" : ""}`
                    : "bg-card border-muted text-muted-foreground"
                }`}
              >
                <Icon className={iconSize} strokeWidth={done ? 3 : 2} />
              </div>
              <span
                className={`${label} text-center leading-tight font-semibold px-0.5 w-full ${
                  done ? c.text : "text-muted-foreground"
                }`}
              >
                {st.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
