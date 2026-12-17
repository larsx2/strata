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
    plugins: ["typescript", "react", "unicorn", "oxc"],
    options: { typeAware: true, typeCheck: true },
    rules: {
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": "error",
      // Check hooks, not React Compiler eligibility.
      "react/refs": "off",
      "react/set-state-in-effect": "off",
      "react/immutability": "off",
      "typescript/no-floating-promises": "error",
      "typescript/no-explicit-any": "error",
    },
  },
});
