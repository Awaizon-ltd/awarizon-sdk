import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { globals: true, environment: "jsdom" },
  resolve: {
    alias: {
      "@awarizon/web3":          path.resolve(__dirname, "../core/src"),
      "@awarizon/auth":          path.resolve(__dirname, "../auth/src"),
      "@awarizon/abi-engine":    path.resolve(__dirname, "../abi-engine/src"),
      "@awarizon/wallet-engine": path.resolve(__dirname, "../wallet-engine/src"),
      "@awarizon/tx-engine":     path.resolve(__dirname, "../tx-engine/src"),
    },
  },
});
