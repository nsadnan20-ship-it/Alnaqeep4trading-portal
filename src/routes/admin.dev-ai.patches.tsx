import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listDevAiPatches, decideDevAiPatch, createDevAiPullRequest, getDevAiSettings, runDevAiPreflight } from "@/lib/dev-ai.functions";
import { toast } from "sonner";
import { CheckCircle2, XCircle, GitPullRequest, ExternalLink, ChevronDown, ChevronLeft, ShieldCheck, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/admin/dev-ai/patches")({
  component: PatchesPage,
});

const riskColors: Record<string, string> = {
  low: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

const statusColors: Record<string, string> = {
  proposed: "bg-slate-100 text-slate-800",
  approved: "bg-blue-100 text-blue-800",
  rejected: "bg-red-100 text-red-800",
  pr_created: "bg-purple-100 text-purple-800",
  merged: "bg-emerald-100 text-emerald-800",
  applied: "bg-emerald-100 text-emerald-800",
};

function PatchesPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listDevAiPatches);
  const decideFn = useServerFn(decideDevAiPatch);
  const prFn = useServerFn(createDevAiPullRequest);
  const settingsFn = useServerFn(getDevAiSettings);
  const preflightFn = useServerFn(runDevAiPreflight);

  const q = useQuery({ queryKey: ["dev-ai-patches"], queryFn: () => listFn() });
  const s = useQuery({ queryKey: ["dev-ai-settings"], queryFn: () => settingsFn() });
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const decide = useMutation({
    mutationFn: async (v: { id: string; decision: "approved" | "rejected"; reason?: string }) => decideFn({ data: v }),
    onSuccess: () => { toast.success("تم تسجيل القرار"); qc.invalidateQueries({ queryKey: ["dev-ai-patches"] }); },
    onError: (e: any) => toast.error(e?.message ?? "فشل"),
  });

  const preflight = useMutation({
    mutationFn: async (id: string) => preflightFn({ data: { patchId: id } }),
    onSuccess: (r: any) => {
      const st = r?.report?.status ?? "passed";
      if (st === "passed") toast.success("فحص السلامة: مطابق");
      else if (st === "warn") toast.warning("فحص السلامة: تحذيرات — يتطلب سبب تجاوز");
      else toast.error("فحص السلامة: فشل — لا يمكن إنشاء PR");
      qc.invalidateQueries({ queryKey: ["dev-ai-patches"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "فشل الفحص"),
  });

  const openPr = useMutation({
    mutationFn: async (v: { id: string; override?: string }) => prFn({ data: { patchId: v.id, override_reason: v.override } }),
    onSuccess: (r: any) => { toast.success(`تم إنشاء PR #${r.pr.number}`); qc.invalidateQueries({ queryKey: ["dev-ai-patches"] }); },
    onError: (e: any) => {
      const msg = e?.message ?? "";
      if (msg.includes("github_not_connected")) toast.error("اربط GitHub أولًا من الإعدادات");
      else if (msg.includes("github_settings_missing")) toast.error("حدد المالك والمستودع في الإعدادات");
      else if (msg.includes("preflight_failed")) toast.error("فحص السلامة فشل — أصلح المشاكل أولًا");
      else if (msg.includes("preflight_warn_requires_override")) toast.error("توجد تحذيرات — يلزم إدخال سبب تجاوز");
      else toast.error(msg || "فشل إنشاء PR");
    },
  });

  const githubReady = s.data?.github_connected && s.data?.settings?.github_owner && s.data?.settings?.github_repo;

  const preflightBadge = (st?: string) => {
    if (!st || st === "pending") return "bg-slate-100 text-slate-700";
    if (st === "passed") return "bg-emerald-100 text-emerald-800";
    if (st === "warn") return "bg-amber-100 text-amber-800";
    return "bg-red-100 text-red-800";
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">التعديلات المقترحة</h2>
          <div className={`text-xs px-2 py-1 rounded-full ${githubReady ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {githubReady ? "GitHub جاهز" : "GitHub غير مضبوط"}
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-1">اعتمد أو ارفض كل تعديل. عند الاعتماد يمكنك إنشاء Pull Request للمراجعة النهائية قبل الدمج.</p>
      </div>

      {q.isLoading && <div className="text-center text-muted-foreground text-sm p-8">جارٍ التحميل...</div>}
      {(q.data?.patches ?? []).length === 0 && !q.isLoading && (
        <div className="rounded-xl border bg-white p-8 text-center text-muted-foreground text-sm">
          لا توجد تعديلات مقترحة بعد — اطلب من المساعد اقتراح تعديل ثم احفظه هنا للمراجعة.
        </div>
      )}

      <div className="space-y-2">
        {(q.data?.patches ?? []).map((p: any) => (
          <div key={p.id} className="rounded-xl border bg-white">
            <button onClick={() => setOpen((o) => ({ ...o, [p.id]: !o[p.id] }))} className="w-full p-3 flex items-center gap-2 text-right">
              {open[p.id] ? <ChevronDown className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              <span className="flex-1 font-bold text-sm truncate">{p.title}</span>
              {p.execution_mode && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {p.execution_mode === "direct" ? "تنفيذ مباشر" : "Patch"}
                </span>
              )}
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${preflightBadge(p.preflight_status)}`}>
                Preflight: {p.preflight_status ?? "pending"}
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${riskColors[p.risk_level] ?? "bg-slate-100"}`}>{p.risk_level}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${statusColors[p.status] ?? "bg-slate-100"}`}>{p.status}</span>
            </button>
            {open[p.id] && (
              <div className="border-t p-4 space-y-3 text-sm">
                {p.category && <div className="text-xs text-muted-foreground">التصنيف: {p.category}</div>}
                {p.description && <div className="whitespace-pre-wrap leading-relaxed">{p.description}</div>}
                {Array.isArray(p.files_touched) && p.files_touched.length > 0 && (
                  <div>
                    <div className="text-xs font-bold mb-1">الملفات المتأثرة:</div>
                    <ul className="text-xs list-disc ps-5 space-y-0.5">
                      {p.files_touched.map((f: string, i: number) => <li key={i} className="font-mono">{f}</li>)}
                    </ul>
                  </div>
                )}
                {p.diff && (
                  <details>
                    <summary className="text-xs cursor-pointer font-bold">عرض الـ diff</summary>
                    <pre className="mt-2 text-[11px] bg-slate-900 text-slate-100 p-3 rounded overflow-x-auto max-h-80">{p.diff}</pre>
                  </details>
                )}
                {p.safety_report && (
                  <div className="rounded-lg border bg-slate-50 p-3">
                    <div className="flex items-center gap-2 text-xs font-bold mb-2">
                      <ShieldCheck className="w-3.5 h-3.5" /> تقرير فحص السلامة (Preflight)
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${preflightBadge(p.safety_report.status)}`}>{p.safety_report.status}</span>
                      <span className="text-[10px] text-muted-foreground">أخطاء: {p.safety_report.summary?.errors ?? 0} · تحذيرات: {p.safety_report.summary?.warnings ?? 0}</span>
                    </div>
                    {Array.isArray(p.safety_report.checks) && (
                      <ul className="text-[11px] grid grid-cols-2 gap-1 mb-2">
                        {p.safety_report.checks.map((c: any, i: number) => (
                          <li key={i} className="flex items-center gap-1">
                            <span className={`inline-block w-2 h-2 rounded-full ${c.status === "passed" ? "bg-emerald-500" : c.status === "warn" ? "bg-amber-500" : c.status === "failed" ? "bg-red-500" : "bg-slate-400"}`} />
                            <span className="font-mono">{c.name}</span>
                            <span className="text-muted-foreground">— {c.status}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {Array.isArray(p.safety_report.issues) && p.safety_report.issues.length > 0 && (
                      <ul className="text-[11px] space-y-1">
                        {p.safety_report.issues.map((it: any, i: number) => (
                          <li key={i} className={`flex items-start gap-1 ${it.level === "error" ? "text-red-700" : it.level === "warn" ? "text-amber-700" : "text-slate-700"}`}>
                            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                            <span><span className="font-mono">[{it.code}]</span> {it.path ? <span className="font-mono">{it.path} — </span> : null}{it.message}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {p.decision_reason && (
                  <div className="text-xs text-muted-foreground">سبب القرار: {p.decision_reason}</div>
                )}
                {p.github_pr_url && (
                  <a href={p.github_pr_url} target="_blank" rel="noreferrer" className="text-xs text-blue-700 hover:underline inline-flex items-center gap-1">
                    <ExternalLink className="w-3 h-3" /> Pull Request #{p.github_pr_number}
                  </a>
                )}
                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  {p.status === "proposed" && (
                    <>
                      <button
                        onClick={() => decide.mutate({ id: p.id, decision: "approved" })}
                        className="text-xs bg-emerald-600 text-white rounded px-3 py-1.5 flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> اعتماد
                      </button>
                      <button
                        onClick={() => {
                          const r = prompt("سبب الرفض (اختياري):") ?? undefined;
                          decide.mutate({ id: p.id, decision: "rejected", reason: r });
                        }}
                        className="text-xs bg-red-600 text-white rounded px-3 py-1.5 flex items-center gap-1"
                      >
                        <XCircle className="w-3 h-3" /> رفض
                      </button>
                    </>
                  )}
                  {["proposed", "approved"].includes(p.status) && (
                    <button
                      onClick={() => preflight.mutate(p.id)}
                      disabled={preflight.isPending}
                      className="text-xs bg-slate-800 text-white rounded px-3 py-1.5 flex items-center gap-1 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3 h-3" /> تشغيل فحص السلامة
                    </button>
                  )}
                  {p.status === "approved" && (
                    <button
                      onClick={() => {
                        if (p.preflight_status === "failed") {
                          toast.error("فحص السلامة فشل — لا يمكن إنشاء PR");
                          return;
                        }
                        let override: string | undefined;
                        if (p.preflight_status === "warn") {
                          const r = prompt("توجد تحذيرات في فحص السلامة. اكتب سبب التجاوز:") ?? "";
                          if (!r.trim()) return;
                          override = r.trim();
                        }
                        openPr.mutate({ id: p.id, override });
                      }}
                      disabled={openPr.isPending || !githubReady || p.preflight_status === "failed"}
                      className="text-xs bg-purple-600 text-white rounded px-3 py-1.5 flex items-center gap-1 disabled:opacity-50"
                      title={
                        !githubReady ? "اربط GitHub من الإعدادات أولًا" :
                        p.preflight_status === "failed" ? "فحص السلامة فشل" : ""
                      }
                    >
                      <GitPullRequest className="w-3 h-3" /> إنشاء Pull Request
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
