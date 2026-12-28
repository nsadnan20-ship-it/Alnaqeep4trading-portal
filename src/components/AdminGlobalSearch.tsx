import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { MODULE_BY_ID } from "@/lib/registry/modules";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  Search, LayoutDashboard, Package, ClipboardList, Users, UserCog,
  BarChart3, Bell, Shield, HeartPulse, AlertTriangle, Settings,
  Brain, Wrench, Plug, FileSpreadsheet, Image as ImageIcon, Link2,
  Boxes, TrendingUp, ShoppingCart, Truck, ListChecks, MessageSquare,
  Gauge, Upload, Warehouse, Receipt,
} from "lucide-react";

/* Normalize Arabic: strip diacritics + unify hamza/alef/yaa/taa marbouta */
function norm(s: string | null | undefined) {
  if (!s) return "";
  return s
    .toString()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u064B-\u0652\u0670]/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

type PageItem = {
  to: string;
  label: string;
  icon: any;
  keywords?: string;
  /** اسم القسم الرئيسي الذي تتبعه الصفحة الفرعية */
  group?: string;
};

/* الصفحات تُشتق حصريًا من السجل المركزي — لا توجد صفحة خارج السجل. */


export function AdminGlobalSearch({ variant = "header" }: { variant?: "header" | "bar" } = {}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const { isAdmin, isStaff, canManageCustomers } = useAuth();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nq = norm(q);
  const debounced = useDebounce(q.trim(), 250);

  const { accessiblePages } = usePermissions();

  const pages = useMemo<PageItem[]>(() => {
    return accessiblePages
      .filter((p) => !p.route.includes(":"))
      .map((p) => ({
        to: p.route,
        label: p.name,
        icon: p.icon,
        keywords: p.keywords,
        group: MODULE_BY_ID[p.module]?.name,
        description: p.description,
      }))
      .filter((p: any) => {
        if (!nq) return true;
        const h = norm(
          [p.label, p.group, p.keywords, p.description, p.to].filter(Boolean).join(" "),
        );
        return h.includes(nq);
      })
      .slice(0, 14);
  }, [nq, accessiblePages]);


  const enabled = open && debounced.length >= 2;

  const { data: results } = useQuery({
    queryKey: ["admin-global-search", debounced, isAdmin, isStaff],
    enabled,
    queryFn: async () => {
      const term = debounced;
      const like = `%${term}%`;
      const out: Record<string, any[]> = {
        products: [], orders: [], customers: [], users: [],
        stock: [], movements: [], sales: [], purchases: [],
        suppliers: [], alerts: [], tasks: [], notifications: [],
      };
      const tasks: Promise<any>[] = [];
      const run = <T,>(p: PromiseLike<T>, fn: (r: T) => void) =>
        tasks.push(Promise.resolve(p).then(fn));

      run(
        supabase.from("products").select("id,name,sku,barcode").or(`name.ilike.${like},sku.ilike.${like},barcode.ilike.${like}`).limit(6),
        (r: any) => { out.products = r.data ?? []; }
      );
      const asNum = Number(term.replace(/\D/g, ""));
      const orderOr = `order_code.ilike.${like}${Number.isFinite(asNum) && asNum > 0 ? `,order_number.eq.${asNum}` : ""}`;
      run(
        supabase.from("orders").select("id,order_code,order_number,status,total").or(orderOr).limit(6),
        (r: any) => { out.orders = r.data ?? []; }
      );
      if (isStaff) {
        run(
          supabase.from("profiles").select("id,full_name,shop_name,phone").or(`full_name.ilike.${like},shop_name.ilike.${like},phone.ilike.${like}`).limit(6),
          (r: any) => { out.customers = r.data ?? []; }
        );
      }
      if (isAdmin) {
        run(supabase.from("ai_products_snapshot").select("sku,name").or(`sku.ilike.${like},name.ilike.${like}`).limit(5), (r: any) => { out.products.push(...(r.data ?? []).map((x: any) => ({ ...x, _ai: true }))); });
        run(supabase.from("ai_stock_snapshot").select("sku,warehouse,quantity").ilike("sku", like).limit(5), (r: any) => { out.stock = r.data ?? []; });
        run(supabase.from("ai_stock_movements_snapshot").select("sku,movement_date,movement_type,reference").or(`sku.ilike.${like},reference.ilike.${like}`).limit(5), (r: any) => { out.movements = r.data ?? []; });
        run(supabase.from("ai_sales_snapshot").select("sku,sale_date,quantity,customer_code").or(`sku.ilike.${like},customer_code.ilike.${like}`).limit(5), (r: any) => { out.sales = r.data ?? []; });
        run(supabase.from("ai_purchases_snapshot").select("sku,purchase_date,quantity,supplier_code").or(`sku.ilike.${like},supplier_code.ilike.${like}`).limit(5), (r: any) => { out.purchases = r.data ?? []; });
        run(supabase.from("ai_supplier_obligations_snapshot").select("supplier_code,supplier_name,invoice_ref,amount,due_date").or(`supplier_code.ilike.${like},supplier_name.ilike.${like},invoice_ref.ilike.${like}`).limit(5), (r: any) => { out.suppliers = r.data ?? []; });
        run(supabase.from("ai_alerts").select("id,title,severity").ilike("title", like).limit(5), (r: any) => { out.alerts = r.data ?? []; });
        run(supabase.from("ai_tasks").select("id,title,status,priority").ilike("title", like).limit(5), (r: any) => { out.tasks = r.data ?? []; });
        run(supabase.from("notifications").select("id,title,order_id").ilike("title", like).limit(5), (r: any) => { out.notifications = r.data ?? []; });
      }
      await Promise.allSettled(tasks);
      return out;
    },
  });

  const go = (to: string) => { setOpen(false); setQ(""); nav({ to: to as any }); };

  return (
    <>
      {variant === "bar" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="surface-brand flex min-w-0 flex-1 sm:w-72 sm:flex-none items-center gap-2 rounded-full px-3 h-9 text-xs font-semibold text-brand-900 hover:shadow-card transition"
          title="بحث شامل داخل الأقسام والبيانات (Ctrl+K)"
        >
          <Search className="w-4 h-4 shrink-0 text-primary" />
          <span className="truncate text-muted-foreground">ابحث في الأقسام والبيانات…</span>
          <kbd className="ms-auto hidden sm:inline text-[10px] rounded px-1 bg-brand-100 text-brand-700">Ctrl K</kbd>
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="hidden md:flex items-center gap-2 text-xs bg-white/15 hover:bg-white/25 text-white px-3 h-8 rounded-full"
            title="بحث عالمي (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
            <span>بحث…</span>
            <kbd className="text-[10px] bg-white/20 rounded px-1">Ctrl K</kbd>
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/15 text-white"
            title="بحث"
          >
            <Search className="w-4 h-4" />
          </button>
        </>
      )}

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          value={q}
          onValueChange={setQ}
          placeholder="ابحث عن صفحة، صنف، طلب، عميل، مورد، مهمة… (Ctrl+K)"
        />
        <CommandList className="max-h-[70vh]">
          <CommandEmpty>
            {debounced.length < 2 ? "اكتب حرفين على الأقل…" : "لا توجد نتائج"}
          </CommandEmpty>

          {pages.length > 0 && (
            <CommandGroup heading="الأقسام والصفحات">
              {pages.map((p) => (
                <CommandItem key={p.to} value={`page:${p.to}:${p.label}`} onSelect={() => go(p.to)}>
                  <p.icon className="w-4 h-4 opacity-70" />
                  <span className="font-semibold">{p.label}</span>
                  {p.group && (
                    <span className="text-[10px] rounded-full px-2 py-0.5 header-gradient">{p.group}</span>
                  )}
                  <span className="ms-auto text-[10px] text-muted-foreground font-mono">{p.to}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {enabled && results && (
            <>
              {results.products.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="المنتجات">
                    {results.products.map((p: any, i: number) => (
                      <CommandItem key={`p-${p.id ?? p.sku}-${i}`} value={`prod:${p.sku}:${p.name}:${i}`} onSelect={() => go(p.id ? `/admin/catalog?focus=${p.id}` : "/admin/catalog")}>
                        <Package className="w-4 h-4 opacity-70" />
                        <span>{p.name || p.sku}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground font-mono">{p.sku || p.barcode || ""}{p._ai ? " · AI" : ""}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.orders.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="الطلبات">
                    {results.orders.map((o: any) => (
                      <CommandItem key={`o-${o.id}`} value={`order:${o.order_code}:${o.id}`} onSelect={() => go(`/admin/order/${o.id}`)}>
                        <ClipboardList className="w-4 h-4 opacity-70" />
                        <span>{o.order_code || `#${o.order_number}`}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{o.status}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.customers.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="العملاء">
                    {results.customers.map((c: any) => (
                      <CommandItem key={`c-${c.id}`} value={`cust:${c.id}:${c.full_name}`} onSelect={() => go(`/admin/customers`)}>
                        <Users className="w-4 h-4 opacity-70" />
                        <span>{c.full_name}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{c.shop_name || c.phone}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.stock.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="المخزون">
                    {results.stock.map((s: any, i: number) => (
                      <CommandItem key={`st-${i}`} value={`st:${s.sku}:${i}`} onSelect={() => go("/admin/ai/executive")}>
                        <Boxes className="w-4 h-4 opacity-70" />
                        <span>{s.sku}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{s.warehouse || ""} · {s.quantity}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.movements.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="حركة المخزون">
                    {results.movements.map((m: any, i: number) => (
                      <CommandItem key={`mv-${i}`} value={`mv:${m.sku}:${i}`} onSelect={() => go("/admin/ai/reports")}>
                        <Warehouse className="w-4 h-4 opacity-70" />
                        <span>{m.sku} · {m.movement_type}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{m.reference || m.movement_date}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.sales.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="المبيعات">
                    {results.sales.map((s: any, i: number) => (
                      <CommandItem key={`sl-${i}`} value={`sl:${s.sku}:${i}`} onSelect={() => go("/admin/ai/reports")}>
                        <TrendingUp className="w-4 h-4 opacity-70" />
                        <span>{s.sku}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{s.sale_date} · {s.quantity}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.purchases.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="المشتريات">
                    {results.purchases.map((p: any, i: number) => (
                      <CommandItem key={`pu-${i}`} value={`pu:${p.sku}:${i}`} onSelect={() => go("/admin/ai/reports")}>
                        <ShoppingCart className="w-4 h-4 opacity-70" />
                        <span>{p.sku}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{p.supplier_code || ""} · {p.quantity}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.suppliers.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="الموردون">
                    {results.suppliers.map((s: any, i: number) => (
                      <CommandItem key={`sp-${i}`} value={`sp:${s.supplier_code}:${i}`} onSelect={() => go("/admin/ai/executive")}>
                        <Truck className="w-4 h-4 opacity-70" />
                        <span>{s.supplier_name || s.supplier_code}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{s.invoice_ref || ""} · {s.amount}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.alerts.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="التنبيهات">
                    {results.alerts.map((a: any) => (
                      <CommandItem key={`al-${a.id}`} value={`al:${a.id}:${a.title}`} onSelect={() => go("/admin/ai/alerts")}>
                        <Bell className="w-4 h-4 opacity-70" />
                        <span>{a.title}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{a.severity}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.tasks.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="المهام">
                    {results.tasks.map((t: any) => (
                      <CommandItem key={`tk-${t.id}`} value={`tk:${t.id}:${t.title}`} onSelect={() => go("/admin/ai/tasks")}>
                        <ListChecks className="w-4 h-4 opacity-70" />
                        <span>{t.title}</span>
                        <span className="ms-auto text-[10px] text-muted-foreground">{t.status} · {t.priority}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {results.notifications.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="الإشعارات">
                    {results.notifications.map((n: any) => (
                      <CommandItem key={`nt-${n.id}`} value={`nt:${n.id}:${n.title}`} onSelect={() => go(n.order_id ? `/admin/order/${n.order_id}` : "/admin/notifications")}>
                        <Receipt className="w-4 h-4 opacity-70" />
                        <span>{n.title}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}

function useDebounce<T>(value: T, delay: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}
