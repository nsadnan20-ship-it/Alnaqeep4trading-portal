/**
 * مستودع العملاء (profiles) والأجهزة — Data Access Layer (المرحلة الرابعة).
 */
import { db, unwrap, unwrapList, unwrapMaybe, paginate, type PageRequest, type PageResult } from "./core";

export const customersRepo = {
  async list(select = "*"): Promise<any[]> {
    return unwrapList(
      (await db().from("profiles").select(select).order("created_at", { ascending: false })) as any,
      "customers.list",
    );
  },

  async listPaged(req: PageRequest & { search?: string } = {}): Promise<PageResult<any>> {
    return paginate<any>("customers.listPaged", req, (from, to) => {
      let q = db().from("profiles").select("*", { count: "exact" });
      if (req.search?.trim()) {
        const s = req.search.trim();
        q = q.or(`full_name.ilike.%${s}%,shop_name.ilike.%${s}%,phone.ilike.%${s}%`);
      }
      return q.order("created_at", { ascending: false }).range(from, to) as any;
    });
  },

  async getById(id: string): Promise<any | null> {
    return unwrapMaybe((await db().from("profiles").select("*").eq("id", id).maybeSingle()) as any, "customers.getById");
  },

  /** جلب عدة ملفات تعريف دفعة واحدة (لتفادي استعلامات N+1). */
  async byIds(ids: string[], select = "id,full_name,shop_name,phone"): Promise<any[]> {
    if (!ids.length) return [];
    return unwrapList((await db().from("profiles").select(select).in("id", ids)) as any, "customers.byIds");
  },


  async update(id: string, patch: Record<string, unknown>): Promise<void> {
    unwrap((await db().from("profiles").update(patch as any).eq("id", id)) as any, "customers.update");
  },

  async updateMany(ids: string[], patch: Record<string, unknown>): Promise<void> {
    if (!ids.length) return;
    unwrap((await db().from("profiles").update(patch as any).in("id", ids)) as any, "customers.updateMany");
  },

  /**
   * حذف جماعي — مُبقى للتوافق مع سلوك الشاشة الحالي فقط.
   * قاعدة البيانات تمنع الحذف الفعلي عبر مُشغّل `block_profile_delete`،
   * والمسار الموصى به هو `archive()`.
   */
  async removeMany(ids: string[]): Promise<void> {
    if (!ids.length) return;
    unwrap((await db().from("profiles").delete().in("id", ids)) as any, "customers.removeMany");
  },

  /** الأرشفة عبر RPC الذرية الموجودة — لا حذف فعلي للسجلات. */
  async archive(userId: string, reason?: string): Promise<void> {
    unwrap((await db().rpc("archive_user", { _user_id: userId, _reason: reason ?? undefined })) as any, "customers.archive");
  },

  async restore(userId: string): Promise<void> {
    unwrap((await db().rpc("restore_user", { _user_id: userId })) as any, "customers.restore");
  },

  async rolesFor(userIds: string[]): Promise<any[]> {
    if (!userIds.length) return [];
    return unwrapList(
      (await db().from("user_roles").select("user_id,role").in("user_id", userIds)) as any,
      "customers.rolesFor",
    );
  },
};

export const devicesRepo = {
  async pendingRequests(limit = 200): Promise<any[]> {
    return unwrapList(
      (await db()
        .from("device_change_requests" as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit)) as any,
      "devices.requests",
    );
  },
  async bound(limit = 500): Promise<any[]> {
    return unwrapList(
      (await db().from("user_devices" as any).select("*").order("last_seen_at", { ascending: false }).limit(limit)) as any,
      "devices.bound",
    );
  },
  /** الأجهزة المرتبطة مع بيانات صاحب الحساب (استعلامان بدل N+1). */
  async listBoundWithProfiles(limit = 300): Promise<any[]> {
    const rows = await this.bound(limit);
    const ids = [...new Set(rows.map((r: any) => r.user_id))];
    if (!ids.length) return rows;
    const profs = await customersRepo.byIds(ids);
    const map = new Map(profs.map((p: any) => [p.id, p]));
    return rows.map((r: any) => ({ ...r, profile: map.get(r.user_id) }));
  },

  async decide(requestId: string, approve: boolean, reason?: string): Promise<void> {
    unwrap(
      (await db().rpc("decide_device_request" as any, {
        _request_id: requestId,
        _approve: approve,
        _reason: reason ?? null,
      })) as any,
      "devices.decide",
    );
  },
  async unbind(userId: string): Promise<void> {
    unwrap((await db().rpc("unbind_user_device" as any, { _user_id: userId })) as any, "devices.unbind");
  },
};
