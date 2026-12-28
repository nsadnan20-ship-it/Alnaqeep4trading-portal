import { createServerFn } from "@tanstack/react-start";
import { aiApiKey, aiChatCompletionsUrl, connectorGatewayGithubUrl } from "@/lib/ai/gateway.server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scrubSecrets } from "@/lib/secret-scrub";
import { requirePermission } from "@/lib/rbac-guard";

// ----- helpers -----
// التحقق النهائي في قاعدة البيانات عبر السجل المركزي للصلاحيات
async function assertAdmin(context: any, perm: any = "devai.view", op?: string) {
  await requirePermission(context, perm, op ?? "dev-ai");
}

async function audit(context: any, action: string, entity?: string, entityId?: string, meta?: any) {
  await context.supabase.from("dev_ai_audit").insert({
    actor_id: context.userId,
    action,
    entity: entity ?? null,
    entity_id: entityId ?? null,
    meta: meta ?? null,
  });
}

// ================== CONVERSATIONS ==================

export const listDevAiConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase
      .from("dev_ai_conversations")
      .select("id,title,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(50);
    return { conversations: data ?? [] };
  });

export const getDevAiConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { data: conv } = await context.supabase
      .from("dev_ai_conversations").select("*").eq("id", data.id).single();
    const { data: msgs } = await context.supabase
      .from("dev_ai_messages").select("*").eq("conversation_id", data.id)
      .order("created_at", { ascending: true });
    return { conversation: conv, messages: msgs ?? [] };
  });

export const createDevAiConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ title: z.string().max(200).optional() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { data: conv, error } = await context.supabase
      .from("dev_ai_conversations")
      .insert({ user_id: context.userId, title: data.title || "محادثة جديدة" })
      .select().single();
    if (error) throw new Error(error.message);
    await audit(context, "create_conversation", "conversation", conv.id);
    return { conversation: conv };
  });

export const deleteDevAiConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    await context.supabase.from("dev_ai_conversations").delete().eq("id", data.id);
    await audit(context, "delete_conversation", "conversation", data.id);
    return { ok: true };
  });

// ================== CHAT (with tools) ==================

async function collectContext(context: any) {
  // last errors
  const { data: errs } = await context.supabase
    .from("error_logs").select("level,source,message,url,created_at")
    .order("created_at", { ascending: false }).limit(15);

  // recent patches
  const { data: patches } = await context.supabase
    .from("dev_ai_patches").select("id,title,status,risk_level,created_at")
    .order("created_at", { ascending: false }).limit(10);

  // db health
  const { data: health } = await context.supabase.rpc("system_health_check").select();

  // settings
  const { data: settings } = await context.supabase.from("dev_ai_settings").select("*").eq("id", 1).single();

  return {
    recent_errors: errs ?? [],
    recent_patches: patches ?? [],
    system_health: health ?? [],
    github: {
      configured: !!(settings?.github_owner && settings?.github_repo),
      owner: settings?.github_owner ?? null,
      repo: settings?.github_repo ?? null,
      branch: settings?.github_default_branch ?? "main",
    },
    project: {
      stack: "TanStack Start + React 19 + Supabase + Tailwind v4",
      backend: "قاعدة بيانات Postgres مُدارة (RLS, Realtime, Storage)",
      key_tables: [
        "profiles","user_roles","products","categories","product_prices",
        "orders","order_items","order_status_history","notifications",
        "error_logs","audit_logs","ai_*_snapshot","dev_ai_*",
      ],
      routes_root: "src/routes",
      server_fns_root: "src/lib/*.functions.ts",
    },
  };
}

