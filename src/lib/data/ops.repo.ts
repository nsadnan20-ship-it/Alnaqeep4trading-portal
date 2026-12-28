/**
 * مستودع التشغيل والمراقبة: سجل التدقيق، سجل الأخطاء، سجلات الاستيراد، الإعدادات.
 * Data Access Layer — المرحلة الرابعة.
 */
import { db, unwrap, unwrapList, unwrapMaybe, paginate, type PageRequest, type PageResult } from "./core";

export const auditRepo = {
  async listPaged(req: PageRequest & { entity?: string; actorId?: string } = {}): Promise<PageResult<any>> {
    return paginate<any>("audit.listPaged", req, (from, to) => {
      let q = db().from("audit_logs").select("*", { count: "exact" });
      if (req.entity) q = q.eq("entity", req.entity);
      if (req.actorId) q = q.eq("actor_id", req.actorId);
      return q.order("created_at", { ascending: false }).range(from, to) as any;
    });
  },
  /** الكتابة تتم حصريًا عبر RPC الخادمية (لا إدراج مباشر من العميل). */
  async log(action: string, entity: string, entityId?: string, meta?: Record<string, unknown>): Promise<void> {
    unwrap(
      (await db().rpc("log_audit_event" as any, {
        _action: action,
        _entity: entity,
        _entity_id: entityId ?? undefined,
        _meta: (meta ?? undefined) as any,
      })) as any,
      "audit.log",
    );
  },
};

export const errorsRepo = {
  async listPaged(req: PageRequest & { level?: string; resolved?: boolean } = {}): Promise<PageResult<any>> {
    return paginate<any>("errors.listPaged", req, (from, to) => {
      let q = db().from("error_logs").select("*", { count: "exact" });
      if (req.level) q = q.eq("level", req.level);
      if (typeof req.resolved === "boolean") q = q.eq("resolved", req.resolved);
      return q.order("created_at", { ascending: false }).range(from, to) as any;
    });
  },
  async setResolved(id: string, resolved: boolean): Promise<void> {
    unwrap((await db().from("error_logs").update({ resolved }).eq("id", id)) as any, "errors.setResolved");
  },
};

export const importRepo = {
  async jobsPaged(req: PageRequest & { table?: string } = {}): Promise<PageResult<any>> {
    return paginate<any>("import.jobsPaged", req, (from, to) => {
      let q = db().from("import_jobs").select("*", { count: "exact" });
      if (req.table) q = q.eq("table_name", req.table);
      return q.order("created_at", { ascending: false }).range(from, to) as any;
    });
  },
  async jobRows(jobId: string, limit = 200): Promise<any[]> {
    return unwrapList(
      (await db().from("import_job_rows").select("*").eq("job_id", jobId).order("row_index").limit(limit)) as any,
      "import.jobRows",
    );
  },
};

export const settingsRepo = {
  async get(): Promise<any | null> {
    return unwrapMaybe(
      (await db().from("admin_settings").select("*").eq("id", 1).maybeSingle()) as any,
      "settings.get",
    );
  },
  async update(patch: Record<string, unknown>): Promise<void> {
    unwrap((await db().from("admin_settings").update(patch as any).eq("id", 1)) as any, "settings.update");
  },
};

/**
 * الإعدادات الداخلية (تهيئة النظام + النسخ الاحتياطي) — جدول محمي للمديرين فقط.
 * لا تُقرأ من `admin_settings` العام حتى لا تتسرب التفاصيل التشغيلية لأي مستخدم مسجّل.
 */
export const settingsPrivateRepo = {
  async get(): Promise<any | null> {
    return unwrapMaybe(
      (await db().from("admin_settings_private").select("*").eq("id", 1).maybeSingle()) as any,
      "settingsPrivate.get",
    );
  },
  async update(patch: Record<string, unknown>): Promise<void> {
    unwrap(
      (await db().from("admin_settings_private").update(patch as any).eq("id", 1)) as any,
      "settingsPrivate.update",
    );
  },
};
