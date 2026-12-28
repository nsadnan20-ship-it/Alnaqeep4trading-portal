/**
 * طبقة الوصول للبيانات (DAL) — نقطة الدخول الموحّدة.
 * المرحلة الرابعة: كل عمليات القراءة والكتابة يجب أن تمر من هذه المستودعات
 * بدلًا من استدعاء عميل قاعدة البيانات مباشرة داخل الصفحات.
 *
 * الاستخدام:
 *   import { productsRepo, ordersRepo, describeError } from "@/lib/data";
 */
export * from "./core";
export * from "./catalog.repo";
export * from "./customers.repo";
export * from "./orders.repo";
export * from "./ops.repo";
export * from "./ai.repo";
export * from "./reports.repo";
