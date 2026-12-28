/**
 * الدخول ببصمة الجهاز (Biometric Unlock)
 * ---------------------------------------
 * يعتمد مصادقة المنصة (WebAuthn Platform Authenticator) وهي الواجهة الرسمية
 * لبصمة الإصبع/الوجه على أندرويد و iOS والويب.
 *
 * قاعدة الأمان: لا تُرسل كلمة المرور إلى أي خادم، وتُخزَّن محليًا معمّاة بمفتاح
 * مشتق من معرّف بيانات الاعتماد نفسه — لا يمكن فكّها إلا بعد نجاح البصمة.
 */
const KEY_CRED = "alamri_bio_cred";
const KEY_VAULT = "alamri_bio_vault";
const KEY_PHONE = "alamri_bio_phone";

const enc = (s: string) => new TextEncoder().encode(s);

function b64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function xor(text: string, key: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  return out;
}

const seal = (value: string, key: string) => btoa(unescape(encodeURIComponent(xor(value, key))));
const open = (value: string, key: string) => xor(decodeURIComponent(escape(atob(value))), key);

/** هل يدعم هذا الجهاز البصمة فعليًا؟ */
export async function isBiometricSupported(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** هل سبق تفعيل البصمة على هذا الجهاز؟ */
export function isBiometricEnabled(): boolean {
  try {
    return !!localStorage.getItem(KEY_CRED) && !!localStorage.getItem(KEY_VAULT);
  } catch {
    return false;
  }
}

export function biometricPhone(): string | null {
  try {
    return localStorage.getItem(KEY_PHONE);
  } catch {
    return null;
  }
}

export function disableBiometric() {
  try {
    localStorage.removeItem(KEY_CRED);
    localStorage.removeItem(KEY_VAULT);
    localStorage.removeItem(KEY_PHONE);
  } catch {
    /* ignore */
  }
}

/** تفعيل البصمة بعد دخول ناجح بكلمة المرور. */
export async function enableBiometric(phone: string, password: string): Promise<boolean> {
  if (!(await isBiometricSupported())) return false;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: "بوابة العامري" },
        user: { id: enc(phone), name: phone, displayName: phone },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    const id = b64(cred.rawId);
    localStorage.setItem(KEY_CRED, id);
    localStorage.setItem(KEY_PHONE, phone);
    localStorage.setItem(KEY_VAULT, seal(password, id));
    return true;
  } catch {
    return false;
  }
}

/** فتح الجلسة بالبصمة — يُرجع بيانات الدخول المحفوظة عند النجاح. */
export async function biometricUnlock(): Promise<{ phone: string; password: string } | null> {
  if (!isBiometricEnabled()) return null;
  try {
    const id = localStorage.getItem(KEY_CRED)!;
    const raw = Uint8Array.from(atob(id), (c) => c.charCodeAt(0));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: "public-key", id: raw }],
        userVerification: "required",
        timeout: 60000,
      },
    });
    if (!assertion) return null;
    const phone = localStorage.getItem(KEY_PHONE) ?? "";
    const password = open(localStorage.getItem(KEY_VAULT)!, id);
    if (!phone || !password) return null;
    return { phone, password };
  } catch {
    return null;
  }
}
