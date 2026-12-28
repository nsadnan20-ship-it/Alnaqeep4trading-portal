/**
 * قاموس الحقول الرسمية الموحّد (Universal Field Dictionary) — المصدر الوحيد للحقيقة
 * ---------------------------------------------------------------------------------
 * لكل حقل داخل النظام اسم رسمي عربي واحد فقط يُستخدم في كل الشاشات والتقارير
 * والقوالب وأزرار الاستيراد والتصدير. أسماء الأعمدة داخل ملفات المصادر
 * (Onyx Pro، سماك، الأمين، بيسان، Excel، Google Sheets…) لا يعتمد عليها النظام
 * إطلاقًا — بل يحوّلها محرك المطابقة الذكي إلى الحقل الرسمي المناسب.
 *
 * القاموس قابل للتوسعة: أضف مرادفات جديدة إلى `FIELD_DICTIONARY` أو احفظ ربطًا
 * جديدًا من واجهة المراجعة (التعلم المستمر) دون تعديل منطق المحرك.
 */

export type FieldKind = "text" | "number" | "date";

export interface FieldDef {
  /** المعرّف التقني (اسم العمود في قاعدة البيانات) */
  field: string;
  /** الاسم الرسمي الوحيد المعروض في كل شاشات النظام */
  label: string;
  kind: FieldKind;
  /** مرادفات عربية وإنجليزية — قابلة للتوسعة */
  aliases: string[];
  /**
   * أولوية الحقل عند تساوي درجة المطابقة (الأعلى يفوز).
   * تحسم الحالات التي يتشارك فيها أكثر من حقل نفس المرادف
   * مثل «الرصيد» بين (المخزون) و(الكمية) و(رصيد الحركة).
   */
  priority: number;
}

const f = (
  field: string,
  label: string,
  kind: FieldKind,
  aliases: string[],
  priority = 0,
): FieldDef => ({
  field,
  label,
  kind,
  aliases,
  priority,
});


/**
 * قاموس المرادفات الموحّد — عربي/إنجليزي.
 * الأولوية (آخر وسيط) تحسم تضارب المرادفات المشتركة: كلمة «الرصيد» مثلًا
 * تعود دائمًا إلى حقل المخزون (`stock`) لا إلى (`quantity`) أو (`balance`).
 */
