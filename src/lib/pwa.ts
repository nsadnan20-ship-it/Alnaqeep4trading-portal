import { removeLegacyPwaCaches, unregisterLegacyWorkers } from "@/lib/pwa-recovery";

// Guarded PWA registration — only in production, non-preview, non-iframe.
function collectCoreAssets() {
  if (typeof document === "undefined") return [];
  return [
    ...Array.from(
      document.querySelectorAll<HTMLLinkElement>(
        'link[rel="stylesheet"], link[rel="preload"], link[rel="icon"], link[rel="apple-touch-icon"]',
      ),
    ).map((l) => l.href),
    ...Array.from(document.querySelectorAll<HTMLScriptElement>("script[src]")).map((s) => s.src),
    ...Array.from(document.querySelectorAll<HTMLImageElement>("img[src]")).map((i) => i.src),
    "/manifest.webmanifest",
    "/icon-192.png",
    "/icon-512.png",
    "/apple-touch-icon.png",
    "/favicon.png",
    "/logo-full.png",
  ].filter((u) => u && u.startsWith(window.location.origin));
}

/** تحميل الموارد الثابتة الأساسية فقط. لا نخزّن HTML للمسارات مسبقًا. */
export async function precacheCoreAssets(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    (reg.active ?? navigator.serviceWorker.controller)?.postMessage({
      type: "precache-assets",
      urls: collectCoreAssets(),
    });
  } catch {
    /* ignore */
  }
}

export function registerPWA() {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;

  const host = window.location.hostname;
  const inIframe = window.self !== window.top;
  const PRODUCTION_HOSTS: string[] = String(import.meta.env.VITE_PWA_PRODUCTION_HOSTS || "").split(",").map((host: string) => host.trim().toLowerCase()).filter(Boolean);
  const nativeBridge = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  const isNativeApp =
    nativeBridge?.isNativePlatform?.() === true ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    window.location.protocol === "capacitor:";
  const isProductionHost = PRODUCTION_HOSTS.includes(host);
  const killSwitch = new URLSearchParams(window.location.search).get("sw") === "off";
  const isDev = !import.meta.env.PROD;

  if (isNativeApp || isDev || inIframe || !isProductionHost || killSwitch) {
    void navigator.serviceWorker
      .getRegistrations?.()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if (typeof caches !== "undefined") {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
    return;
  }

  // The deployed /sw.js is a one-release cleanup worker. Registering it at the
  // old path lets returning browsers activate the cleanup even when v4 controls them.
  void removeLegacyPwaCaches(caches)
    .then(() => unregisterLegacyWorkers(navigator.serviceWorker))
    .catch(() => false)
    .finally(() => navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {}));
}
