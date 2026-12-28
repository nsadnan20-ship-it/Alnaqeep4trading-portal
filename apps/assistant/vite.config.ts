/** إعداد بناء منتج assistant — يعيد استخدام إعداد البناء المستقل في جذر المشروع. */
process.env.VITE_PRODUCT = "assistant";

const base = (await import("../../vite.config")).default;

export default base;
