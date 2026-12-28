import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { MonitorSmartphone, RefreshCw, ExternalLink, Smartphone, Monitor } from "lucide-react";

export const Route = createFileRoute("/admin/workspace")({
  head: () => ({
    meta: [
      { title: "مساحة عمل المدير | بوابة العامري الذكية" },
      { name: "description", content: "معاينة واجهة العميل مباشرة داخل لوحة التحكم دون مغادرة مساحة العمل." },
      { property: "og:title", content: "مساحة عمل المدير | بوابة العامري الذكية" },
      { property: "og:description", content: "معاينة واجهة العميل مباشرة داخل لوحة التحكم." },
    ],
  }),
  component: ManagerWorkspace,
});

const VIEWS = [
  { key: "/shop", label: "الرئيسية" },
  { key: "/shop/offers", label: "العروض" },
  { key: "/shop/orders", label: "طلباتي" },
  { key: "/shop/cart", label: "السلة" },
] as const;

/**
 * مساحة عمل المدير — عرض واجهة العميل داخل لوحة التحكم للمتابعة والمراجعة
 * دون تسجيل خروج أو تبديل حساب. العرض للقراءة والمعاينة فقط.
 */
function ManagerWorkspace() {
  const [path, setPath] = useState<string>("/shop");
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [nonce, setNonce] = useState(0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <MonitorSmartphone className="w-5 h-5 text-primary" /> مساحة عمل المدير
        </h2>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border overflow-hidden text-xs font-bold">
            <button
              onClick={() => setDevice("mobile")}
              className={`h-9 px-3 flex items-center gap-1 ${device === "mobile" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              <Smartphone className="w-4 h-4" /> جوال
            </button>
            <button
              onClick={() => setDevice("desktop")}
              className={`h-9 px-3 flex items-center gap-1 ${device === "desktop" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              <Monitor className="w-4 h-4" /> سطح المكتب
            </button>
          </div>
          <button
            onClick={() => setNonce((n) => n + 1)}
            className="h-9 px-3 rounded-lg border text-xs font-bold hover:bg-muted flex items-center gap-1"
          >
            <RefreshCw className="w-4 h-4" /> تحديث
          </button>
          <a
            href={path}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-3 rounded-lg border text-xs font-bold hover:bg-muted flex items-center gap-1"
          >
            <ExternalLink className="w-4 h-4" /> فتح في تبويب
          </a>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        معاينة مباشرة لواجهة العميل بحسابك الحالي — للمتابعة والمراجعة دون مغادرة لوحة التحكم.
      </p>

      <div className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            onClick={() => setPath(v.key)}
            className={`h-9 px-3 rounded-full text-xs font-bold border transition ${
              path === v.key ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border bg-muted/20 p-3 flex justify-center">
        <iframe
          key={`${path}-${nonce}`}
          src={path}
          title="معاينة واجهة العميل"
          className={`bg-background rounded-xl border shadow-card ${device === "mobile" ? "w-[390px]" : "w-full"}`}
          style={{ height: 720 }}
        />
      </div>
    </div>
  );
}