export const chatDevAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    conversationId: z.string().uuid(),
    message: z.string().min(1).max(6000),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);

    const apiKey = aiApiKey();
    if (!apiKey) throw new Error("missing_ai_key");

    // save user msg
    await context.supabase.from("dev_ai_messages").insert({
      conversation_id: data.conversationId, role: "user", content: data.message,
    });

    // load recent history
    const { data: history } = await context.supabase
      .from("dev_ai_messages")
      .select("role,content")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: true })
      .limit(30);

    const ctx = await collectContext(context);

    const systemPrompt = [
      "أنت مساعد برمجي متقدم (Developer AI) لتطبيق «بوابة العامري للمواد الغذائية».",
      "دورك: تحليل الأخطاء، مراجعة الجودة والأمان، اقتراح وتنفيذ تحسينات عبر خط أنابيب آمن (اقتراح ← اعتماد المدير ← تطبيق فعلي على فرع تطوير عبر GitHub ← Pull Request للاعتماد النهائي والدمج على main).",
      "قواعد صارمة:",
      "1) لا تنفّذ أي تغيير مباشر على main أو الإنتاج. أي تعديل يُحفظ كـ Patch يمر بمرحلة اعتماد صريح من مدير النظام.",
      "2) عند القدرة على تقديم تنفيذ فعلي، أرفق حقل `files_changes` كمصفوفة من `{path, content}` بحيث `content` هو المحتوى الكامل الجديد للملف (وليس diff فقط). في هذه الحالة اضبط `execution_mode` على `direct` ليتم الالتزام (commit) بها فعليًا على فرع تطوير عند الاعتماد وفتح Pull Request مقابل الفرع الرئيسي.",
      "3) إذا تعذر التنفيذ المباشر (تعقيد، معلومات ناقصة، ملفات مولّدة، أو أذونات)، اضبط `execution_mode` على `patch` وقدّم `diff` وصفي مع شرح سبب تعذر التنفيذ المباشر.",
      "4) استند إلى البيانات المرفقة (أخطاء حديثة، فحص الصحة، إعدادات GitHub، بنية المشروع). لا تُخمِّن مسارات ملفات غير موجودة.",
      "5) إن اقترحت تغييرًا في قاعدة البيانات، اكتب SQL migration كامل مع GRANT + RLS واضحة داخل `description`، ولا تضعه ضمن `files_changes`.",
      "6) صنّف كل اقتراح: [Bug Fix] [Perf] [Security] [Refactor] [Feature] [DB/RLS] [Sync Onyx]، وحدّد مستوى الخطر low/medium/high/critical وخطة اختبار وخطوات تراجع.",
      "7) لا تكشف أسرارًا أو مفاتيح، ولا تعرض بيانات عملاء، ولا تُعدّل ملفات الأنماط التوليدية (routeTree.gen.ts) أو ملفات integrations/supabase التلقائية.",
      "8) أجب بالعربية بوضوح باستخدام Markdown.",
      "9) عند اقتراح Patch جاهز للاعتماد، اختم ردّك بكتلة JSON بين علامتين ```patch ... ``` بالحقول:",
      "   title, description, category, risk_level, execution_mode (\"direct\"|\"patch\"), files_touched (string[]), files_changes ([{path, content}] عند direct), diff (string اختياري).",
      "",
      "بيانات السياق (JSON):",
      "```json",
      scrubSecrets(JSON.stringify(ctx, null, 2)),
      "```",
    ].join("\n");

    const messages = [
      { role: "system", content: scrubSecrets(systemPrompt) },
      ...(history ?? []).map((m: any) => ({ role: m.role, content: scrubSecrets(String(m.content)) })),
    ];

    const res = await fetch(aiChatCompletionsUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: "google/gemini-2.5-flash", messages }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`ai_gateway_failed:${res.status}:${t.slice(0, 200)}`);
    }
    const j: any = await res.json();
    const answer: string = j.choices?.[0]?.message?.content ?? "";

    // Try to detect a proposed patch block and auto-persist it for review.
    let proposedPatch: any = null;
    let savedPatchId: string | null = null;
    const m = answer.match(/```patch\s*([\s\S]*?)```/);
    if (m) {
      try {
        const parsed = JSON.parse(m[1].trim());
        if (parsed && typeof parsed === "object" && parsed.title) {
          proposedPatch = parsed;
          const files_changes = Array.isArray(parsed.files_changes)
            ? parsed.files_changes.filter((f: any) => f && typeof f.path === "string" && typeof f.content === "string")
            : [];
          const execution_mode = parsed.execution_mode === "direct" && files_changes.length > 0 ? "direct" : "patch";
          const { data: row } = await context.supabase.from("dev_ai_patches").insert({
            conversation_id: data.conversationId,
            title: String(parsed.title).slice(0, 200),
            description: parsed.description ? String(parsed.description).slice(0, 8000) : null,
            category: parsed.category ? String(parsed.category).slice(0, 80) : null,
            risk_level: ["low","medium","high","critical"].includes(parsed.risk_level) ? parsed.risk_level : "low",
            files_touched: Array.isArray(parsed.files_touched) ? parsed.files_touched.slice(0, 100) : files_changes.map((f: any) => f.path),
            files_changes,
            execution_mode,
            diff: parsed.diff ? String(parsed.diff).slice(0, 200_000) : null,
            created_by: context.userId,
            status: "proposed",
          }).select("id").single();
          if (row) savedPatchId = row.id;
        }
      } catch { /* ignore malformed */ }
    }

    await context.supabase.from("dev_ai_messages").insert({
      conversation_id: data.conversationId,
      role: "assistant",
      content: answer,
      meta: proposedPatch ? { proposed_patch: true, patch_id: savedPatchId } : null,
    });

    await context.supabase.from("dev_ai_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.conversationId);

    return { answer, proposedPatch, patchId: savedPatchId };
  });

