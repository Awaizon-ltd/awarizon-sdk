import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AwarizonWeb3 } from '@awarizon/web3'
import { AwarizonProvider } from '@awarizon/react'
import App from './App'
import './index.css'

// ── Multichain SDK instance ──────────────────────────────────────────────────
// `chains` accepts any supported network name — IDE autocompletes as you type.
// First chain is the default; users can switch between all of them in the UI.
//
// Supported names: "base" | "ethereum" | "polygon" | "arbitrum" | "optimism"
//                  "bsc"  | "avalanche" | "sepolia" | "base-sepolia" | ...
//
// Single chain: chain: 'base'
const awarizon = new AwarizonWeb3({
  chains: ['base', 'ethereum', 'polygon'],
  apiKey: import.meta.env.VITE_AWARIZON_API_KEY,
  walletConnectProjectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID,
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AwarizonProvider awarizon={awarizon}>
      <App />
    </AwarizonProvider>
  </StrictMode>,
)
