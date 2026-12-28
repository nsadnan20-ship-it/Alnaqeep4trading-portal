/**
 * مولّد توثيق النظام (Self-Documentation)
 * ---------------------------------------
 * يبني تقرير النظام من سجلات الوحدات والصفحات والصلاحيات — الكود هو مصدر الحقيقة.
 */

import { MODULES, MODULE_BY_ID } from "./modules";
import { PAGES, pagesForModule, rolesForPage, type PageDef } from "./pages";
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS, ALL_PERMISSIONS } from "./permissions";
import type { AppRole } from "@/hooks/use-auth";

export interface SystemReport {
  generatedAt: string;
  app: { name: string; version: string };
  modules: Array<{
    id: string; name: string; description: string; baseRoute: string; order: number; enabled: boolean;
    pages: Array<{
      id: string; name: string; route: string; description: string;
      permission: string; roles: AppRole[]; actions: string[]; sidebar: boolean;
      dataSource?: string; tables?: string[]; apis?: string[]; components?: string[];
      states?: { loading?: string; error?: string; empty?: string };
    }>;
  }>;
  permissions: Array<{ key: string; label: string; roles: AppRole[] }>;
  roles: Array<{ key: AppRole; label: string; description: string; permissions: string[] }>;
  tables: string[];
  apis: string[];
}

export const APP_INFO = { name: "بوابة العامري الذكية", version: "2.0" };

export function buildSystemReport(): SystemReport {
  const tables = new Set<string>();
  const apis = new Set<string>();
  for (const p of PAGES) {
    p.meta?.tables?.forEach((t) => tables.add(t));
    p.meta?.apis?.forEach((a) => apis.add(a));
  }
  return {
    generatedAt: new Date().toISOString(),
    app: APP_INFO,
    modules: MODULES.sort((a, b) => a.order - b.order).map((m) => ({
      id: m.id, name: m.name, description: m.description, baseRoute: m.baseRoute, order: m.order, enabled: m.enabled,
      pages: pagesForModule(m.id).map((p: PageDef) => ({
        id: p.id, name: p.name, route: p.route, description: p.description,
        permission: p.permission, roles: rolesForPage(p), actions: p.actions, sidebar: p.sidebar,
        dataSource: p.meta?.dataSource, tables: p.meta?.tables, apis: p.meta?.apis, components: p.meta?.components,
        states: { loading: p.meta?.loadingState, error: p.meta?.errorState, empty: p.meta?.emptyState },
      })),
    })),
    permissions: ALL_PERMISSIONS.map((k) => ({
      key: k, label: PERMISSIONS[k],
      roles: (Object.keys(ROLE_PERMISSIONS) as AppRole[]).filter((r) => ROLE_PERMISSIONS[r].includes(k)),
    })),
    roles: (Object.keys(ROLES) as AppRole[]).map((r) => ({
      key: r, label: ROLES[r].label, description: ROLES[r].description,
      permissions: [...ROLE_PERMISSIONS[r]],
    })),
    tables: [...tables].sort(),
    apis: [...apis].sort(),
  };
}

/** شجرة نصية للوحة التحكم */
export function renderTree(report = buildSystemReport()): string {
  const lines: string[] = ["Admin"];
  report.modules.forEach((m, mi) => {
    const last = mi === report.modules.length - 1;
    lines.push(`${last ? "└──" : "├──"} ${m.name} (${m.baseRoute})`);
    m.pages.forEach((p, pi) => {
      const plast = pi === m.pages.length - 1;
      lines.push(`${last ? "    " : "│   "}${plast ? "└──" : "├──"} ${p.name} — ${p.route} [${p.permission}]`);
    });
  });
  return lines.join("\n");
}

/** توثيق كامل بصيغة Markdown */
export function renderMarkdown(report = buildSystemReport()): string {
  const out: string[] = [];
  out.push(`# توثيق النظام — ${report.app.name} (v${report.app.version})`);
  out.push(`\n> مُولَّد تلقائيًا من الكود بتاريخ ${new Date(report.generatedAt).toLocaleString("ar")}\n`);
  out.push("## شجرة لوحة التحكم\n");
  out.push("```\n" + renderTree(report) + "\n```\n");

  out.push("## الوحدات والصفحات\n");
  for (const m of report.modules) {
    out.push(`### ${m.name}\n`);
    out.push(`${m.description} — المسار الأساسي: \`${m.baseRoute}\`\n`);
    for (const p of m.pages) {
      out.push(`#### ${p.name} — \`${p.route}\``);
      out.push(`- الوصف: ${p.description}`);
      out.push(`- الصلاحية: \`${p.permission}\``);
      out.push(`- الأدوار المسموحة: ${p.roles.join(", ") || "—"}`);
      out.push(`- العمليات: ${p.actions.join(", ")}`);
      if (p.dataSource) out.push(`- مصدر البيانات: ${p.dataSource}`);
      if (p.tables?.length) out.push(`- الجداول: ${p.tables.join(", ")}`);
      if (p.apis?.length) out.push(`- الواجهات: ${p.apis.join(", ")}`);
      if (p.components?.length) out.push(`- المكونات: ${p.components.join(", ")}`);
      out.push("");
    }
  }

  out.push("## الصلاحيات\n");
  out.push("| الصلاحية | الوصف | الأدوار |");
  out.push("| --- | --- | --- |");
  for (const p of report.permissions) out.push(`| \`${p.key}\` | ${p.label} | ${p.roles.join(", ") || "—"} |`);

  out.push("\n## الأدوار\n");
  for (const r of report.roles) out.push(`- **${r.label}** (\`${r.key}\`): ${r.description} — ${r.permissions.length} صلاحية`);

  out.push("\n## الجداول المرتبطة\n");
  out.push(report.tables.map((t) => `- \`${t}\``).join("\n"));
  out.push("\n## الواجهات والتكاملات\n");
  out.push(report.apis.map((a) => `- \`${a}\``).join("\n"));
  return out.join("\n");
}

export { MODULE_BY_ID };