const BASE_DICTIONARY: FieldDef[] = [
  f("sku", "رقم الصنف", "text", [
    "رقم الصنف", "كود الصنف", "كود", "رقم المادة", "رقم المنتج", "رقم الماده",
    "كود المادة", "كود المنتج", "رمز الصنف", "الرمز", "رقم الباركود الداخلي",
    "رقم الصنف الداخلي", "رقم صنف", "كود المنتج الداخلي", "رقم المخزون",
    "sku", "item code", "product code", "product id", "item no", "item number",
    "itemcode", "item_code", "code", "id", "part no", "part number", "material code",
    "stock code", "article", "article code", "ref code",
  ], 100),
  f("name", "اسم الصنف", "text", [
    "اسم الصنف", "الصنف", "المنتج", "المادة", "اسم المادة", "اسم المنتج", "البيان",
    "بيان الصنف", "وصف الصنف", "التسمية", "المسمى", "اسم السلعة", "السلعة",
    "item name", "product name", "name", "item", "product", "item description",
    "description ar", "material name", "title", "item title", "goods name",
  ], 90),
  f("description", "الوصف", "text", [
    "الوصف", "التفاصيل", "ملاحظات", "description", "details", "notes", "remark", "remarks",
  ], 10),
  f("unit", "الوحدة", "text", [
    "الوحدة", "الوحده", "وحدة القياس", "وحده القياس", "وحدة البيع", "العبوة", "العبوه",
    "unit", "uom", "unit name", "measure", "unit of measure", "pack", "packing",
  ], 60),
  f("stock", "الرصيد", "number", [
    "الرصيد", "الكمية", "الكميه", "المخزون", "المتوفر", "المتاح", "الموجود",
    "كمية المخزون", "الرصيد الحالي", "الرصيد المتوفر", "رصيد المخزون", "رصيد الصنف",
    "الكمية المتوفرة", "الكميه المتوفره", "الكمية المتاحة", "الكميه المتاحه",
    "الكمية الحالية", "كمية متوفرة", "المخزون الحالي", "الرصيد الختامي", "رصيد اخر المدة",
    "qty", "quantity", "stock", "stock qty", "inventory", "balance", "available",
    "available qty", "on hand", "onhand", "on-hand", "qty on hand", "current stock",
    "closing balance", "closing qty", "in stock",
  ], 85),
  f("cost", "التكلفة", "number", [
    "التكلفة", "التكلفه", "سعر التكلفة", "سعر التكلفه", "متوسط التكلفة", "متوسط التكلفه",
    "تكلفة الوحدة", "تكلفه الوحده", "سعر الشراء", "التكلفة المتوسطة",
    "cost", "unit cost", "average cost", "avg cost", "cost price", "purchase price",
    "landed cost", "std cost",
  ], 80),
  f("category", "التصنيف", "text", [
    "التصنيف", "المجموعة", "المجموعه", "القسم", "الفئة", "الفئه", "التصنيف الرئيسي",
    "مجموعة الصنف", "تصنيف الصنف", "النوع",
    "category", "group", "item group", "department", "class", "family", "category name",
  ], 70),
  f("price", "السعر", "number", [
    "السعر", "سعر البيع", "السعر النهائي", "سعر الوحدة", "سعر الصنف", "سعر البيع النهائي",
    "price", "unit price", "selling price", "sale price", "sell price", "sell_price_1",
  ], 65),
  f("price_wholesale_wholesale", "السعر الأساسي", "number", [
    "السعر الاساسي", "السعر الأساسي", "جملة الجملة", "جمله الجمله", "سعر الاساس",
    "سعر الجملة الاساسي", "السعر الاصلي",
    "base price", "basic price", "wholesale wholesale", "bulk price", "sell_price_1", "price1",
  ], 68),
  f("price_wholesale", "سعر الجملة", "number", [
    "سعر الجملة", "سعر الجمله", "جملة", "جمله", "موزعين", "سعر الموزع", "سعر نصف الجملة",
    "wholesale", "wholesale price", "distributor price", "dealer price", "trade price", "price2",
  ], 66),
  f("price_retail", "سعر التجزئة", "number", [
    "سعر التجزئة", "التجزئة", "التجزئه", "قطاعي", "سعر المستهلك", "سعر القطاعي",
    "retail", "retail price", "consumer price", "customer price", "price3",
  ], 66),
  f("barcode", "الباركود", "text", [
    "الباركود", "باركود", "الباركود الرئيسي", "رقم الباركود",
    "barcode", "bar code", "ean", "ean13", "upc", "gtin", "scan code",
  ], 75),
  // حقول تشغيلية إضافية (مخزون/ذمم/صناديق) — نفس آلية المطابقة
  f("warehouse", "المخزن", "text", [
    "المخزن", "المستودع", "الفرع", "المخزن الرئيسي", "اسم المخزن", "رقم المخزن",
    "warehouse", "store", "storehouse", "branch", "location", "site",
  ], 60),
  f("quantity", "الكمية", "number", ["الكمية", "الكميه", "quantity", "qty", "الرصيد", "الكمية المنقولة"], 20),
  f("snapshot_date", "التاريخ", "date", ["التاريخ", "تاريخ", "date", "as of", "asof", "snapshot date"], 20),
  f("movement_date", "تاريخ الحركة", "date", ["تاريخ الحركة", "تاريخ الحركه", "movement date", "trx date", "transaction date", "التاريخ"], 25),
  f("movement_type", "نوع الحركة", "text", ["نوع الحركة", "نوع الحركه", "movement type", "trx type", "type", "البيان"], 25),
  f("qty_in", "وارد", "number", ["وارد", "الوارد", "ادخال", "الداخل", "in", "qty in", "received qty", "inbound"], 30),
  f("qty_out", "منصرف", "number", ["منصرف", "صادر", "المنصرف", "الخارج", "out", "qty out", "issued", "outbound"], 30),
  f("balance", "الرصيد", "number", ["balance", "closing balance", "رصيد الحركة", "الرصيد بعد الحركة"], 15),
  f("reference", "المرجع", "text", ["المرجع", "رقم المستند", "المستند", "reference", "ref", "doc no", "document"], 30),
  f("customer_code", "رقم العميل", "text", ["رقم العميل", "كود العميل", "رقمالعميل", "رمز العميل", "customer code", "customer id", "client code", "customer no", "cust code"], 80),
  f("customer_name", "اسم العميل", "text", ["اسم العميل", "العميل", "customer name", "customer", "client", "client name"], 40),
  f("full_name", "اسم العميل", "text", ["اسم العميل", "العميل", "الاسم", "اسم الزبون", "customer name", "full name", "name"], 45),
  f("account_no", "رقم الحساب", "text", ["رقم الحساب", "رقمالحساب", "الحساب", "account", "account no", "account number", "gl account"], 50),
  f("customer_group", "المجموعة", "text", ["المجموعة", "المجموعه", "مجموعة العميل", "الفئة", "group", "customer group", "class"], 40),
  f("suspended", "توقيف", "text", ["توقيف", "موقوف", "الايقاف", "الإيقاف", "معطل", "stopped", "suspended", "blocked", "inactive"], 40),
  f("last_deal_date", "تاريخ التعامل", "date", ["تاريخ التعامل", "اخر تعامل", "آخر تعامل", "تاريخ اخر تعامل", "last deal", "last transaction", "last deal date"], 40),

  f("supplier_code", "كود المورد", "text", ["كود المورد", "رقم المورد", "رمز المورد", "supplier code", "vendor code", "vendor id", "supplier no"], 50),
  f("supplier_name", "اسم المورد", "text", ["اسم المورد", "المورد", "supplier name", "supplier", "vendor", "vendor name"], 45),
  f("invoice_ref", "رقم الفاتورة", "text", ["رقم الفاتورة", "رقم الفاتوره", "الفاتورة", "invoice", "invoice no", "invoice ref", "bill no"], 40),
  f("due_date", "تاريخ الاستحقاق", "date", ["تاريخ الاستحقاق", "الاستحقاق", "due date", "maturity"], 40),
  f("amount", "المبلغ", "number", ["المبلغ", "القيمة", "القيمه", "الاجمالي", "amount", "value", "total"], 30),
  f("cashier_code", "كود الصندوق", "text", ["كود الصندوق", "رقم الصندوق", "cashier code", "cash box", "till"], 40),
  f("cashier_name", "اسم الصندوق", "text", ["اسم الصندوق", "الصندوق", "cashier name", "cashier"], 40),
  f("sent", "مرسل", "number", ["مرسل", "المرسل", "sent", "outgoing"], 30),
  f("received", "مستلم", "number", ["مستلم", "المستلم", "received", "incoming"], 30),
  f("pending", "معلق", "number", ["معلق", "المعلق", "pending", "suspense"], 30),
  f("phone", "الهاتف", "text", ["الهاتف", "الجوال", "رقم الهاتف", "رقم التلفون", "التلفون", "phone", "mobile", "tel", "telephone"], 50),
  f("city", "المدينة", "text", ["المدينة", "المدينه", "city", "town"], 40),
];

