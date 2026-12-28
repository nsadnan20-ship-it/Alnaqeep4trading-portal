import { createFileRoute } from "@tanstack/react-router";
import { APP_RELEASE } from "@/lib/app-release";

// الرابط الثابت الرسمي لتحميل أحدث APK موقّع:
// Endpoint runs on the Vercel deployment host assigned to this project.
// لا تُفتح صفحة GitHub، ولا تظهر رسالة «مغادرة الموقع»، والملف الناتج هو نفس
// ملف الإصدار الموقّع بايتًا ببايت (لا إعادة بناء ولا مساس بالتوقيع).
// قراءة فقط: لا يمسّ قاعدة البيانات ولا الحسابات ولا الصلاحيات.

const FILE_NAME = "alamri-portal-release.apk";
const DEFAULT_REPO = "";

const FALLBACK = () =>
  new Response(null, {
    status: 302,
    headers: { "Cache-Control": "no-store", Location: "/download?apk=unavailable" },
  });

/** ذاكرة قصيرة لعنوان الأصل حتى لا نستعلم GitHub مع كل تنزيل. */
let cached: { url: string; at: number } | null = null;
const CACHE_MS = 5 * 60_000;

/** عنوان تنزيل الأصل من أحدث إصدار (المستودع خاص → يلزم توكن للقراءة). */
async function resolveAssetUrl(): Promise<{ url: string; auth: boolean } | null> {
  const direct = process.env["ANDROID_APK_URL"];
  if (direct) return { url: direct, auth: false };

  const token = process.env["GITHUB_PERSONAL_ACCESS_TOKEN"];
  if (!token) return null;

  if (cached && Date.now() - cached.at < CACHE_MS) return { url: cached.url, auth: true };

  const repo = (process.env["ANDROID_RELEASE_REPO"] || DEFAULT_REPO).trim();
  if (!repo) return null;
  const res = await fetch("https://api.github.com/repos/" + repo + "/releases/latest", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "alamri-portal",
    },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { assets?: Array<{ name: string; url: string }> };
  const asset = data.assets?.find((a) => a.name === FILE_NAME) ?? data.assets?.[0];
  if (!asset?.url) return null;
  cached = { url: asset.url, at: Date.now() };
  return { url: asset.url, auth: true };
}

async function proxy(request: Request, withBody: boolean): Promise<Response> {
  const target = await resolveAssetUrl().catch(() => null);
  if (!target) return FALLBACK();

  const headers: Record<string, string> = {
    Accept: "application/octet-stream",
    "User-Agent": "alamri-portal",
  };
  if (target.auth) {
    headers["Authorization"] = `Bearer ${process.env["GITHUB_PERSONAL_ACCESS_TOKEN"]}`;
  }
  // دعم الاستئناف في مدير تنزيل الهاتف.
  const range = request.headers.get("range");
  if (range) headers["Range"] = range;

  let upstream: Response;
  try {
    upstream = await fetch(target.url, { method: withBody ? "GET" : "HEAD", headers, redirect: "follow" });
  } catch {
    return FALLBACK();
  }
  if (!upstream.ok && upstream.status !== 206) {
    cached = null;
    return FALLBACK();
  }

  const out = new Headers({
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Disposition": `attachment; filename="${FILE_NAME}"`,
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    "X-Package-Id": APP_RELEASE.packageId,
    "X-App-Version": `${APP_RELEASE.versionName} (${APP_RELEASE.versionCode})`,
  });
  const len = upstream.headers.get("content-length");
  if (len) out.set("Content-Length", len);
  const cr = upstream.headers.get("content-range");
  if (cr) out.set("Content-Range", cr);

  return new Response(withBody ? upstream.body : null, {
    status: upstream.status === 206 ? 206 : 200,
    headers: out,
  });
}

export const Route = createFileRoute("/api/public/download/android")({
  server: {
    handlers: {
      GET: async ({ request }) => proxy(request, true),
      HEAD: async ({ request }) => proxy(request, false),
    },
  },
});
