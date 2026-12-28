/**
 * خدمة التصدير الموحّدة (Unified Export Service) — المرحلة السابعة (بنود 2 و 3 و 13)
 * ----------------------------------------------------------------------------------
 * واجهة واحدة لكل تصدير في النظام. تبني فوق مركز التصدير القائم
 * (`@/lib/export/export.service`) وتضيف طبقة الإعدادات المركزية:
 * الصيغ المتاحة، الحد الأقصى للصفوف، إلزام الترويسة الوصفية، وتسجيل التدقيق.
 *
 * يُمنع وجود منطق تصدير داخل الصفحات — الصفحات تستدعي `runUnifiedExport` فقط.
 */
import { logAudit } from "@/lib/audit";
import {
  runExport,
  ExportError,
  type ExportColumn,
  type ExportFormat,
  type ExportMeta,
} from "@/lib/export/export.service";
import { DEFAULT_SYSTEM_CONFIG, type SystemConfig } from "@/lib/config/system-config";

export type { ExportColumn, ExportFormat, ExportMeta };
export { ExportError };

export interface UnifiedExportOptions<T extends Record<string, unknown>> {
  format: ExportFormat;
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
  meta: ExportMeta;
  config?: SystemConfig;
}

/** الصيغ المسموحة حسب الإعداد المركزي. */
export function allowedFormats(config: SystemConfig = DEFAULT_SYSTEM_CONFIG): ExportFormat[] {
  return [...config.export.formats];
}

export async function runUnifiedExport<T extends Record<string, unknown>>(
  opts: UnifiedExportOptions<T>,
): Promise<void> {
  const { format, rows, columns, meta } = opts;
  const config = opts.config ?? DEFAULT_SYSTEM_CONFIG;

  if (!config.export.formats.includes(format)) {
    throw new ExportError("format_disabled", "صيغة التصدير معطّلة في إعدادات النظام.");
  }
  if (rows.length > config.export.maxClientRows) {
    throw new ExportError(
      "export_too_large",
      `عدد السجلات يتجاوز الحد المسموح (${config.export.maxClientRows}). استخدم التصفية أو التصدير المجزّأ.`,
    );
  }
  if (config.export.requireActorForSensitive && meta.sensitive && !meta.actor) {
    throw new ExportError("export_actor_required", "التقارير الحساسة تتطلب تسجيل منفّذ التصدير.");
  }

  await runExport(format, rows, columns, meta);

  await logAudit("export.run", "reports", meta.reportId, {
    format,
    rows: rows.length,
    title: meta.title,
    sensitive: !!meta.sensitive,
  }).catch(() => undefined);
}
