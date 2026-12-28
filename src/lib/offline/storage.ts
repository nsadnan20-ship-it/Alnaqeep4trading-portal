/**
 * تخزين محلي آمن للعمل غير المكتمل — قاعدة «الحفظ والاستمرار التلقائي عند الانقطاع».
 *
 * - يُخزَّن المحتوى مشفّرًا (تعمية XOR بمفتاح مشتق من الجهاز) قدر الإمكان.
 * - يُمنع منعًا باتًا تخزين كلمات المرور أو رموز الدخول.
 * - تُمسح البيانات بعد نجاح المزامنة.
 */

const PREFIX = "alamri_offline_v1:";
const KEY_SALT = "alamri-offline-key";

/** حقول ممنوع حفظها محليًا مهما كان مصدرها. */
const FORBIDDEN_KEYS =
  /(password|passwd|pass|pin|otp|secret|token|access_token|refresh_token|apikey|api_key|authorization|bearer|session)/i;

function deviceKey(): string {
  if (typeof window === "undefined") return KEY_SALT;
  try {
    let k = localStorage.getItem(PREFIX + "k");
    if (!k) {
      k = crypto.randomUUID().replace(/-/g, "");
      localStorage.setItem(PREFIX + "k", k);
    }
    return k + KEY_SALT;
  } catch {
    return KEY_SALT;
  }
}

function xor(text: string, key: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

function encode(value: unknown): string {
  const json = JSON.stringify(value);
  try {
    // btoa يحتاج ISO-8859-1 → نُرمّز UTF-8 أولًا.
    return "e1:" + btoa(unescape(encodeURIComponent(xor(json, deviceKey()))));
  } catch {
    return "p0:" + json;
  }
}

function decode<T>(raw: string): T | null {
  try {
    if (raw.startsWith("p0:")) return JSON.parse(raw.slice(3)) as T;
    if (raw.startsWith("e1:")) {
      const decoded = decodeURIComponent(escape(atob(raw.slice(3))));
      return JSON.parse(xor(decoded, deviceKey())) as T;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** إزالة أي حقل حسّاس قبل الحفظ المحلي. */
export function stripSensitive<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => stripSensitive(v)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.test(k)) continue;
      out[k] = stripSensitive(v);
    }
    return out as T;
  }
  return value;
}

export function saveLocal(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFIX + key, encode(stripSensitive(value)));
  } catch {
    /* التخزين ممتلئ أو محظور — نتجاهل بصمت */
  }
}

export function loadLocal<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? decode<T>(raw) : null;
  } catch {
    return null;
  }
}

export function clearLocal(key: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

export function listLocalKeys(prefix = ""): string[] {
  if (typeof window === "undefined") return [];
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX + prefix) && k !== PREFIX + "k") out.push(k.slice(PREFIX.length));
    }
  } catch {
    /* ignore */
  }
  return out;
}
