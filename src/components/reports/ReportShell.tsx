/**
 * غلاف التقرير الموحّد — المرحلة السادسة (بند 3)
 * -----------------------------------------------
 * يعرض ترويسة موحّدة لكل تقرير: الاسم، الوصف، المصدر، الجداول، الفترة،
 * آخر تحديث، الصلاحية المطلوبة، تحذير جودة البيانات، وقائمة التصدير.
 */
import type { ReactNode } from "react";
import { Database, Clock, ShieldCheck, CalendarRange, Info } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { PERMISSIONS, type PermissionKey } from "@/lib/registry/permissions";
import { usePermissions } from "@/hooks/use-permissions";
import type { ReportDef } from "@/lib/reports/registry";
import { DataQualityWarning, ReportDenied } from "./ReportStates";

interface Props {
  report: ReportDef;
  /** آخر تحديث فعلي للبيانات المعروضة */
  lastUpdated?: string | Date | null;
  /** الفترة الفعلية المعروضة (تتجاوز الفترة الافتراضية) */
  period?: string;
  /** تحذير جودة البيانات عند نقص المصدر أو قدمه */
  dataQuality?: string | null;
  /** عناصر التصفية */
  filters?: ReactNode;
  /** أزرار الإجراءات (قائمة التصدير عادة) */
  actions?: ReactNode;
  children: ReactNode;
}

export function ReportShell({
  report,
  lastUpdated,
  period,
  dataQuality,
  filters,
  actions,
  children,
}: Props) {
  const { can } = usePermissions();
  if (!can(report.permission)) return <ReportDenied permission={report.permission} />;

  const permLabel = PERMISSIONS[report.permission as PermissionKey] ?? report.permission;

  return (
    <section className="space-y-4">
      <header className="rounded-xl border bg-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">{report.name}</h2>
            <p className="text-sm text-muted-foreground">{report.description}</p>
          </div>
          {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
        </div>

        <dl className="grid gap-x-6 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <dt className="sr-only">مصدر البيانات</dt>
            <dd>
              المصدر: <span className="text-foreground">{report.source}</span>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <dt className="sr-only">الجداول</dt>
            <dd className="truncate">
              الجداول: <span className="text-foreground">{report.tables.join("، ")}</span>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <CalendarRange className="w-3.5 h-3.5 shrink-0" />
            <dt className="sr-only">الفترة</dt>
            <dd>
              الفترة: <span className="text-foreground">{period ?? report.period}</span>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <dt className="sr-only">آخر تحديث</dt>
            <dd>
              آخر تحديث:{" "}
              <span className="text-foreground">{lastUpdated ? formatDateTime(lastUpdated) : "—"}</span>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <dt className="sr-only">الصلاحية</dt>
            <dd>
              الصلاحية: <span className="text-foreground">{permLabel}</span>
            </dd>
          </div>
        </dl>

        {filters && <div className="flex flex-wrap items-center gap-2 pt-1 border-t">{filters}</div>}
        {dataQuality && <DataQualityWarning message={dataQuality} />}
      </header>

      {children}
    </section>
  );
}
