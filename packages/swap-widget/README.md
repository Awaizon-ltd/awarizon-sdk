# @awarizon/swap-widget

Drop-in React swap + bridge widget for EVM chains and Solana, built on [`@awarizon/swap`](../swap).

```bash
pnpm add @awarizon/swap-widget @solana/web3.js
```

```tsx
import { SwapWidget } from "@awarizon/swap-widget"

<SwapWidget
  config={{ integrator: "my-app", zeroEx: { baseUrl: "/api/swap/0x" } }}
  evmProvider={window.ethereum}          // any EIP-1193 provider
  solanaWallet={wallet}                  // @solana/wallet-adapter wallet, window.solana, …
  onConnectWallet={(type) => openModal(type)}   // "evm" | "svm"
  defaultFromChainId={8453}
  defaultToChainId={501000101}
  defaultFromToken="USDC"
  defaultToToken="SOL"
  theme="auto"                           // "light" | "dark" | "auto"
  accentColor="#6d5efc"
  onSwapComplete={(result) => console.log(result.txLink)}
/>
```

With wagmi, pass `evmSigner={evmSignerFromViem(walletClient)}` and `evmAddress={address}` instead of `evmProvider`.

What it does:
- Chain + token picker built from the hosted list, with search. Users can paste any address to use an
  unlisted token after a warning, and it is remembered for next time.
- Debounced quotes from every capable provider, refreshed every 20s, with route details (minimum
  received, price impact, network fee, ETA, bridge/DEX hops) and alternative routes to pick from.
- Balances with a Max button that leaves room for gas.
- Slippage settings, step-by-step status for approve → sign → confirm → bridge, and explorer links.
- Scoped CSS (no Tailwind needed), themeable with CSS variables such as `--awz-accent` and `--awz-radius`.

For a custom UI, `useSwap({ client, signers, evmAddress, solanaAddress })` exposes the same state machine
without the view.
