/**
 * حفظ المسودّات تلقائيًا — نماذج غير مكتملة، فلاتر، كميات، وآخر حالة للمستخدم.
 * يعمل لكل المستخدمين (مدير/موظف/عميل) ولا يحفظ أي حقل حسّاس.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { clearLocal, loadLocal, saveLocal } from "./storage";

/**
 * حالة محفوظة محليًا مع استرجاع تلقائي عند العودة للشاشة.
 * @param key مفتاح فريد للشاشة/النموذج
 * @param initial القيمة الابتدائية
 */
export function useDraft<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void, () => void] {
  const [value, setValue] = useState<T>(initial);
  const hydrated = useRef(false);

  useEffect(() => {
    const saved = loadLocal<T>(`draft:${key}`);
    if (saved !== null && saved !== undefined) setValue(saved);
    hydrated.current = true;
  }, [key]);

  useEffect(() => {
    if (!hydrated.current) return;
    saveLocal(`draft:${key}`, value);
  }, [key, value]);

  const reset = useCallback(() => {
    clearLocal(`draft:${key}`);
    setValue(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return [value, setValue as (v: T | ((p: T) => T)) => void, reset];
}

/** حفظ آخر مسار زاره المستخدم لاستئنافه بعد الانقطاع أو إعادة الفتح. */
export function rememberLastRoute(path: string) {
  saveLocal("last-route", path);
}

export function lastRoute(): string | null {
  return loadLocal<string>("last-route");
}
