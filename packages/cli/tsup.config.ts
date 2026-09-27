import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  dts: false, splitting: false,
  clean: true, sourcemap: false,
  banner: { js: "#!/usr/bin/env node" },
  external: [
    "@clack/prompts",
    "@scure/bip39",
    "commander",
    "chalk",
    "ora",
    "fs-extra",
    "viem",
    "viem/accounts",
  ],
});
