/** إعداد بناء قياسي مستقل: TanStack Start + Nitro (Cloudflare module). */
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tsConfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

// Program 2 — الفصل الفيزيائي: استبعاد مسارات المنتج الآخر وقت البناء.
const ASSISTANT_ONLY = String.raw`^admin\.(ai|dev-ai|data-center|onyx)[.a-zA-Z0-9-]*\.tsx?$`;
const ORDERS_ONLY = String.raw`^(_shop[.a-zA-Z0-9$-]*|admin\.orders|admin\.order\.\$id|admin\.catalog|admin\.customers|admin\.invites|join\.\$tier)\.tsx?$`;

const productMode = (process.env.VITE_PRODUCT ?? "").trim().toLowerCase();
const routeFileIgnorePattern =
  productMode === "orders" ? ASSISTANT_ONLY : productMode === "assistant" ? ORDERS_ONLY : undefined;
const isAndroidBuild = String(process.env.VITE_ANDROID ?? "").trim() === "1";

export default defineConfig({
  css: { transformer: "lightningcss" as const },
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
    ignoreOutdatedRequests: true,
  },
  server: { host: "::", port: 8080, strictPort: true },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    ...(isAndroidBuild
      ? []
      : [
          // Nitro uses its Node-based dev preset locally and auto-detects Vercel for deployment.
          nitro(),
        ]),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      ...(!isAndroidBuild ? { server: { entry: "server" } } : {}),
      ...(routeFileIgnorePattern ? { router: { routeFileIgnorePattern } } : {}),
      ...(isAndroidBuild
        ? {
            spa: {
              enabled: true,
              prerender: { enabled: true, outputPath: "/index.html", crawlLinks: false },
            },
          }
        : {}),
    }),
    viteReact(),
  ],
});
