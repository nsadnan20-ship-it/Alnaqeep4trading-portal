/**
 * تنبيه صوتي خفيف للأحداث التشغيلية (طلب جديد).
 * يعتمد Web Audio بدون أي ملفات صوت خارجية، ويحترم تفضيل المستخدم المحفوظ محليًا.
 */
const PREF_KEY = "alamri_sound_alerts";

export function soundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, on ? "on" : "off");
  } catch {
    /* تجاهل */
  }
}

/** نغمة قصيرة مزدوجة تدل على وصول طلب جديد. */
export function playNewOrderChime(): void {
  if (typeof window === "undefined" || !soundEnabled()) return;
  try {
    const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;
    [880, 1174].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = now + i * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.16);
    });
    setTimeout(() => ctx.close().catch(() => undefined), 700);
  } catch {
    /* الصوت اختياري — لا يؤثر على العمل */
  }
}
