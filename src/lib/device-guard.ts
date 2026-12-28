import { supabase } from "@/integrations/supabase/client";
import { getDeviceId, getDeviceLabel } from "@/lib/device-id";

export type DeviceCheck = "ok" | "bound" | "blocked" | "no_session" | "error";

/**
 * Verifies (and on first login, binds) the current device against the signed-in
 * account. Server-side enforced through the `register_device` RPC — a single
 * approved device per customer account. Staff accounts are exempt.
 */
export async function verifyDevice(): Promise<DeviceCheck> {
  try {
    const deviceId = await getDeviceId();
    const { data, error } = await supabase.rpc("register_device" as any, {
      _device_id: deviceId,
      _device_label: getDeviceLabel(),
      _user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 400) : null,
    } as any);
    if (error) return "error";
    return (data as DeviceCheck) ?? "error";
  } catch {
    return "error";
  }
}
