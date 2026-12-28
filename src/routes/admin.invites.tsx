import { createFileRoute } from "@tanstack/react-router";
import { ALL_TIERS, TIER_LABEL, TIER_COLOR } from "@/lib/tiers";
import { Copy, Check } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/invites")({
  component: AdminInvites,
});

function AdminInvites() {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, []);

  const copy = async (url: string, tier: string) => {
    await navigator.clipboard.writeText(url);
    setCopied(tier);
    toast.success("تم النسخ");
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">روابط الدعوة</h2>
        <p className="text-sm text-muted-foreground mt-1">شارك الرابط المناسب مع العميل حسب فئته. سيتم تسجيله تلقائياً ضمن الفئة.</p>
      </div>
      <div className="space-y-3">
        {ALL_TIERS.map((tier) => {
          const url = `${origin}/join/${tier}`;
          return (
            <div key={tier} className="bg-card border rounded-2xl p-4 shadow-card">
              <div className="flex items-center justify-between mb-3">
                <span className={`text-sm font-bold px-3 py-1 rounded-full ${TIER_COLOR[tier]}`}>{TIER_LABEL[tier]}</span>
              </div>
              <div className="flex gap-2">
                <input readOnly value={url} className="flex-1 h-10 rounded-lg border bg-muted px-3 text-sm" dir="ltr" />
                <button onClick={() => copy(url, tier)} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1">
                  {copied === tier ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} نسخ
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
