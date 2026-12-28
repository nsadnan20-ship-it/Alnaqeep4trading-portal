/** إعداد بناء منتج orders — يعيد استخدام إعداد البناء المستقل في جذر المشروع. */
process.env.VITE_PRODUCT = "orders";

const base = (await import("../../vite.config")).default;

export default base;