// ================== PATCHES ==================

export const listDevAiPatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase
      .from("dev_ai_patches").select("*")
      .order("created_at", { ascending: false }).limit(100);
    return { patches: data ?? [] };
  });

export const proposeDevAiPatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    conversationId: z.string().uuid().optional(),
    title: z.string().min(3).max(200),
    description: z.string().max(8000).optional(),
    category: z.string().max(80).optional(),
    risk_level: z.enum(["low","medium","high","critical"]).default("low"),
    execution_mode: z.enum(["direct","patch"]).default("patch"),
    files_touched: z.array(z.string()).default([]),
    files_changes: z.array(z.object({ path: z.string().min(1).max(500), content: z.string().max(500_000) })).default([]),
    diff: z.string().max(200_000).optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context, "devai.propose", "proposePatch");
    const mode = data.execution_mode === "direct" && data.files_changes.length > 0 ? "direct" : "patch";
    const { data: row, error } = await context.supabase.from("dev_ai_patches").insert({
      conversation_id: data.conversationId ?? null,
      title: data.title,
      description: data.description ?? null,
      category: data.category ?? null,
      risk_level: data.risk_level,
      files_touched: data.files_touched.length ? data.files_touched : data.files_changes.map((f) => f.path),
      files_changes: data.files_changes,
      execution_mode: mode,
      diff: data.diff ?? null,
      created_by: context.userId,
      status: "proposed",
    }).select().single();
    if (error) throw new Error(error.message);
    await audit(context, "propose_patch", "patch", row.id, { title: data.title, risk: data.risk_level, mode });
    return { patch: row };
  });

export const decideDevAiPatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid(),
    decision: z.enum(["approved","rejected"]),
    reason: z.string().max(2000).optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context, "devai.approve", "decidePatch");
    const { data: row, error } = await context.supabase.from("dev_ai_patches")
      .update({
        status: data.decision,
        decided_by: context.userId,
        decided_at: new Date().toISOString(),
        decision_reason: data.reason ?? null,
      }).eq("id", data.id).select().single();
    if (error) throw new Error(error.message);
    await audit(context, `patch_${data.decision}`, "patch", data.id, { reason: data.reason ?? null });
    return { patch: row };
  });

// ================== PREFLIGHT SAFETY CHECKS ==================
// Static analysis over the patch before any commit. Guards protected files,
// destructive SQL, RLS/policy tampering, Onyx integration surface, oversized
// or empty payloads, and secret leakage. Result is stored on the patch and
// createDevAiPullRequest refuses to run unless status is 'passed' or the
// admin passes an explicit override reason.

