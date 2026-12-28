import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createHash, randomBytes } from "node:crypto";
import { requirePermission } from "@/lib/rbac-guard";

// Admin-only server helpers for Onyx integration management.
// - toggleOnyxEnabled: flip the kill-switch
// - rotateOnyxApiKey: generate a new key, return it ONCE, store only its SHA-256 hash
// Never returns the previous key. Never logs the plain key.

async function assertAdmin(context: any, perm: any = "onyx.manage", op?: string) {
  await requirePermission(context, perm, op ?? "onyx-admin");
}

export const toggleOnyxEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { enabled: boolean }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await supabaseAdmin
      .from("onyx_config")
      .select("id")
      .limit(1)
      .maybeSingle();
    if (!cfg) throw new Error("config_missing");
    const { error } = await supabaseAdmin
      .from("onyx_config")
      .update({ enabled: data.enabled })
      .eq("id", cfg.id);
    if (error) throw new Error(error.message);
    return { ok: true, enabled: data.enabled };
  });

export const rotateOnyxApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context, "onyx.rotate", "rotateOnyxApiKey");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cfg } = await supabaseAdmin
      .from("onyx_config")
      .select("id")
      .limit(1)
      .maybeSingle();
    if (!cfg) throw new Error("config_missing");
    const plain = "onyx_" + randomBytes(32).toString("hex");
    const hash = createHash("sha256").update(plain, "utf8").digest("hex");
    const { error } = await supabaseAdmin
      .from("onyx_config")
      .update({ api_key_hash: hash, last_rotated_at: new Date().toISOString() })
      .eq("id", cfg.id);
    if (error) throw new Error(error.message);
    // Returned once; the plain value is never persisted or logged.
    return { api_key: plain };
  });

// Read-only integration observability (Phase 5): health + reconciliation report.
export const getOnyxHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context, "onyx.health.view", "getOnyxHealth");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { readOnyxHealth } = await import("@/lib/integrations/onyx/onyx.service.server");
    return await readOnyxHealth(supabaseAdmin);
  });

export const getOnyxReconciliation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context, "onyx.reconcile.view", "getOnyxReconciliation");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { readOnyxReconciliation } = await import("@/lib/integrations/onyx/onyx.service.server");
    return await readOnyxReconciliation(supabaseAdmin);
  });
