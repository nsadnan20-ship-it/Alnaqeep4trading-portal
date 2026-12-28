/**
 * قائمة التصدير الموحّدة — المرحلة السادسة (بند 4)
 * تُستخدم في كل تقرير بدل أزرار التصدير المتفرقة.
 */
import { useState } from "react";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText, Printer, Loader2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { runExport, type ExportColumn, type ExportFormat, type ExportMeta } from "@/lib/export/export.service";
import { usePermissions } from "@/hooks/use-permissions";
import type { PermissionKey } from "@/lib/registry/permissions";
import { userMessage } from "@/lib/errors/app-error";

interface Props<T extends Record<string, unknown>> {
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
  meta: ExportMeta;
  /** الصلاحية المطلوبة للتصدير — لا يُصدَّر شيء بدونها */
  permission?: PermissionKey;
  formats?: ExportFormat[];
  label?: string;
  className?: string;
}

const FORMAT_META: Record<ExportFormat, { label: string; Icon: typeof Download }> = {
  excel: { label: "تصدير Excel", Icon: FileSpreadsheet },
  csv: { label: "تصدير CSV", Icon: FileText },
  pdf: { label: "تصدير PDF", Icon: FileText },
  print: { label: "طباعة", Icon: Printer },
};

export function ExportMenu<T extends Record<string, unknown>>({
  rows,
  columns,
  meta,
  permission,
  formats = ["excel", "csv", "pdf", "print"],
  label = "تصدير",
  className = "",
}: Props<T>) {
  const { can } = usePermissions();
  const [busy, setBusy] = useState(false);

  if (permission && !can(permission)) return null;

  const handle = async (fmt: ExportFormat) => {
    setBusy(true);
    try {
      await runExport(fmt, rows, columns, meta);
      toast.success("تم إنشاء الملف");
    } catch (e) {
      toast.error(
        (e as { code?: string; message?: string })?.code?.startsWith("export_")
          ? String((e as Error).message)
          : userMessage(e),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          disabled={busy}
          className={`h-10 px-3 rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1 disabled:opacity-60 ${className}`}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} {label}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {formats.map((f) => {
          const { label: l, Icon } = FORMAT_META[f];
          return (
            <DropdownMenuItem key={f} onSelect={() => void handle(f)} className="gap-2">
              <Icon className="w-4 h-4" /> {l}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