const PROTECTED_PATHS = [
  "src/integrations/supabase/client.ts",
  "src/integrations/supabase/client.server.ts",
  "src/integrations/supabase/auth-middleware.ts",
  "src/integrations/supabase/auth-attacher.ts",
  "src/integrations/supabase/types.ts",
  "src/routeTree.gen.ts",
  ".env",
  ".env.local",
  ".env.production",
  "supabase/config.toml",
  "package-lock.json",
  "bun.lockb",
];
const ONYX_SENSITIVE_PATHS = [
  "src/routes/api/public/onyx.ingest.ts",
  "src/routes/admin.onyx.tsx",
  "src/lib/onyx-import.ts",
  "src/lib/onyx-admin.functions.ts",
];
const SECRET_PATTERNS = [
  /sb_secret_[A-Za-z0-9_-]{10,}/,
  /service_role[^\n]{0,40}eyJ[A-Za-z0-9_-]{20,}/,
  /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
  /ghp_[A-Za-z0-9]{20,}/,
  /sk_live_[A-Za-z0-9]{20,}/,
];
const DESTRUCTIVE_SQL = [
  /\bdrop\s+(table|schema|database|policy|function|trigger)\b/i,
  /\btruncate\s+table\b/i,
  /\balter\s+table\s+\w+\s+disable\s+row\s+level\s+security\b/i,
  /\bgrant\s+all\s+on\s+.+\s+to\s+anon\b/i,
  /\bcreate\s+policy\s+[^;]+using\s*\(\s*true\s*\)/i,
];
const RLS_TOUCH = [/row\s+level\s+security/i, /create\s+policy/i, /alter\s+policy/i, /drop\s+policy/i];

function analyzePatch(patch: any) {
  const files: Array<{ path: string; content: string }> = Array.isArray(patch.files_changes)
    ? patch.files_changes.filter((f: any) => f && typeof f.path === "string" && typeof f.content === "string")
    : [];
  const issues: Array<{ level: "error" | "warn" | "info"; code: string; path?: string; message: string }> = [];
  const affected = files.map((f) => f.path);

  // 1) Empty direct-mode patch is a hard fail — nothing to commit.
  if (patch.execution_mode === "direct" && files.length === 0) {
    issues.push({ level: "error", code: "empty_direct_patch", message: "وضع التنفيذ المباشر بدون أي ملفات فعلية." });
  }

  // 2) Protected auto-generated / secret files.
  for (const f of files) {
    const clean = f.path.replace(/^\/+/, "");
    if (PROTECTED_PATHS.some((p) => clean === p || clean.endsWith("/" + p))) {
      issues.push({ level: "error", code: "protected_path", path: clean, message: "مسار محمي (توليد تلقائي أو أسرار) لا يجوز تعديله." });
    }
    if (ONYX_SENSITIVE_PATHS.some((p) => clean === p)) {
      issues.push({ level: "warn", code: "onyx_touch", path: clean, message: "تعديل ملف حساس ضمن مسار تكامل Onyx — يتطلب مراجعة يدوية دقيقة." });
    }
    if (f.content.length > 200_000) {
      issues.push({ level: "warn", code: "oversize_file", path: clean, message: `حجم الملف كبير (${f.content.length} حرف).` });
    }
    for (const rx of SECRET_PATTERNS) {
      if (rx.test(f.content)) {
        issues.push({ level: "error", code: "secret_leak", path: clean, message: "احتمال تسريب سر/مفتاح خدمة داخل محتوى الملف." });
        break;
      }
    }
  }

  // 3) SQL / RLS text (in description or diff — direct-mode file changes should not carry migrations).
  const sqlText = [patch.description ?? "", patch.diff ?? ""].join("\n\n");
  for (const rx of DESTRUCTIVE_SQL) {
    if (rx.test(sqlText)) {
      issues.push({ level: "error", code: "destructive_sql", message: `نمط SQL مدمر مُكتشف: ${rx.source}` });
    }
  }
  const rlsTouched = RLS_TOUCH.some((rx) => rx.test(sqlText));
  if (rlsTouched) {
    issues.push({ level: "warn", code: "rls_change", message: "الاقتراح يتضمن تغييرًا في RLS/Policy — يتطلب مراجعة أمنية." });
  }

  // 4) Risk-level sanity.
  if (["high", "critical"].includes(patch.risk_level) && patch.execution_mode === "direct") {
    issues.push({ level: "warn", code: "high_risk_direct", message: "تنفيذ مباشر بمستوى خطر مرتفع — يُفضّل تحويله إلى مراجعة يدوية." });
  }

  const errorCount = issues.filter((i) => i.level === "error").length;
  const warnCount = issues.filter((i) => i.level === "warn").length;
  const status: "passed" | "warn" | "failed" = errorCount > 0 ? "failed" : warnCount > 0 ? "warn" : "passed";

  return {
    status,
    generated_at: new Date().toISOString(),
    summary: {
      files_analyzed: files.length,
      affected_paths: affected,
      errors: errorCount,
      warnings: warnCount,
      rls_touched: rlsTouched,
      onyx_touched: files.some((f) => ONYX_SENSITIVE_PATHS.some((p) => f.path.replace(/^\/+/, "") === p)),
    },
    checks: [
      { name: "build_lint", status: "skipped", note: "لا يمكن تشغيل Build/Lint داخل الرَنتايم — سيُشغَّل تلقائيًا في GitHub CI على فرع التطوير قبل الدمج." },
      { name: "protected_paths", status: issues.some((i) => i.code === "protected_path") ? "failed" : "passed" },
      { name: "secret_leak", status: issues.some((i) => i.code === "secret_leak") ? "failed" : "passed" },
      { name: "destructive_sql", status: issues.some((i) => i.code === "destructive_sql") ? "failed" : "passed" },
      { name: "rls_review", status: rlsTouched ? "warn" : "passed" },
      { name: "onyx_isolation", status: issues.some((i) => i.code === "onyx_touch") ? "warn" : "passed" },
      { name: "empty_direct_patch", status: issues.some((i) => i.code === "empty_direct_patch") ? "failed" : "passed" },
    ],
    issues,
  };
}