/**
 * القاموس الفعّال = القاموس الأساسي + أي مرادفات مضافة وقت التشغيل.
 * التوسعة تتم عبر `registerSynonyms` أو من ملف/إعداد خارجي دون تعديل المحرك.
 */
export const FIELD_DICTIONARY: FieldDef[] = BASE_DICTIONARY.map((d) => ({
  ...d,
  aliases: [...d.aliases],
}));

let BY_FIELD = new Map(FIELD_DICTIONARY.map((d) => [d.field, d]));

const LS_SYNONYMS = "alamri.import.synonyms.v1";

/**
 * إضافة مرادفات جديدة لأي حقل (توسعة القاموس دون تعديل الكود الأساسي).
 * @param extra خريطة: الحقل الرسمي → قائمة مرادفات إضافية.
 * @param persist حفظها محليًا لتُحمَّل تلقائيًا في الجلسات القادمة.
 */
export function registerSynonyms(
  extra: Readonly<Record<string, readonly string[]>>,
  persist = false,
): void {
  for (const [field, list] of Object.entries(extra)) {
    if (!list?.length) continue;
    let def = BY_FIELD.get(field);
    if (!def) {
      def = f(field, field, "text", []);
      FIELD_DICTIONARY.push(def);
    }
    const seen = new Set(def.aliases.map(normalizeKey));
    for (const a of list) {
      const k = normalizeKey(a);
      if (k && !seen.has(k)) {
        def.aliases.push(String(a));
        seen.add(k);
      }
    }
  }
  BY_FIELD = new Map(FIELD_DICTIONARY.map((d) => [d.field, d]));
  if (persist && typeof localStorage !== "undefined") {
    try {
      const cur = JSON.parse(localStorage.getItem(LS_SYNONYMS) ?? "{}") as Record<string, string[]>;
      for (const [field, list] of Object.entries(extra)) {
        cur[field] = Array.from(new Set([...(cur[field] ?? []), ...list.map(String)]));
      }
      localStorage.setItem(LS_SYNONYMS, JSON.stringify(cur));
    } catch {
      /* تجاهل امتلاء التخزين */
    }
  }
}

