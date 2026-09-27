# @awarizon/react

React hooks, a provider and ready-made wallet UI for the Awarizon Web3 SDK.

It covers connecting wallets, reading and writing contracts, tokens, prices, NFTs and Sign-In with Ethereum. Reads are batched automatically, and a write can refresh the reads it affects.

## Install

```bash
npm install @awarizon/react @awarizon/web3 viem
```

Peer dependencies: `react` and `react-dom` 18 or later.

## Setup

```tsx
import { AwarizonProvider, ConnectButton } from "@awarizon/react"

export default function App() {
  return (
    <AwarizonProvider
      apiKey={process.env.NEXT_PUBLIC_AWARIZON_API_KEY!}
      chains={["base", "ethereum", "arbitrum"]}      // or chain="base"
      walletConnectProjectId="…"                     // optional; enables WalletConnect
      persistSession                                 // restore the wallet on reload
    >
      <ConnectButton />
    </AwarizonProvider>
  )
}
```

If you already have an `AwarizonWeb3` instance, pass it as `<AwarizonProvider awarizon={awarizon}>` instead of the inline options.

## Reading and writing contracts

Declare each contract once with `contract()`, then pass its methods to the hooks. You never repeat the address, ABI or method name.

```tsx
import { contract, useRead, useWrite } from "@awarizon/react"
import { ERC20_ABI } from "@awarizon/web3"
import { formatUnits } from "viem"

export const USDC = contract("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", ERC20_ABI)

function Balance({ user }: { user: `0x${string}` }) {
  const { data } = useRead(USDC.balanceOf(user), {
    enabled: !!user,
    refetchOnBlock: true,
    select: (raw) => formatUnits(raw as bigint, 6),
  })

  const { write, isPending } = useWrite(USDC.transfer, {
    invalidates: [{ address: USDC.transfer.address, method: "balanceOf" }],
    onSuccess: (tx) => console.log("confirmed", tx.hash),
  })

  return (
    <>
      <p>{data} USDC</p>
      <button disabled={isPending} onClick={() => write("0x…", 1_000_000n)}>Send 1 USDC</button>
    </>
  )
}
```

`write(...args)` takes the function arguments directly, and the hook also exposes `estimate`, `gasEstimate`, `isSuccess`, `result`, `error` and `reset`.

`useRead` calls made in the same render are combined into one multicall. `useWrite` simulates before sending and refreshes the reads listed in `invalidates` once the transaction confirms.

## Hooks

| Hook | Purpose |
|---|---|
| `useAwarizon` / `useSDK` | Access the SDK instance and context. |
| `useWallet` | Address, connection state, connector info, chain, and create/import/connect actions. |
| `useChain` | The active chain and `switchChain`. |
| `useRead` / `useWrite` | Contract reads and writes bound to `contract()` refs. |
| `useReadMulticall` | Several reads in one call. |
| `useContract` | A full contract instance from an address and ABI. |
| `useChainContract` | Picks the right address for the active chain from a `{ chainId: address }` map. |
| `useContractEvent` | Subscribe to a contract event. |
| `useContractExists` | Checks whether bytecode exists at an address. |
| `useRegistered` | Loads a contract registered with `awarizon.register()`. |
| `useToken` | Token info and balance, by symbol or address. |
| `useNativeBalance` | The connected wallet's native balance. |
| `useNFT` | ERC-721 / ERC-1155 metadata and ownership. |
| `usePrice` / `usePrices` | USD prices (Chainlink, falling back to CoinGecko). |
| `useApproval` | Checks and sets ERC-20 allowances. |
| `usePermit` | Signs an EIP-2612 permit. |
| `useTransactionStatus` | Tracks a transaction hash to confirmation. |
| `usePendingTransactions` | Every in-flight transaction from this session. |
| `useBlockNumber` | The current block number, live. |
| `useMintWindow` / `useMintProgress` | Mint phase timing and supply progress for NFT drops. |
| `useSiwe` | Sign-In with Ethereum via [`@awarizon/auth`](../auth). |
| `useWagmiSync` | Keeps the SDK in sync with an existing wagmi setup. |

## Components

| Component | Purpose |
|---|---|
| `<ConnectButton />` | A connect / account button. Accepts `label`, `className` and `style`, or a render function for fully custom UI. |
| `<ConnectModal />` | The wallet picker (injected wallets and WalletConnect QR). |
| `<AccountModal />` | Address, balance, chain switcher and disconnect. |
| `<TokenIcon />` / `<ChainIcon />` | Token and chain logos. |
| `<AwarizonDevTools />` | A development overlay showing SDK state and calls. |

## Utilities

`formatUnits`, `parseUnits`, `formatEther`, `parseEther`, `isAddress`, `shortenAddress`, `getExplorerUrl`, `formatTimestamp`, `formatTokenAmount`, plus chain metadata (`CHAIN_NAMES`, `CHAIN_ICONS`, `getChainName`, `getChainIcon`, `getChainNativeSymbol`, …).

## Sign-In with Ethereum

```tsx
const { isAuthenticated, signIn, signOut } = useSiwe({
  domain: "myapp.com",
  uri: "https://myapp.com",
  getNonce: () => fetch("/api/auth/nonce").then((r) => r.text()),
  onVerify: ({ message, signature }) =>
    fetch("/api/auth/verify", { method: "POST", body: JSON.stringify({ message, signature }) }),
})
```

For server-side verification, see [`@awarizon/auth`](../auth).

## Related packages

- [`@awarizon/web3`](../core): the core SDK
- [`@awarizon/react-native`](../react-native): the same hooks for Expo and React Native
- [`@awarizon/swap-widget`](../swap-widget): a drop-in swap UI

## License

MIT
