import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Package, DollarSign, Tags, Megaphone, type LucideIcon } from "lucide-react";
import { ProductsTab } from "@/components/catalog/ProductsTab";
import { PricingTab } from "@/components/catalog/PricingTab";
import { CategoriesTab } from "@/components/catalog/CategoriesTab";
import { OffersTab } from "@/components/catalog/OffersTab";

export const Route = createFileRoute("/admin/catalog")({
  head: () => ({ meta: [{ title: "إدارة الأصناف | بوابة العامري" }] }),
  component: CatalogPage,
});

type TabKey = "products" | "pricing" | "categories" | "offers";

function CatalogPage() {
  const [tab, setTab] = useState<TabKey>("products");
  const tabs: { key: TabKey; label: string; icon: LucideIcon }[] = [
    { key: "products", label: "المنتجات", icon: Package },
    { key: "pricing", label: "التسعيرة والمخزون", icon: DollarSign },
    { key: "categories", label: "التصنيفات", icon: Tags },
    { key: "offers", label: "شريط عرض اليوم", icon: Megaphone },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">إدارة الأصناف</h2>
        <p className="text-xs text-muted-foreground">إدارة كاملة للمنتجات، التصنيفات، التسعيرة الثلاثية، المخزون، وعروض اليوم.</p>
      </div>
      <div className="flex gap-1 border-b overflow-x-auto">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`shrink-0 flex items-center gap-1.5 px-4 h-10 font-semibold text-sm border-b-2 transition ${active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>
      {tab === "products" && <ProductsTab />}
      {tab === "pricing" && <PricingTab />}
      {tab === "categories" && <CategoriesTab />}
      {tab === "offers" && <OffersTab />}
    </div>
  );
}