/** تحميل المرادفات المخصّصة المحفوظة محليًا (يُستدعى عند إقلاع محرك الاستيراد). */
export function loadCustomSynonyms(): void {
  if (typeof localStorage === "undefined") return;
  try {
    const cur = JSON.parse(localStorage.getItem(LS_SYNONYMS) ?? "{}") as Record<string, string[]>;
    if (Object.keys(cur).length) registerSynonyms(cur);
  } catch {
    /* تجاهل */
  }
}


/** الاسم الرسمي الوحيد لأي حقل — يُستخدم في كل الواجهات. */
export function officialLabel(field: string): string {
  return BY_FIELD.get(field)?.label ?? field;
}

export function fieldDef(field: string): FieldDef | undefined {
  return BY_FIELD.get(field);
}

export function fieldKind(field: string): FieldKind {
  return BY_FIELD.get(field)?.kind ?? "text";
}

// ---------------------------------------------------------------------------
// التطبيع والمطابقة الذكية
// ---------------------------------------------------------------------------

const AR_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/**
 * تطبيع عنوان العمود (المصدر الوحيد للحقيقة):
 * توحيد يونيكود (NFKC)، حذف المسافات الخفية وعلامات الاتجاه والتطويل والتشكيل،
 * توحيد الألف/الياء/الهاء/الهمزة، تحويل الأرقام العربية والفارسية،
 * حذف أداة التعريف «ال» في البداية، وحذف كل الرموز والمسافات.
 */
export function normalizeKey(s: unknown): string {
  let v = String(s ?? "");
  try {
    v = v.normalize("NFKC");
  } catch {
    /* ignore */
  }
  const base = v
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[إأآٱا]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/[ةه]/g, "ه")
    .replace(/[ؤئء]/g, "ء")
    .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] ?? d)
    .toLowerCase()
    .replace(/[^a-z0-9\u0621-\u064A]+/g, "")
    .trim();
  return base.length > 3 && base.startsWith("ال") ? base.slice(2) : base;
}


/** مسافة ليفنشتاين (تُستخدم للمطابقة التقريبية والأخطاء الإملائية). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/** نسبة تشابه بين 0 و 1. */
export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (!max) return 0;
  return 1 - levenshtein(a, b) / max;
}

export type MatchSource = "learned" | "exact" | "alias" | "contains" | "fuzzy";

export interface HeaderMatch {
  header: string;
  field: string | null;
  score: number;
  source: MatchSource | null;
  /** ترشيحات بديلة لواجهة المراجعة */
  suggestions: { field: string; score: number }[];
}

export interface MatchOptions {
  /** الحقول المسموح بها لهذا الهدف (أعمدة القالب) — فارغة = كل القاموس */
  allowed?: readonly string[];
  /** ربط متعلَّم سابقًا: مفتاح مُطبّع للعمود → الحقل الرسمي */
  learned?: Readonly<Record<string, string>>;
  /** الحد الأدنى لقبول المطابقة التقريبية */
  fuzzyThreshold?: number;
  /** مرادفات إضافية لكل حقل (من القوالب) */
  extraAliases?: Readonly<Record<string, readonly string[]>>;
}

function candidates(opts: MatchOptions): FieldDef[] {
  const allow = opts.allowed?.length ? new Set(opts.allowed) : null;
  const base = allow
    ? [...allow].map((fl) => BY_FIELD.get(fl) ?? f(fl, fl, "text", [fl]))
    : FIELD_DICTIONARY;
  if (!opts.extraAliases) return base;
  return base.map((d) => {
    const extra = opts.extraAliases?.[d.field];
    return extra?.length ? { ...d, aliases: [...d.aliases, ...extra] } : d;
  });
}

