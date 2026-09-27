import { AwarizonWeb3 } from '@awarizon/web3'
// ↑ SupportedChain type is also available:
// import { AwarizonWeb3, type SupportedChain } from '@awarizon/web3'

// ── Multichain SDK instance ────────────────────────────────────────────────────
//
// `chains` accepts any combination of supported network names — your IDE will
// autocomplete every valid option as you type.
//
// The first chain is the default on startup; users can switch between all of
// them via the built-in chain-switcher in <ConnectButton /> / <AccountModal />.
//
// Supported chain identifiers (a selection):
//   Mainnets:  "base" | "ethereum" | "polygon" | "arbitrum" | "optimism"
//              "bsc"  | "avalanche" | "linea"  | "scroll"  | "zora"
//   Testnets:  "base-sepolia" | "sepolia" | "arbitrum-sepolia" | "optimism-sepolia"
//              "polygon-amoy" | "bsc-testnet" | "avalanche-fuji" | "linea-sepolia"
//
// Single-chain (simpler):
//   chain: 'base'
//
export const awz = new AwarizonWeb3({
  chains: ['base', 'ethereum', 'polygon'],  // first = default
  apiKey: process.env.AWARIZON_API_KEY!,
  walletConnectProjectId: process.env.WALLETCONNECT_PROJECT_ID,
})
