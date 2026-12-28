import { describe, expect, it } from "vitest";
import { buildOrderHeaderRows, buildOrderWorkbook, orderStatement } from "@/lib/order-excel";

/** المرحلة 3 — الفاتورة المصدَّرة تعتمد لقطة الأسعار ورأس العميل. */
const meta = {
  orderCode: "ORD-000001",
  fullName: "عبدالملك العامري",
  customerCode: "0012",
  statement: "بيان شامل للفاتورة",
  shopName: "بقالة النور",
  phone: "701186280",
  createdAt: "2026-08-13T00:00:00Z",
  total: 130,
};
const items = [
  { sku: "000125", name: "سكر", unit: "كرتون", quantity: 3, price: 10, lineTotal: 30 },
  { sku: "8000", name: "أرز", unit: "كيس", quantity: 2, price: 50, lineTotal: 100 },
];

describe("الفاتورة المصدَّرة", () => {
  it("رقم العميل واسمه والبيان الشامل في رأس الفاتورة", () => {
    const rows = buildOrderHeaderRows(meta);
    expect(rows).toContainEqual(["رقم العميل", "0012"]);
    expect(rows).toContainEqual(["اسم العميل", "عبدالملك العامري"]);
    expect(rows).toContainEqual(["البيان", "بيان شامل للفاتورة"]);
    expect(orderStatement({ ...meta, statement: null })).toBe("طلب ORD-000001 — عبدالملك العامري");
  });

  it("لا يتكرر اسم العميل داخل بيان كل صنف", async () => {
    const wb = await buildOrderWorkbook(items, meta, { withPrices: true });
    const ws = wb.Sheets["أصناف الطلب"]!;
    const rows = (await import("xlsx")).utils.sheet_to_json<any[]>(ws, { header: 1 });
    const statementCol = (rows[0] as any[]).indexOf("البيان");
    for (const r of rows.slice(1)) {
      expect(r[statementCol] ?? "").toBe("");
      expect(JSON.stringify(r)).not.toContain(meta.fullName);
    }
  });

  it("إجمالي الصنف يؤخذ من اللقطة لا من إعادة حساب محلية", async () => {
    const tampered = [{ ...items[0]!, price: 999, lineTotal: 30 }];
    const wb = await buildOrderWorkbook(tampered as any, meta, { withPrices: true });
    const rows = (await import("xlsx")).utils.sheet_to_json<any[]>(wb.Sheets["أصناف الطلب"]!, { header: 1 });
    expect(rows[1]![rows[0]!.length - 1]).toBe(30);
  });

  it("تصدير العميل يبقى بدون أسعار", async () => {
    const wb = await buildOrderWorkbook(items, meta);
    const rows = (await import("xlsx")).utils.sheet_to_json<any[]>(wb.Sheets["أصناف الطلب"]!, { header: 1 });
    expect(rows[0]).not.toContain("إجمالي الصنف");
    expect(rows[1]![6] ?? "").toBe("");
  });
});
