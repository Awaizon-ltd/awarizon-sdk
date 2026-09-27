import { AwarizonWeb3 } from '@awarizon/web3'

// ── Multichain SDK instance ────────────────────────────────────────────────────
//
// `chains` accepts supported network names. First chain = default.
// Users can switch between them via the built-in chain-switcher UI.
//
// Supported names (a selection):
//   Mainnets:  "base" | "ethereum" | "polygon" | "arbitrum" | "optimism"
//              "bsc"  | "avalanche" | "linea"  | "scroll"
//   Testnets:  "base-sepolia" | "sepolia" | "bsc-testnet" | "avalanche-fuji"
//
// Single-chain (simpler):
//   chain: 'base'
//
export const awz = new AwarizonWeb3({
  chains: ['base', 'ethereum', 'polygon'],
  apiKey: process.env.AWARIZON_API_KEY,
  walletConnectProjectId: process.env.WALLETCONNECT_PROJECT_ID,
})
