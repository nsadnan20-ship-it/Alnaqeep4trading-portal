import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// كاش الحافة لقشرة الصفحة (HTML)
// قشرة الصفحة لا تحتوي أي بيانات مستخدم (المصادقة والبيانات تتم في المتصفح)،
// لذا تُخزَّن نسخة واحدة قرب المستخدم وتُخدَم فورًا بدل إعادة توليدها في كل فتح
// (كان ذلك يستهلك ~0.5 ثانية قبل أول بايت على شبكات الهاتف).
// ---------------------------------------------------------------------------
const SHELL_CACHE_CONTROL = "public, max-age=0, s-maxage=300, stale-while-revalidate=86400";

type EdgeCtx = { waitUntil?: (p: Promise<unknown>) => void };

function isCacheableShellRequest(request: Request): boolean {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) return false;
  if (url.pathname.startsWith("/_serverFn/")) return false;
  if (/\.[a-z0-9]+$/i.test(url.pathname)) return false;
  const accept = request.headers.get("accept") ?? "";
  if (!accept.includes("text/html")) return false;
  if (request.headers.get("authorization")) return false;
  return true;
}

function getEdgeCache(): Cache | undefined {
  // The production host uses dynamically loaded workers, where Cache API
  // currently throws at operation time even when caches.default is exposed.
  return undefined;
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const cacheable = isCacheableShellRequest(request);
      const cache = cacheable ? getEdgeCache() : undefined;
      const cacheKey = new Request(new URL(request.url).toString(), { method: "GET" });

      if (cache) {
        const hit = await cache.match(cacheKey);
        if (hit) {
          const headers = new Headers(hit.headers);
          headers.set("x-shell-cache", "HIT");
          return new Response(hit.body, { status: hit.status, headers });
        }
      }

      const handler = await getServerEntry();
      const response = await normalizeCatastrophicSsrResponse(
        await handler.fetch(request, env, ctx),
      );

      if (
        cache &&
        response.status === 200 &&
        (response.headers.get("content-type") ?? "").includes("text/html") &&
        !response.headers.has("set-cookie")
      ) {
        const headers = new Headers(response.headers);
        headers.set("cache-control", SHELL_CACHE_CONTROL);
        const cached = new Response(response.clone().body, { status: 200, headers });
        const waitUntil = (ctx as EdgeCtx | undefined)?.waitUntil;
        const put = cache.put(cacheKey, cached.clone()).catch(() => {});
        if (typeof waitUntil === "function") waitUntil(put);
        else await put;
        const out = new Headers(headers);
        out.set("x-shell-cache", "MISS");
        return new Response(cached.body, { status: 200, headers: out });
      }

      return response;
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};

