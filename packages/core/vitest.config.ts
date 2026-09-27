import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { globals: true, environment: "node" },
  resolve: {
    alias: {
      "@awarizon/abi-engine":    path.resolve(__dirname, "../abi-engine/src"),
      "@awarizon/wallet-engine": path.resolve(__dirname, "../wallet-engine/src"),
      "@awarizon/tx-engine":     path.resolve(__dirname, "../tx-engine/src"),
    },
  },
});
