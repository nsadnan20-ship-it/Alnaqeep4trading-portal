/**
 * Stable, hard-to-spoof device identifier used for one-account-one-device binding.
 *
 * Strategy (layered, best-effort — browsers offer no true hardware ID):
 *  1. A persisted random secret stored in localStorage AND a long-lived cookie
 *     (survives localStorage clears in most cases, and vice-versa).
 *  2. A hardware/environment fingerprint (platform, screen, timezone, cores, memory).
 *  3. SHA-256 over both → the device id. Same machine+browser ⇒ same id.
 */

const LS_KEY = "alamri_device_secret_v1";
const COOKIE_KEY = "alamri_did";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  // 10 years
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=315360000; SameSite=Lax`;
}

function getOrCreateSecret(): string {
  let secret: string | null = null;
  try { secret = localStorage.getItem(LS_KEY); } catch { /* storage blocked */ }
  if (!secret) secret = readCookie(COOKIE_KEY);
  if (!secret) {
    secret =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  try { localStorage.setItem(LS_KEY, secret); } catch { /* ignore */ }
  writeCookie(COOKIE_KEY, secret);
  return secret;
}

function fingerprint(): string {
  if (typeof navigator === "undefined") return "ssr";
  const n: any = navigator;
  const s: any = typeof screen !== "undefined" ? screen : {};
  return [
    n.userAgent,
    n.platform ?? "",
    n.language ?? "",
    n.hardwareConcurrency ?? "",
    n.deviceMemory ?? "",
    n.maxTouchPoints ?? "",
    `${s.width ?? 0}x${s.height ?? 0}x${s.colorDepth ?? 0}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
  ].join("|");
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Deterministic fallback (non-secure contexts only)
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) { h1 ^= input.charCodeAt(i); h1 = Math.imul(h1, 0x01000193); }
  return (h1 >>> 0).toString(16).padStart(8, "0").repeat(8);
}

let cached: string | null = null;

/** Returns the stable device id for this browser/machine. */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  cached = await sha256Hex(`${getOrCreateSecret()}::${fingerprint()}`);
  return cached;
}

/** Human-friendly device label shown to the administration. */
export function getDeviceLabel(): string {
  if (typeof navigator === "undefined") return "غير معروف";
  const ua = navigator.userAgent;
  const os =
    /iPhone|iPad|iPod/i.test(ua) ? "iOS" :
    /Android/i.test(ua) ? "Android" :
    /Windows/i.test(ua) ? "Windows" :
    /Mac OS/i.test(ua) ? "macOS" :
    /Linux/i.test(ua) ? "Linux" : "نظام آخر";
  const browser =
    /Edg\//i.test(ua) ? "Edge" :
    /OPR\//i.test(ua) ? "Opera" :
    /Chrome\//i.test(ua) ? "Chrome" :
    /Firefox\//i.test(ua) ? "Firefox" :
    /Safari\//i.test(ua) ? "Safari" : "متصفح آخر";
  return `${os} · ${browser}`;
}
