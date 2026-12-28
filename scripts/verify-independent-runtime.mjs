import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";

const TEXT_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".json"]);
const FORBIDDEN = [
  { label: "اعتماد بناء خارجي", pattern: /@lovable\.dev\//i },
  { label: "مخزن حزم Lovable", pattern: /lovable-core-prod|npm\.pkg\.dev\/lovable-core-prod/i },
  { label: "وسيط جلسة المعاينة", pattern: /previewAuthStorage|lovable-preview-auth/i },
  { label: "نطاق تشغيل تابع لمنصة التطوير", pattern: /(?:lovable(?:project)?(?:-dev)?\.(?:app|com|dev)|gptengineer\.(?:app|run)|gpt-eng\.com)/i },
];

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collect(path));
    else if (TEXT_EXTENSIONS.has(extname(entry.name))) files.push(path);
  }
  return files;
}

const files = ["package.json", "vite.config.ts", "bun.lock", ...await collect("src")];
const violations = [];
for (const path of files) {
  const content = await readFile(path, "utf8");
  for (const rule of FORBIDDEN) {
    if (rule.pattern.test(content)) violations.push(`${path}: ${rule.label}`);
  }
}

if (violations.length) {
  console.error("فشل فحص استقلال التشغيل:");
  violations.forEach((violation) => console.error(`- ${violation}`));
  process.exit(1);
}

console.log(`نجح فحص استقلال التشغيل: ${files.length} ملفًا دون اعتماد محظور.`);
