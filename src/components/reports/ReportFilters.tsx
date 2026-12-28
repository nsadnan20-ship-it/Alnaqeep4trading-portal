/**
 * عوامل التصفية الموحّدة للتقارير — المرحلة السادسة (بند 3-2)
 * تجربة تصفية/بحث/تاريخ واحدة عبر كل التقارير.
 */
import { Search } from "lucide-react";

export type RangeKey = "7d" | "30d" | "90d" | "365d" | "all";

export const RANGE_OPTIONS: Array<{ key: RangeKey; label: string; days: number | null }> = [
  { key: "7d", label: "آخر 7 أيام", days: 7 },
  { key: "30d", label: "آخر 30 يومًا", days: 30 },
  { key: "90d", label: "آخر 90 يومًا", days: 90 },
  { key: "365d", label: "آخر سنة", days: 365 },
  { key: "all", label: "كل الفترات", days: null },
];

export function rangeDays(key: RangeKey): number | null {
  return RANGE_OPTIONS.find((o) => o.key === key)?.days ?? null;
}

/** بداية الفترة بصيغة ISO، أو null لكل الفترات. */
export function rangeSince(key: RangeKey): string | null {
  const days = rangeDays(key);
  return days == null ? null : new Date(Date.now() - days * 86_400_000).toISOString();
}

export function rangeLabel(key: RangeKey): string {
  return RANGE_OPTIONS.find((o) => o.key === key)?.label ?? "كل الفترات";
}

export function RangeFilter({ value, onChange }: { value: RangeKey; onChange: (v: RangeKey) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as RangeKey)}
      aria-label="الفترة الزمنية"
      className="h-9 rounded-lg border bg-background px-2 text-sm"
    >
      {RANGE_OPTIONS.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function SearchFilter({
  value,
  onChange,
  placeholder = "بحث…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-2 text-muted-foreground" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-52 rounded-lg border bg-background ps-8 pe-2 text-sm"
      />
    </div>
  );
}

/** تطبيع النص العربي للبحث (إزالة التشكيل وتوحيد الألف والهاء). */
export function normalizeArabic(s: string): string {
  return s
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .trim();
}
