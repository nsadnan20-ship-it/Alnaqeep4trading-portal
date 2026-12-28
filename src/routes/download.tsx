import { createFileRoute, Link } from "@tanstack/react-router";
import { APP_RELEASE } from "@/lib/app-release";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Download, ShieldCheck, Smartphone } from "lucide-react";

export const Route = createFileRoute("/download")({
  head: () => ({
    meta: [
      { title: "تحميل تطبيق بوابة العامري الذكية — Android" },
      {
        name: "description",
        content:
          "الصفحة الرسمية لتحميل تطبيق بوابة العامري الذكية لأجهزة Android: نسخة إصدار موقّعة وآمنة، رابط ثابت واحد لجميع العملاء.",
      },
      { property: "og:title", content: "تحميل تطبيق بوابة العامري الذكية" },
      {
        property: "og:description",
        content: "أحدث نسخة رسمية موقّعة من تطبيق بوابة العامري الذكية لأجهزة Android.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DownloadPage,
});

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("ar", { dateStyle: "long" }).format(new Date(iso));
}

function DownloadPage() {
  const r = APP_RELEASE;

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-background to-muted/40 px-4 py-10">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <header className="text-center space-y-3">
          <img
            src="/icon-192.png"
            alt="شعار بوابة العامري الذكية"
            className="mx-auto h-20 w-20 rounded-2xl shadow-lg"
            width={80}
            height={80}
          />
          <h1 className="text-2xl font-bold">تحميل تطبيق بوابة العامري الذكية</h1>
          <p className="text-muted-foreground text-sm">
            النسخة الرسمية الوحيدة لأجهزة Android — موقّعة بمفتاح إنتاج ثابت.
          </p>
        </header>

        <Card className="border-primary/20 shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-primary" /> أحدث إصدار
              </span>
              <Badge variant="secondary">الإصدار {r.versionName}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* تنزيل من نفس النطاق مع سمة download: لا انتقال لصفحة خارجية ولا رسالة «مغادرة الموقع». */}
            <a href={r.downloadPath} download="alamri-portal-release.apk" rel="nofollow">
              <Button size="lg" className="w-full h-14 text-base font-bold gap-2">
                <Download className="h-5 w-5" />
                تحميل التطبيق (APK)
              </Button>
            </a>


            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border bg-card p-3">
                <dt className="text-muted-foreground text-xs">تاريخ آخر تحديث</dt>
                <dd className="font-semibold">{formatDate(r.releasedAt)}</dd>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <dt className="text-muted-foreground text-xs">رقم البناء</dt>
                <dd className="font-semibold">{r.versionCode}</dd>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <dt className="text-muted-foreground text-xs">متطلبات النظام</dt>
                <dd className="font-semibold">Android {r.minAndroid}</dd>
              </div>
              <div className="rounded-lg border bg-card p-3">
                <dt className="text-muted-foreground text-xs">الحجم التقريبي</dt>
                <dd className="font-semibold">{r.approxSizeMb} م.ب</dd>
              </div>
            </dl>

            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
              <p className="mb-2 flex items-center gap-2 font-semibold">
                <ShieldCheck className="h-4 w-4 text-primary" /> نسخة إصدار موقّعة
              </p>
              <ul className="space-y-1.5 text-muted-foreground">
                {r.notes.map((n) => (
                  <li key={n} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>{n}</span>
                  </li>
                ))}
                <li className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>معرّف الحزمة: {r.packageId}</span>
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">خطوات التثبيت</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <ol className="list-decimal space-y-1.5 pr-5">
              <li>اضغط «تحميل التطبيق» من هذه الصفحة على جهاز Android.</li>
              <li>افتح الملف بعد اكتمال التنزيل واسمح بالتثبيت من المتصفح عند الطلب.</li>
              <li>للتحديث لاحقًا: حمّل من نفس الرابط وثبّت فوق النسخة الحالية — بياناتك وطلباتك تبقى كما هي.</li>
            </ol>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          هذا الرابط هو المصدر الرسمي الوحيد للتطبيق. لا تُثبّت أي نسخة من مصدر آخر.{" "}
          <Link to="/auth" className="underline">
            الدخول إلى النسخة الإلكترونية
          </Link>
        </p>
      </div>
    </div>
  );
}
