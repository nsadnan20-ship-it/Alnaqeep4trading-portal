/**
 * ذاكرة الربط المتعلَّم (Learning Mapping) — بند 6
 * ------------------------------------------------
 * عندما يربط المستخدم عمودًا في الملف بحقل رسمي، يُحفظ الربط في قاعدة البيانات
 * (`import_field_mappings`) وفي ذاكرة المتصفح، فيتعرف عليه النظام تلقائيًا في
 * كل عمليات الاستيراد اللاحقة دون إعادة الاختيار.
 */
import { supabase } from "@/integrations/supabase/client";
import { normalizeKey } from "./fields";

const LS_KEY = "alamri.import.mappings.v1";

type LearnedMap = Record<string, string>;

function localAll(): Record<string, LearnedMap> {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? "{}") as Record<string, LearnedMap>;
  } catch {
    return {};
  }
}

function localSave(all: Record<string, LearnedMap>) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(all));
  } catch {
    /* تجاهل امتلاء التخزين */
  }
}

/** الربط المحفوظ محليًا لجدول هدف معيّن (يشمل الربط العام "*"). */
export function localLearned(targetTable: string): LearnedMap {
  const all = localAll();
  return { ...(all["*"] ?? {}), ...(all[targetTable] ?? {}) };
}

/** تحميل الربط المتعلَّم من قاعدة البيانات مع الرجوع للذاكرة المحلية عند الفشل. */
export async function loadLearnedMappings(targetTable: string): Promise<LearnedMap> {
  const local = localLearned(targetTable);
  try {
    const { data, error } = await supabase
      .from("import_field_mappings" as never)
      .select("target_table, header_key, field")
      .in("target_table", ["*", targetTable]);
    if (error) throw error;
    const remote: LearnedMap = {};
    for (const r of (data ?? []) as unknown as { target_table: string; header_key: string; field: string }[]) {
      if (r.target_table === "*") remote[r.header_key] = r.field;
    }
    for (const r of (data ?? []) as unknown as { target_table: string; header_key: string; field: string }[]) {
      if (r.target_table === targetTable) remote[r.header_key] = r.field;
    }
    return { ...remote, ...local };
  } catch {
    return local;
  }
}

/** حفظ ربط عمود → حقل رسمي (محليًا وفي قاعدة البيانات). */
export async function rememberMapping(
  targetTable: string,
  header: string,
  field: string,
): Promise<void> {
  const key = normalizeKey(header);
  if (!key || !field) return;
  const all = localAll();
  all[targetTable] = { ...(all[targetTable] ?? {}), [key]: field };
  localSave(all);
  try {
    await supabase.from("import_field_mappings" as never).upsert(
      { target_table: targetTable, header_key: key, header_sample: String(header).slice(0, 180), field } as never,
      { onConflict: "target_table,header_key" },
    );
  } catch {
    /* الذاكرة المحلية كافية عند تعذر الوصول */
  }
}

/** حفظ خريطة كاملة دفعة واحدة. */
export async function rememberMappings(
  targetTable: string,
  map: Readonly<Record<string, string>>,
): Promise<void> {
  await Promise.all(Object.entries(map).map(([h, fl]) => rememberMapping(targetTable, h, fl)));
}

/** نسيان ربط سابق. */
export async function forgetMapping(targetTable: string, header: string): Promise<void> {
  const key = normalizeKey(header);
  const all = localAll();
  if (all[targetTable]) {
    delete all[targetTable][key];
    localSave(all);
  }
  try {
    await supabase
      .from("import_field_mappings" as never)
      .delete()
      .eq("target_table", targetTable)
      .eq("header_key", key);
  } catch {
    /* تجاهل */
  }
}