export const runDevAiPreflight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ patchId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context, "devai.approve", "preflight");
    const { data: patch } = await context.supabase.from("dev_ai_patches").select("*").eq("id", data.patchId).single();
    if (!patch) throw new Error("patch_not_found");
    const report = analyzePatch(patch);
    const { data: updated } = await context.supabase.from("dev_ai_patches").update({
      safety_report: report,
      preflight_status: report.status,
      preflight_at: new Date().toISOString(),
    }).eq("id", data.patchId).select().single();
    await audit(context, "preflight", "patch", data.patchId, { status: report.status, errors: report.summary.errors, warnings: report.summary.warnings });
    return { patch: updated, report };
  });

// ================== GITHUB PR ==================
// Commits the patch's files_changes (when execution_mode='direct') to a fresh
// dev branch off the configured base, then opens a draft PR. Merging to the
// main branch remains a manual admin action inside GitHub. When no
// files_changes are present, falls back to a marker-only PR for review.

export const createDevAiPullRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    patchId: z.string().uuid(),
    override_reason: z.string().max(500).optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context, "devai.approve", "createPullRequest");
    const gatewayKey = aiApiKey();
    const ghKey = process.env.GITHUB_API_KEY;
    if (!gatewayKey || !ghKey) throw new Error("github_not_connected");

    const { data: patch } = await context.supabase
      .from("dev_ai_patches").select("*").eq("id", data.patchId).single();
    if (!patch) throw new Error("patch_not_found");
    if (patch.status !== "approved") throw new Error("patch_not_approved");

    // Enforce preflight
    let report: any = patch.safety_report;
    if (!report || patch.preflight_status === "pending") {
      report = analyzePatch(patch);
      await context.supabase.from("dev_ai_patches").update({
        safety_report: report,
        preflight_status: report.status,
        preflight_at: new Date().toISOString(),
      }).eq("id", patch.id);
    }
    if (report.status === "failed") {
      await audit(context, "preflight_block", "patch", patch.id, { errors: report.summary.errors });
      throw new Error("preflight_failed:" + JSON.stringify(report.issues.filter((i: any) => i.level === "error").slice(0, 5)));
    }
    if (report.status === "warn" && !data.override_reason) {
      throw new Error("preflight_warn_requires_override");
    }

    const { data: s } = await context.supabase
      .from("dev_ai_settings").select("*").eq("id", 1).single();
    const owner = s?.github_owner;
    const repo = s?.github_repo;
    const base = s?.github_default_branch || "main";
    if (!owner || !repo) throw new Error("github_settings_missing");

    const gw = connectorGatewayGithubUrl();
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${gatewayKey}`,
      "X-Connection-Api-Key": ghKey,
      "Content-Type": "application/json",
    };

    // 1) get base sha
    const rRef = await fetch(`${gw}/repos/${owner}/${repo}/git/refs/heads/${base}`, { headers });
    if (!rRef.ok) throw new Error(`github_ref_failed:${rRef.status}:${(await rRef.text()).slice(0,200)}`);
    const jRef: any = await rRef.json();
    const baseSha = jRef.object?.sha;
    if (!baseSha) throw new Error("github_ref_no_sha");

    // 2) create branch
    const branchName = `dev-ai/patch-${(patch.id as string).slice(0,8)}-${Date.now()}`;
    const rBranch = await fetch(`${gw}/repos/${owner}/${repo}/git/refs`, {
      method: "POST", headers,
      body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha: baseSha }),
    });
    if (!rBranch.ok) throw new Error(`github_branch_failed:${rBranch.status}:${(await rBranch.text()).slice(0,200)}`);

    const filesChanges: Array<{ path: string; content: string }> = Array.isArray(patch.files_changes)
      ? (patch.files_changes as any[]).filter((f: any) => f && typeof f.path === "string" && typeof f.content === "string")
      : [];
    const directMode = patch.execution_mode === "direct" && filesChanges.length > 0;
    const commitLog: Array<{ path: string; status: number; sha?: string }> = [];
    let lastCommitSha: string | null = null;

    if (directMode) {
      // Commit each file in sequence. Use contents API which handles create + update via sha.
      for (const f of filesChanges) {
        const cleanPath = f.path.replace(/^\/+/, "");
        // Try to get existing sha (needed for update)
        let existingSha: string | undefined;
        const rGet = await fetch(`${gw}/repos/${owner}/${repo}/contents/${encodeURI(cleanPath)}?ref=${branchName}`, { headers });
        if (rGet.ok) {
          const j: any = await rGet.json();
          existingSha = j?.sha;
        }
        const putBody: any = {
          message: `dev-ai: ${patch.title} — ${cleanPath}`,
          content: Buffer.from(f.content, "utf-8").toString("base64"),
          branch: branchName,
        };
        if (existingSha) putBody.sha = existingSha;
        const rPut = await fetch(`${gw}/repos/${owner}/${repo}/contents/${encodeURI(cleanPath)}`, {
          method: "PUT", headers, body: JSON.stringify(putBody),
        });
        if (!rPut.ok) {
          const t = await rPut.text();
          throw new Error(`github_file_failed:${cleanPath}:${rPut.status}:${t.slice(0,200)}`);
        }
        const jPut: any = await rPut.json();
        lastCommitSha = jPut?.commit?.sha ?? lastCommitSha;
        commitLog.push({ path: cleanPath, status: rPut.status, sha: jPut?.commit?.sha });
      }
    } else {
      // Fallback: marker file only
      const markerPath = `.dev-ai/patches/${patch.id}.md`;
      const markerBody = [
        `# ${patch.title}`,
        ``,
        `- Category: ${patch.category ?? "-"}`,
        `- Risk: ${patch.risk_level}`,
        `- Execution mode: ${patch.execution_mode ?? "patch"}`,
        `- Files touched (proposed):`,
        ...((patch.files_touched as string[]) ?? []).map((f: string) => `  - ${f}`),
        ``,
        `## Description`,
        patch.description ?? "-",
        ``,
        `## Proposed diff`,
        "```diff",
        patch.diff ?? "(none)",
        "```",
      ].join("\n");
      const rFile = await fetch(`${gw}/repos/${owner}/${repo}/contents/${markerPath}`, {
        method: "PUT", headers,
        body: JSON.stringify({
          message: `dev-ai: propose patch — ${patch.title}`,
          content: Buffer.from(markerBody, "utf-8").toString("base64"),
          branch: branchName,
        }),
      });
      if (!rFile.ok) throw new Error(`github_file_failed:${rFile.status}:${(await rFile.text()).slice(0,200)}`);
      const jFile: any = await rFile.json();
      lastCommitSha = jFile?.commit?.sha ?? null;
      commitLog.push({ path: markerPath, status: rFile.status, sha: jFile?.commit?.sha });
    }

    // 4) open PR
    const rPr = await fetch(`${gw}/repos/${owner}/${repo}/pulls`, {
      method: "POST", headers,
      body: JSON.stringify({
        title: `[dev-ai${directMode ? "/direct" : "/patch"}] ${patch.title}`,
        head: branchName,
        base,
        body: [
          `Proposed by Developer AI Platform.`,
          `Risk: **${patch.risk_level}** · Category: ${patch.category ?? "-"} · Mode: **${directMode ? "direct commit" : "marker only"}**`,
          `Preflight: **${report.status}** · errors=${report.summary.errors} · warnings=${report.summary.warnings} · RLS touched=${report.summary.rls_touched}`,
          data.override_reason ? `Override reason: ${data.override_reason}` : "",
          ``,
          patch.description ?? "",
          ``,
          directMode
            ? `Files changed (${filesChanges.length}):\n${filesChanges.map((f) => `- \`${f.path}\``).join("\n")}`
            : `Files touched (proposed): ${((patch.files_touched as string[]) ?? []).join(", ") || "-"}`,
          ``,
          `<details><summary>Preflight report</summary>\n\n\`\`\`json\n${JSON.stringify(report, null, 2)}\n\`\`\`\n\n</details>`,
          ``,
          `> Draft PR opened against \`${base}\`. Merging is a manual admin action after CI (build/lint/tests) passes. Direct pushes to \`${base}\` are not performed by this platform.`,
        ].filter(Boolean).join("\n"),
        draft: true,
      }),
    });
    if (!rPr.ok) throw new Error(`github_pr_failed:${rPr.status}:${(await rPr.text()).slice(0,200)}`);
    const jPr: any = await rPr.json();

    const { data: updated } = await context.supabase.from("dev_ai_patches")
      .update({
        status: "pr_created",
        github_pr_url: jPr.html_url,
        github_pr_number: jPr.number,
        github_branch: branchName,
        commit_sha: lastCommitSha,
        test_results: { commits: commitLog, mode: directMode ? "direct" : "marker", preflight: report.status, override_reason: data.override_reason ?? null },
      }).eq("id", patch.id).select().single();

    await audit(context, "create_pr", "patch", patch.id, { pr: jPr.number, url: jPr.html_url, mode: directMode ? "direct" : "marker", files: commitLog.length, preflight: report.status, override_reason: data.override_reason ?? null });
    return { patch: updated, pr: { url: jPr.html_url, number: jPr.number, branch: branchName, mode: directMode ? "direct" : "marker", files: commitLog, preflight: report } };
  });

// ================== SETTINGS ==================

export const getDevAiSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase.from("dev_ai_settings").select("*").eq("id", 1).single();
    const github_connected = !!process.env.GITHUB_API_KEY;
    return { settings: data, github_connected };
  });

export const saveDevAiSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    github_owner: z.string().max(120).optional().nullable(),
    github_repo: z.string().max(120).optional().nullable(),
    github_default_branch: z.string().max(80).optional().nullable(),
    auto_run_tests: z.boolean().optional(),
    require_approval: z.boolean().optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context, "devai.settings.manage", "saveSettings");
    const { data: row, error } = await context.supabase.from("dev_ai_settings").update({
      github_owner: data.github_owner ?? null,
      github_repo: data.github_repo ?? null,
      github_default_branch: data.github_default_branch ?? "main",
      auto_run_tests: data.auto_run_tests ?? true,
      require_approval: data.require_approval ?? true,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    }).eq("id", 1).select().single();
    if (error) throw new Error(error.message);
    await audit(context, "save_settings", "settings", "1", data);
    return { settings: row };
  });

// ================== AUDIT ==================

export const listDevAiAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase.from("dev_ai_audit").select("*")
      .order("created_at", { ascending: false }).limit(200);
    return { events: data ?? [] };
  });
