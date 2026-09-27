import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true, splitting: true, treeshake: false,
  clean: true, sourcemap: true, jsx: "react-jsx",
  external: ["react", "react-dom", "viem", "@awarizon/swap", "@solana/web3.js"],
  banner: { js: '"use client";' },
});