/** مطابقة عمود واحد إلى الحقل الرسمي المناسب. */
export function matchHeader(header: string, opts: MatchOptions = {}): HeaderMatch {
  const key = normalizeKey(header);
  const threshold = opts.fuzzyThreshold ?? 0.82;
  const pool = candidates(opts);
  const allow = opts.allowed?.length ? new Set(opts.allowed) : null;

  if (key && opts.learned?.[key]) {
    const learnedField = opts.learned[key];
    if (!allow || allow.has(learnedField)) {
      return { header, field: learnedField, score: 1, source: "learned", suggestions: [] };
    }
  }

  const scored: { field: string; score: number; source: MatchSource; priority: number }[] = [];
  for (const d of pool) {
    const keys = [d.field, d.label, ...d.aliases].map(normalizeKey).filter(Boolean);
    let best = 0;
    let src: MatchSource = "fuzzy";
    for (const k of keys) {
      if (!key) break;
      if (k === key) {
        best = 1;
        src = k === normalizeKey(d.field) ? "exact" : "alias";
        break;
      }
      if (k.length >= 3 && (key.includes(k) || k.includes(key))) {
        const s = 0.9 * (Math.min(k.length, key.length) / Math.max(k.length, key.length));
        if (s > best) {
          best = s;
          src = "contains";
        }
      }
      const sim = similarity(k, key);
      if (sim > best) {
        best = sim;
        src = "fuzzy";
      }
    }
    if (best > 0)
      scored.push({
        field: d.field,
        score: Number(best.toFixed(4)),
        source: src,
        priority: d.priority ?? 0,
      });
  }

  // ترتيب حاسم: الدرجة ثم أولوية الحقل — يمنع تشتّت المرادفات المشتركة
  // (مثل «الرصيد» التي تخص المخزون قبل الكمية أو رصيد الحركة).
  scored.sort((a, b) => b.score - a.score || b.priority - a.priority);
  const top = scored[0];
  const accepted = top && top.score >= (top.source === "fuzzy" ? threshold : 0.6) ? top : null;

  return {
    header,
    field: accepted?.field ?? null,
    score: accepted?.score ?? (top?.score ?? 0),
    source: accepted?.source ?? null,
    suggestions: scored.slice(0, 5).map((s) => ({ field: s.field, score: s.score })),
  };
}

/** مطابقة كل أعمدة الملف — حقل واحد لكل عمود، بدون تكرار، مع بديل عند التزاحم. */
export function matchHeaders(
  headers: readonly string[],
  opts: MatchOptions = {},
): { matches: HeaderMatch[]; map: Record<string, string>; unmatched: string[] } {
  const results = headers.map((h) => matchHeader(h, opts));
  const ordered = [...results].sort((a, b) => b.score - a.score);
  const used = new Set<string>();
  const map: Record<string, string> = {};
  const chosen = new Map<string, string>();
  for (const r of ordered) {
    if (!r.field) continue;
    if (!used.has(r.field)) {
      map[r.header] = r.field;
      used.add(r.field);
      chosen.set(r.header, r.field);
      continue;
    }
    // الحقل محجوز لعمود أقوى: انتقل إلى أفضل ترشيح متاح لهذا العمود.
    const alt = r.suggestions.find((s) => !used.has(s.field) && s.score >= 0.6);
    if (alt) {
      map[r.header] = alt.field;
      used.add(alt.field);
      chosen.set(r.header, alt.field);
    }
  }
  const matches = results.map((r) => {
    const fieldFor = chosen.get(r.header) ?? null;
    return fieldFor === r.field ? r : { ...r, field: fieldFor, source: fieldFor ? r.source : null };
  });
  return { matches, map, unmatched: headers.filter((h) => !map[h]) };
}


/** تحويل قيمة خام إلى نوع الحقل الرسمي. */
export function coerceValue(field: string, value: unknown): unknown {
  const kind = fieldKind(field);
  if (value == null || value === "") return value;
  if (kind === "number") {
    const n = Number(
      String(value)
        .replace(/[٠-٩]/g, (d) => AR_DIGITS[d] ?? d)
        .replace(/[,\s]/g, "")
        .replace(/[^\d.\-]/g, ""),
    );
    return Number.isFinite(n) ? n : null;
  }
  if (kind === "date") {
    const s = String(value).trim();
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
  }
  return typeof value === "string" ? value.trim() : value;
}
