import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true, splitting: true, treeshake: true,
  clean: true, sourcemap: true, jsx: "react-jsx",
  external: ["react", "react-native", "viem", "@awarizon/web3", "expo-secure-store"],
});
