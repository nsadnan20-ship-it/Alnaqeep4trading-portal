/**
 * تنقية المطالبات قبل إرسالها إلى مزود الذكاء الاصطناعي — المرحلة الأولى، أمر التنفيذ السابع.
 * تُزال المفاتيح والأسرار والتوكنات وبيانات الاتصال قبل مغادرة الخادم.
 */
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/sb_secret_[A-Za-z0-9_-]{8,}/g, "[REDACTED_SERVICE_KEY]"],
  [/sb_publishable_[A-Za-z0-9_-]{8,}/g, "[REDACTED_KEY]"],
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, "[REDACTED_JWT]"],
  [/gh[pousr]_[A-Za-z0-9]{20,}/g, "[REDACTED_GITHUB_TOKEN]"],
  [/(?:sk|rk)-[A-Za-z0-9]{16,}/g, "[REDACTED_API_KEY]"],
  [/postgres(?:ql)?:\/\/[^\s"']+/gi, "[REDACTED_DB_URL]"],
  [/\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g, "[REDACTED_EMAIL]"],
  [/(?<![\w-])(?:\+?967)?7\d{8}(?![\w-])/g, "[REDACTED_PHONE]"],
  [/("?(?:password|passwd|secret|api[_-]?key|service[_-]?role[_-]?key|authorization|bearer|token)"?\s*[:=]\s*)("?)[^\s",}]{6,}\2/gi, "$1\"[REDACTED]\""],
];

export function scrubSecrets(input: string): string {
  let out = input;
  for (const [re, rep] of SECRET_PATTERNS) out = out.replace(re, rep);
  return out;
}
