# @awarizon/swap

Multichain + cross-chain swaps behind one API.

| Route | Providers queried (in parallel, best output wins) |
|---|---|
| Same-chain EVM | **0x** Swap API v2 + **LI.FI** |
| Same-chain Solana | **Jupiter** + **LI.FI** |
| Cross-chain (EVM ↔ EVM, EVM ↔ Solana) | **LI.FI** |

Tokens and chains come from the [hosted Awarizon swap list](../../token-lists), loaded at runtime,
so new assets ship without an SDK update. Any token can also be used by address, and its metadata
is read on-chain.

For the drop-in React UI, see [`@awarizon/swap-widget`](../swap-widget).

```bash
pnpm add @awarizon/swap
pnpm add @solana/web3.js   # only if you execute Solana-origin swaps
```

## Quick start

```ts
import { SwapClient, evmSignerFromEip1193 } from "@awarizon/swap"

const swap = new SwapClient({
  integrator: "my-app",                 // LI.FI integrator id
  zeroEx: { baseUrl: "/api/swap/0x" },  // your proxy (keeps the 0x key server-side)
})

// Tokens by symbol or address; amount in base units
const { best, quotes, errors } = await swap.getQuotes({
  fromChainId: 8453,          // Base
  toChainId: 501000101,       // Solana
  fromToken: "USDC",
  toToken: "SOL",
  amount: "25000000",         // 25 USDC
  fromAddress: "0x…",         // optional for previews
  toAddress: "7xKX…",         // needed when chain types differ
  slippageBps: 50,
})

const result = await swap.execute(best!, {
  evm: evmSignerFromEip1193(window.ethereum),
  solana: window.solana,      // any wallet-adapter-shaped wallet
}, {
  onUpdate: (u) => console.log(u.stage, u.message, u.txLink),
})
```

`execute` switches the wallet's chain (adding it if needed), handles ERC-20 approval (exact amount by
default; this includes USDT's reset-to-zero rule), submits the transaction, waits for confirmation, and for
cross-chain routes polls LI.FI until funds arrive. Stages: `preparing → switching-chain → approving →
signing → submitted → confirming → bridging → done | failed`.

## Keep API keys off the client

```ts
// app/api/swap/[...path]/route.ts (Next.js)
import { createSwapProxy } from "@awarizon/swap/server"

const proxy = createSwapProxy({
  basePath: "/api/swap",
  zeroExApiKey: process.env.ZEROX_API_KEY,     // required for 0x
  lifiApiKey: process.env.LIFI_API_KEY,        // optional (higher rate limits)
  jupiterApiKey: process.env.JUPITER_API_KEY,  // optional (uses lite-api otherwise)
})
export const GET = proxy
export const POST = proxy
```

```ts
new SwapClient({
  zeroEx:  { baseUrl: "/api/swap/0x" },
  lifi:    { baseUrl: "/api/swap/lifi" },
  jupiter: { baseUrl: "/api/swap/jupiter" },
})
```

The proxy only forwards the quote, swap, status, and token endpoints it needs, so it can't be used as an open relay.
Without a 0x key or proxy, the client skips 0x and still routes EVM swaps through LI.FI.

## Asset list

```ts
await swap.assets.load()
swap.assets.chains()                      // enabled mainnet chains
swap.assets.tokens(8453)                  // list + user-imported tokens
await swap.assets.search("usdc", 8453)    // symbol/name, or a pasted address
await swap.assets.resolveToken(8453, "0x…")  // list → imports → on-chain lookup
swap.assets.importToken(token)            // persist a user import (localStorage)
```

Point at your own list with `assetListUrl` (an array for fallbacks), or pass `assetList` inline for tests/SSR.

## Fees

```ts
new SwapClient({
  integrator: "my-app",
  fee: {
    bps: 30,                          // 0.3%
    evmRecipient: "0xYourTreasury",   // 0x swaps
    solanaFeeAccount: "…",            // Jupiter referral token account
  },
})
```

LI.FI fees are collected under your `integrator` id and are configured in the LI.FI portal.

## Chain ids

Canonical ids are the EVM chain ids; Solana is `501000101`. Provider-specific ids (e.g. LI.FI's
`1151111081099710` for Solana) are mapped via the list's `providers` field.
