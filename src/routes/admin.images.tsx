import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { optimizeFromUrl, isAlreadyOptimized, normalizeSquareFromUrl, isSquareNormalized } from "@/lib/image-optimize";
import { toast } from "sonner";
import { Play, Pause, ImageIcon, Zap, Crop } from "lucide-react";

export const Route = createFileRoute("/admin/images")({
  head: () => ({ meta: [{ title: "تحسين الصور | بوابة العامري" }] }),
  component: ImagesPage,
});

type Row = { table: "products" | "categories"; id: string; name: string; image_url: string };

function ImagesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(0);
  const [savedBytes, setSavedBytes] = useState(0);
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState<string>("");
  const stopRef = useRef(false);
  const [mode, setMode] = useState<"optimize" | "square">("optimize");

  const scan = async (nextMode: "optimize" | "square" = mode) => {
    setMode(nextMode);
    setDone(0); setFailed(0); setSavedBytes(0);
    const [{ data: prods }, { data: cats }] = await Promise.all([
      supabase.from("products").select("id,name,image_url").not("image_url", "is", null),
      (supabase as any).from("categories").select("id,name,image_url").not("image_url", "is", null),
    ]);
    const list: Row[] = [];
    const needs = (url: string) => (nextMode === "square" ? !isSquareNormalized(url) : !isAlreadyOptimized(url));
    (prods ?? []).forEach((p: any) => { if (needs(p.image_url)) list.push({ table: "products", id: p.id, name: p.name, image_url: p.image_url }); });
    (cats ?? []).forEach((c: any) => { if (needs(c.image_url)) list.push({ table: "categories", id: c.id, name: c.name, image_url: c.image_url }); });
    setRows(list);
    toast.success(
      nextMode === "square"
        ? `تم العثور على ${list.length} صورة تحتاج توحيد أبعاد`
        : `تم العثور على ${list.length} صورة تحتاج تحسين`,
    );
  };

  useEffect(() => { scan("optimize"); }, []);

  const processOne = async (r: Row) => {
    setCurrent(r.name);
    const { file, originalBytes, optimizedBytes } =
      mode === "square"
        ? await normalizeSquareFromUrl(r.image_url, 800, { quality: 0.85 })
        : await optimizeFromUrl(r.image_url, { maxWidth: 1400, maxHeight: 1400, quality: 0.82 });
    const tag = mode === "square" ? "sq800-" : "";
    const path = `${r.table === "categories" ? "categories/" : ""}${tag}${r.id}-${crypto.randomUUID()}.${file.name.split(".").pop()}`;
    const up = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (up.error) throw up.error;
    const { data } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
    const url = data?.signedUrl;
    if (!url) throw new Error("no signed url");
    const upd = await (supabase as any).from(r.table).update({ image_url: url }).eq("id", r.id);
    if (upd.error) throw upd.error;
    setSavedBytes((b) => b + Math.max(0, originalBytes - optimizedBytes));
  };

  const run = async () => {
    if (running) return;
    setRunning(true); stopRef.current = false;
    for (let i = 0; i < rows.length; i++) {
      if (stopRef.current) break;
      try { await processOne(rows[i]); setDone((d) => d + 1); }
      catch (e) { console.error(e); setFailed((f) => f + 1); }
      // Yield to UI so app stays responsive.
      await new Promise((r) => setTimeout(r, 60));
    }
    setRunning(false); setCurrent("");
    toast.success("انتهت المعالجة");
  };

  const stop = () => { stopRef.current = true; setRunning(false); };

  const total = rows.length;
  const pct = total ? Math.round(((done + failed) / total) * 100) : 0;
  const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
  const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Zap className="w-5 h-5 text-primary" />
        <h2 className="text-xl font-bold">تحسين الصور تلقائياً</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        وضع «توحيد الأبعاد» يجعل جميع الصور بمقاس ثابت 800×800 بكسل مع احتواء الصورة كاملة (contain) وتعبئة الفراغ بخلفية بيضاء، فتظهر القريبة والبعيدة بتنسيق واحد دون تشويه أو قص.
        <br />
        يتم ضغط الصور وتحويلها إلى WebP/AVIF وإزالة البيانات الوصفية. الصور الجديدة تُحسَّن تلقائياً عند الرفع؛ استخدم هذه الأداة لمعالجة الصور القديمة.
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="بحاجة للتحسين" value={String(total)} />
        <Kpi label="مكتمل" value={String(done)} />
        <Kpi label="فشل" value={String(failed)} />
        <Kpi label="مساحة موفّرة" value={mb(savedBytes)} />
      </div>

      <div className="bg-card border rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => scan()} disabled={running} className="h-10 px-3 rounded-lg border font-semibold text-sm hover:bg-muted disabled:opacity-60">
            إعادة الفحص
          </button>
          {!running && (
            <button
              onClick={() => scan(mode === "square" ? "optimize" : "square")}
              className="h-10 px-3 rounded-lg border font-semibold text-sm hover:bg-muted flex items-center gap-2"
            >
              <Crop className="w-4 h-4" />
              {mode === "square" ? "الوضع: توحيد الأبعاد 800×800" : "الوضع: ضغط وتحسين"}
            </button>
          )}
          {!running ? (
            <button onClick={run} disabled={!total} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-2 disabled:opacity-60">
              <Play className="w-4 h-4" /> {mode === "square" ? "توحيد أبعاد كل الصور" : "بدء المعالجة"}
            </button>
          ) : (
            <button onClick={stop} className="h-10 px-4 rounded-lg bg-destructive text-destructive-foreground font-semibold text-sm flex items-center gap-2">
              <Pause className="w-4 h-4" /> إيقاف
            </button>
          )}
          {current && <span className="text-xs text-muted-foreground truncate">جارٍ: {current}</span>}
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="text-xs text-muted-foreground">{pct}% — {done + failed}/{total}</div>
      </div>

      <div className="bg-card border rounded-2xl overflow-hidden">
        <div className="p-3 border-b font-bold flex items-center gap-2"><ImageIcon className="w-4 h-4" /> قائمة الصور</div>
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted sticky top-0 text-xs">
              <tr><th className="p-2 text-right">الاسم</th><th className="p-2">المصدر</th></tr>
            </thead>
            <tbody>
              {rows.slice(0, 200).map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="p-2">{r.name}</td>
                  <td className="p-2 text-xs text-muted-foreground truncate max-w-xs" dir="ltr">{r.table}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={2} className="p-6 text-center text-muted-foreground">لا توجد صور بحاجة للتحسين ✓</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card border rounded-2xl p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold text-primary">{value}</div>
    </div>
  );
}
