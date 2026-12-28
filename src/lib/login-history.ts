import { supabase } from "@/integrations/supabase/client";

// Best-effort device string from user agent.
function detectDevice(ua: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Unknown";
}

// Best-effort public IP (privacy-friendly, non-blocking).
async function getIP(): Promise<string | null> {
  try {
    const res = await fetch("https://api.ipify.org?format=json", { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return null;
    const j = await res.json();
    return j.ip ?? null;
  } catch { return null; }
}

export async function recordLogin(userId: string) {
  try {
    const ua = navigator.userAgent;
    const ip = await getIP();
    await supabase.from("login_history").insert({
      user_id: userId,
      ip_address: ip,
      user_agent: ua,
      device: detectDevice(ua),
    });
  } catch { /* ignore */ }
}
