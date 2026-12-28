import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // The Python research engine (and its virtual environment) is not linted here.
  {
    ignores: ["**/dist", "**/node_modules", "**/coverage", "research/**", "Recommendation_Engine */**", "**/.venv/**"],
  },

  // Everything
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx,js,mjs}"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": "off",
    },
  },

  // API, shared package and tooling: Node
  {
    files: ["apps/api/**/*.ts", "packages/shared/**/*.ts", "**/*.config.{ts,js,mjs}", "eslint.config.js"],
    languageOptions: { globals: globals.node },
  },

  // Web app: browser + React
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      // Transitional: existing pages use `any` heavily; each module removes it in Phase 3, then this becomes "error".
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  {
    // Generated shadcn/ui code: kept as generated so it can be re-synced with upstream.
    files: ["apps/web/src/components/ui/**/*.tsx", "apps/web/src/hooks/use-toast.ts"],
    rules: {
      "react-refresh/only-export-components": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
  },

  // Tests
  {
    files: ["**/*.test.{ts,tsx}", "**/test/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-non-null-assertion": "off" },
  },
);
