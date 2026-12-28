/**
 * مستودع المنتجات والتصنيفات والأسعار — Data Access Layer (المرحلة الرابعة).
 * كل عمليات CRUD الخاصة بالكتالوج تمر من هنا بدل الاستعلام المباشر من الصفحات.
 */
import { db, unwrap, unwrapList, unwrapMaybe, paginate, type PageRequest, type PageResult } from "./core";

export interface ProductRow {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category_id: string | null;
  stock: number;
  is_active: boolean;
  is_featured: boolean;
  is_customer_visible: boolean;
  [key: string]: unknown;
}

const OP = "products";

export const productsRepo = {
  /** قائمة كاملة (تُستخدم في شاشات الإدارة الحالية — سلوك متوافق مع ما قبله). */
  async list(opts: { activeOnly?: boolean; select?: string } = {}): Promise<ProductRow[]> {
    let q = db().from("products").select(opts.select ?? "*");
    if (opts.activeOnly) q = q.eq("is_active", true);
    return unwrapList((await q.order("name")) as any, `${OP}.list`) as ProductRow[];
  },

  /** قائمة مرقّمة للبيانات الكبيرة. */
  async listPaged(
    req: PageRequest & { search?: string; categoryId?: string | null; activeOnly?: boolean } = {},
  ): Promise<PageResult<ProductRow>> {
    return paginate<ProductRow>(`${OP}.listPaged`, req, (from, to) => {
      let q = db().from("products").select("*", { count: "exact" });
      if (req.activeOnly) q = q.eq("is_active", true);
      if (req.categoryId) q = q.eq("category_id", req.categoryId);
      if (req.search?.trim()) {
        const s = req.search.trim();
        q = q.or(`name.ilike.%${s}%,sku.ilike.%${s}%,barcode.eq.${s}`);
      }
      return q.order("name").range(from, to) as any;
    });
  },

  async getById(id: string): Promise<ProductRow | null> {
    return unwrapMaybe(
      (await db().from("products").select("*").eq("id", id).maybeSingle()) as any,
      `${OP}.getById`,
    ) as ProductRow | null;
  },

  async findBySku(sku: string): Promise<{ id: string } | null> {
    return unwrapMaybe(
      (await db().from("products").select("id").eq("sku", sku).maybeSingle()) as any,
      `${OP}.findBySku`,
    ) as { id: string } | null;
  },

  async create(payload: Record<string, unknown>): Promise<ProductRow> {
    return unwrap(
      (await db().from("products").insert(payload as any).select().single()) as any,
      `${OP}.create`,
    ) as ProductRow;
  },

  async update(id: string, patch: Record<string, unknown>): Promise<void> {
    unwrap((await db().from("products").update(patch as any).eq("id", id)) as any, `${OP}.update`);
  },

  async updateMany(ids: string[], patch: Record<string, unknown>): Promise<void> {
    if (!ids.length) return;
    unwrap((await db().from("products").update(patch as any).in("id", ids)) as any, `${OP}.updateMany`);
  },

  async remove(id: string): Promise<void> {
    unwrap((await db().from("products").delete().eq("id", id)) as any, `${OP}.remove`);
  },

  async removeMany(ids: string[]): Promise<void> {
    if (!ids.length) return;
    unwrap((await db().from("products").delete().in("id", ids)) as any, `${OP}.removeMany`);
  },

  async setStock(id: string, stock: number): Promise<void> {
    unwrap((await db().from("products").update({ stock }).eq("id", id)) as any, `${OP}.setStock`);
  },

  /** بحث نصي عربي عبر RPC الذرية الموجودة (لا تغيير في السلوك). */
  async search(q: string): Promise<ProductRow[]> {
    return unwrapList((await db().rpc("search_products", { _q: q })) as any, `${OP}.search`) as ProductRow[];
  },
};

export const categoriesRepo = {
  async list(): Promise<any[]> {
    return unwrapList((await db().from("categories").select("*").order("sort_order")) as any, "categories.list");
  },
  async create(payload: Record<string, unknown>): Promise<any> {
    return unwrap(
      (await db().from("categories").insert(payload as any).select().single()) as any,
      "categories.create",
    );
  },
  async update(id: string, patch: Record<string, unknown>): Promise<void> {
    unwrap((await db().from("categories").update(patch as any).eq("id", id)) as any, "categories.update");
  },
  async remove(id: string): Promise<void> {
    unwrap((await db().from("categories").delete().eq("id", id)) as any, "categories.remove");
  },
  /** فك ارتباط المنتجات قبل حذف تصنيف (سلوك الصفحة الحالي). */
  async detachProducts(categoryId: string): Promise<void> {
    unwrap(
      (await db().from("products").update({ category_id: null }).eq("category_id", categoryId)) as any,
      "categories.detachProducts",
    );
  },
};

export const pricesRepo = {
  async forProduct(productId: string): Promise<any[]> {
    return unwrapList(
      (await db().from("product_prices").select("tier,price").eq("product_id", productId)) as any,
      "prices.forProduct",
    );
  },
  async upsert(rows: Array<{ product_id: string; tier: string; price: number }>): Promise<void> {
    if (!rows.length) return;
    unwrap(
      (await db().from("product_prices").upsert(rows as any, { onConflict: "product_id,tier" })) as any,
      "prices.upsert",
    );
  },
};
