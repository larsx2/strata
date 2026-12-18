import { readFileSync } from "node:fs";
import { defineConfig, normalizePath } from "vite-plus";
import { providerPlugin } from "./src/server/plugin.ts";

const dependencyNotices = "licenses/dependencies.md";
// Vite's main bundle report omits web-ifc in the worker and its native libraries.
const licenseFiles = {
  LICENSE: "LICENSE",
  "THIRD_PARTY_NOTICES.md": "THIRD_PARTY_NOTICES.md",
  "licenses/web-ifc.md": "licenses/web-ifc.md",
  "licenses/MPL-2.0.txt": "node_modules/web-ifc/LICENSE.md",
};

export default defineConfig({
  build: { license: { fileName: dependencyNotices } },
  plugins: [
    providerPlugin(),
    {
      name: "strata-licenses",
      apply: "build",
      generateBundle() {
        for (const [fileName, path] of Object.entries(licenseFiles)) {
          const source = readFileSync(new URL(path, import.meta.url));
          this.emitFile({ type: "asset", fileName, source });
        }
      },
      transformIndexHtml() {
        return [...Object.keys(licenseFiles), dependencyNotices].map((href) => ({
          tag: "link",
          attrs: { rel: "license", href },
        }));
      },
    },
  ],
  fmt: {},
  server: {
    cors: false,
    fs: {
      // Vite replaces its default deny list when one is supplied.
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,key,p12,pfx,cer,der}",
        ".npmrc",
        ".yarnrc.yml",
        "**/.git/**",
        `${normalizePath(import.meta.dirname)}/private/**`,
        "**/{notes,test-results,playwright-report,.worktrees,strata-logo-options}/**",
        "**/docs/research/**",
        "**/evals/results/**",
        "**/.local/**",
        "**/.promptfoo/**",
      ],
    },
  },
  preview: { cors: false },
  lint: {
    plugins: ["typescript", "react", "unicorn", "oxc", "import", "jsx-a11y", "vitest", "promise"],
    categories: { correctness: "error", suspicious: "error", perf: "error" },
    options: { typeAware: true, typeCheck: true },
    rules: {
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": "error",
      // Check hooks, not React Compiler eligibility.
      "react/refs": "off",
      "react/set-state-in-effect": "off",
      "react/immutability": "off",
      "react/react-in-jsx-scope": "off",
      "eslint/no-await-in-loop": "off",
      "typescript/consistent-return": "off",
      "react/exhaustive-effect-dependencies": "off",
      "react/no-array-index-key": "off",
      "unicorn/consistent-function-scoping": "off",
      "jsx-a11y/prefer-tag-over-role": "off",
      "jsx-a11y/no-noninteractive-element-interactions": "off",
      "jsx-a11y/click-events-have-key-events": "off",
      "jsx-a11y/no-noninteractive-tabindex": "off",
      "jsx-a11y/role-supports-aria-props": "off",
      "import/no-unassigned-import": "off",
      "unicorn/prefer-add-event-listener": "off",
      "unicorn/require-post-message-target-origin": "off",
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: true },
      ],
      "eslint/no-shadow": ["error", { ignoreOnInitialization: true }],
      "import/no-cycle": "error",
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
      "vitest/valid-title": "off",
      "vitest/require-to-throw-message": "off",
      "vitest/require-mock-type-parameters": "off",
      "eslint/max-lines": ["error", { max: 500, skipBlankLines: true }],
    },
    overrides: [
      {
        files: ["**/*.test.ts", "screens/**", "evals/**"],
        rules: {
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-return": "off",
          "typescript/no-unsafe-type-assertion": "off",
          "eslint/max-lines": "off",
        },
      },
    ],
  },
});
