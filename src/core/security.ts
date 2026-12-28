/** Shared Core — الأمان والتدقيق وسجلات الأخطاء. */
export { logAudit } from "@/lib/audit";
export { logError } from "@/lib/error-logger";
export * from "@/lib/errors/app-error";
export { scrubSecrets } from "@/lib/secret-scrub";
export { inspectFile } from "@/lib/platform/security";
export * from "@/lib/csv-safe";
