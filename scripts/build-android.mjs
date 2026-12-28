#!/usr/bin/env node
/**
 * بناء أصول الويب الثابتة الخاصة بتطبيق Android (Capacitor).
 *
 * يشغّل `vite build` مع VITE_ANDROID=1، وهو ما يفعّل وضع SPA shell في
 * TanStack Start فيُنتج dist/client/index.html حقيقيًا (مُصيَّر من التطبيق
 * نفسه، وليس ملفًا وهميًا). خادم المعاينة المستخدم أثناء الـprerender لا
 * يُغلق نفسه دائمًا بعد انتهاء العمل، لذلك ننهي العملية بعد التحقق من
 * اكتمال المخرجات. بناء الويب/SSR العادي (`npm run build`) لم يتغيّر.
 */
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const indexHtml = resolve(root, "dist/client/index.html");

const requiredBuildEnv = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];
const missingBuildEnv = requiredBuildEnv.filter(
  (name) => !String(process.env[name] ?? "").trim(),
);
if (missingBuildEnv.length > 0) {
  console.error(
    `::error::Android/web artifact build refused: missing required environment variable(s): ${missingBuildEnv.join(", ")}`,
  );
  process.exit(1);
}

const child = spawn("npx", ["vite", "build", "--config", "vite.config.standalone.ts"], {
  env: { ...process.env, VITE_ANDROID: "1" },
  stdio: ["ignore", "pipe", "pipe"],
  shell: false,
});

let done = false;
let output = "";

function finish() {
  if (done) return;
  done = true;
  if (!existsSync(indexHtml) || statSync(indexHtml).size < 200) {
    console.error("::error::Android build did not produce dist/client/index.html");
    child.kill("SIGKILL");
    process.exit(1);
  }
  console.log(`✔ dist/client/index.html (${statSync(indexHtml).size} bytes)`);
  child.kill("SIGKILL");
  process.exit(0);
}

function watch(chunk) {
  const text = chunk.toString();
  output += text;
  process.stdout.write(text);
  if (/\[prerender\] Prerendered \d+ pages/.test(output)) {
    setTimeout(finish, 2000);
  }
}

child.stdout.on("data", watch);
child.stderr.on("data", watch);

child.on("exit", (code) => {
  if (done) return;
  if (code !== 0) {
    console.error(`::error::vite build exited with code ${code}`);
    process.exit(code ?? 1);
  }
  finish();
});
