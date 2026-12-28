import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
      // ============================================================
      // GUARDRAIL: forbid direct bulk writes outside the unified engine.
      // Every bulk insert/update MUST flow through runImportJob() in
      // src/lib/import-upsert.ts. Legitimate single-row admin mutations
      // may add `// eslint-disable-next-line no-restricted-syntax` with
      // a brief justification.
      // ============================================================
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='upsert']",
          message:
            "Bulk upsert is forbidden outside runImportJob (src/lib/import-upsert.ts). Route imports through runImportJob to guarantee idempotency, partial-update via COALESCE, validation, logging, and locking.",
        },
        {
          selector:
            "CallExpression[callee.property.name='insert'][arguments.0.type='ArrayExpression'][arguments.0.elements.1]",
          message:
            "Bulk .insert([...]) with more than one element is forbidden outside runImportJob (src/lib/import-upsert.ts). Use runImportJob so the batch is validated, deduplicated, and logged.",
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    // The unified engine itself is the only allowed bulk-write site.
    files: ["src/lib/import-upsert.ts", "src/lib/__tests__/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  eslintPluginPrettier,
);
