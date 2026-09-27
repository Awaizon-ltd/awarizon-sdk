<div align="center">
  <h1>Awarizon Web3 SDK</h1>
  <p><strong>Production-grade EVM SDK — contracts, wallets, auth, and UI in one coherent toolkit</strong></p>
  <p>
    <a href="https://www.npmjs.com/package/@awarizon/web3"><img src="https://img.shields.io/npm/v/@awarizon/web3.svg?label=%40awarizon%2Fweb3" alt="@awarizon/web3" /></a>
    <a href="https://www.npmjs.com/package/@awarizon/react"><img src="https://img.shields.io/npm/v/@awarizon/react.svg?label=%40awarizon%2Freact" alt="@awarizon/react" /></a>
    <a href="https://www.npmjs.com/package/@awarizon/auth"><img src="https://img.shields.io/npm/v/@awarizon/auth.svg?label=%40awarizon%2Fauth" alt="@awarizon/auth" /></a>
    <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT" />
    <img src="https://img.shields.io/badge/viem-powered-purple" alt="viem" />
    <img src="https://img.shields.io/badge/TypeScript-5.5+-blue" alt="TypeScript" />
  </p>
  <p>
    <a href="https://awarizon.com/docs">Documentation</a> ·
    <a href="https://awarizon.com/docs/quickstart">Quickstart</a> ·
    <a href="https://awarizon.com/dashboard">Dashboard</a>
  </p>
</div>

---

Awarizon Web3 is a complete EVM abstraction layer built on [viem](https://viem.sh). It removes every piece of boilerplate traditionally needed to interact with smart contracts, manage wallets, connect browser extensions, verify identities, and build wallet UIs — all from a single, coherent SDK.

```ts
import { AwarizonWeb3 } from "@awarizon/web3"

const awarizon = new AwarizonWeb3({ chain: "base" })

// Connect any browser wallet in one line
await awarizon.connectEIP1193Provider(window.ethereum)

// Every ABI function becomes a method — no ethers.Contract, no encoding
const staking = await awarizon.contract({ address: "0x...", abi })
await staking.stake(parseEther("10"))
const balance = await staking.getStaked(awarizon.wallet.address())
staking.on("Staked", (log) => console.log("New stake:", log))
```

---

## Table of Contents

- [Packages](#packages)
- [Quick Start](#quick-start)
- [Architecture](#architecture)
- [Installation](#installation)
- [Initialization](#initialization)
- [Internal Wallet](#internal-wallet)
- [Import Existing Wallet](#import-existing-wallet)
- [External Signer Connection](#external-signer-connection)
- [EIP-1193 Provider Connection](#eip-1193-provider-connection)
- [WalletConnect Integration](#walletconnect-integration)
- [Live Wallet & Chain Tracking](#live-wallet--chain-tracking)
- [wagmi Integration](#wagmi-integration)
- [Contract Interaction](#contract-interaction)
- [Event Listening](#event-listening)
- [Gas Estimation](#gas-estimation)
- [Chain Switching](#chain-switching)
- [React Integration](#react-integration)
  - [Provider setup](#1-provider-setup)
  - [ConnectButton](#2-connectbutton--built-in-wallet-ui)
  - [useWallet](#3-usewallet)
  - [useReadContract](#4-usereadcontract)
  - [useWriteContract](#5-usewritecontract)
  - [useNativeBalance](#6-usenativebalance)
  - [useChain](#7-usechain)
  - [Chain icons](#8-chain-icons)
- [Sign-In with Ethereum (SIWE)](#sign-in-with-ethereum-siwe)
  - [React hook — useSiwe](#react-hook--usesiwe)
  - [Server-side verification](#server-side-verification)
  - [Standalone auth class](#standalone-auth-class)
- [React Native Integration](#react-native-integration)
- [CLI Usage](#cli-usage)
- [Error Handling](#error-handling)
- [Supported Chains](#supported-chains)
- [Monorepo Structure](#monorepo-structure)
- [Publishing Guide](#publishing-guide)
- [Contributing](#contributing)

---

## Packages

Every package lives in its own folder under [`packages/`](packages), with its own README covering install, usage, API and errors.

| Package | Version | Description | Docs |
|---|---|---|---|
| [`@awarizon/web3`](packages/core) | 1.5.1 | Main SDK: contracts, wallets, tokens, prices, chains | [README](packages/core/README.md) |
| [`@awarizon/react`](packages/react) | 2.1.1 | Hooks, provider, ConnectButton, modals | [README](packages/react/README.md) |
| [`@awarizon/react-native`](packages/react-native) | 1.3.1 | Expo / React Native hooks + secure key storage | [README](packages/react-native/README.md) |
| [`@awarizon/auth`](packages/auth) | 1.0.2 | Sign-In with Ethereum (EIP-4361) | [README](packages/auth/README.md) |
| [`@awarizon/swap`](packages/swap) | 0.1.0 | Multichain + cross-chain swaps (0x, Jupiter, LI.FI) | [README](packages/swap/README.md) |
| [`@awarizon/swap-widget`](packages/swap-widget) | 0.1.1 | Drop-in React swap widget | [README](packages/swap-widget/README.md) |
| [`@awarizon/cli`](packages/cli) | 1.1.3 | Typed client + hook generator, offline wallet tools | [README](packages/cli/README.md) |
| [`create-awarizon-app`](packages/create-app) | 1.0.14 | Project scaffolder (Next.js, Vite, Expo) | [README](packages/create-app/README.md) |
| [`@awarizon/abi-engine`](packages/abi-engine) | 1.0.3 | ABI parser + method generator | [README](packages/abi-engine/README.md) |
| [`@awarizon/wallet-engine`](packages/wallet-engine) | 1.2.1 | Internal + external wallet management | [README](packages/wallet-engine/README.md) |
| [`@awarizon/tx-engine`](packages/tx-engine) | 1.1.3 | Simulate → send → receipt lifecycle | [README](packages/tx-engine/README.md) |

---

## Quick Start

The fastest way to start a new project:

```bash
npx create-awarizon-app my-app
```

Choose from:
- **Next.js** (TypeScript or JavaScript)
- **React + Vite** (TypeScript or JavaScript)
- **Expo** (React Native, TypeScript or JavaScript)

This scaffolds a complete project with `AwarizonProvider`, `<ConnectButton />`, a live contract read demo, and all environment variables pre-configured.

---

## Architecture

```
@awarizon/web3 (core)
├── @awarizon/abi-engine     — ABI parsing, function classification, method generation
├── @awarizon/wallet-engine  — Internal wallets, external signer injection, live event tracking
└── @awarizon/tx-engine      — Simulate → broadcast → receipt lifecycle

@awarizon/auth               — Sign-In with Ethereum (EIP-4361), SIWE message builder + verifier
@awarizon/react              — React hooks, AwarizonProvider, ConnectButton, ConnectModal, AccountModal
@awarizon/react-native       — Expo / RN hooks + secure key storage
@awarizon/cli                — Code generator: typed contract clients + React hooks
create-awarizon-app          — Project scaffolder
```

Every call goes through:
1. `parseABI` → classify read / write / payable / events
2. **Read** → `publicClient.readContract` (no signer needed)
3. **Write** → `simulateContract` → `writeContract` → `waitForTransactionReceipt`

---

## Installation

```bash
# Core SDK (required)
npm install @awarizon/web3 viem

# React hooks + UI (web apps)
npm install @awarizon/react

# Sign-In with Ethereum
npm install @awarizon/auth

# React Native / Expo
npm install @awarizon/react-native

# CLI code generator (dev)
npm install -D @awarizon/cli
```

---

## Initialization

```ts
import { AwarizonWeb3 } from "@awarizon/web3"

// Chain alias
const awarizon = new AwarizonWeb3({ chain: "base" })

// viem Chain object
import { polygon } from "viem/chains"
const awarizon = new AwarizonWeb3({ chain: polygon })

// Custom RPC
const awarizon = new AwarizonWeb3({
  chain: "arbitrum",
  rpcUrl: "https://arb-mainnet.g.alchemy.com/v2/YOUR_KEY",
})

// With WalletConnect project ID (enables connectWalletConnect())
const awarizon = new AwarizonWeb3({
  chain: "base",
  walletConnectProjectId: "YOUR_WC_PROJECT_ID",
})

// Pre-connected external signer
const awarizon = new AwarizonWeb3({
  chain: "base",
  signer: walletClient, // any viem WalletClient
})
```

---

## Internal Wallet

```ts
const awarizon = new AwarizonWeb3({ chain: "base" })

// Generate a fresh wallet
const { address, privateKey } = await awarizon.wallet.create()

// Current address
awarizon.wallet.address()

// viem WalletClient
awarizon.wallet.getSigner()

// Check connection
awarizon.isConnected // true
```

---

## Import Existing Wallet

```ts
// From a 12 or 24-word BIP-39 mnemonic
const { address } = await awarizon.wallet.importMnemonic(
  "abandon abandon abandon … junk"
)

// From a private key
const { address } = await awarizon.wallet.importPrivateKey(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
)
```

---

## External Signer Connection

```ts
// At construction time
const awarizon = new AwarizonWeb3({ chain: "base", signer: myWalletClient })

// At runtime
awarizon.connectWallet(myWalletClient, { name: "MetaMask" })

// Disconnect (falls back to internal wallet if one is loaded)
awarizon.disconnectWallet()
```

---

## EIP-1193 Provider Connection

Connect directly from any EIP-1193 provider (browser extension, injected wallet) without needing wagmi or any wrapper library. The SDK handles `eth_requestAccounts` internally and automatically tracks account and chain changes.

```ts
// Connect MetaMask / Rabby / Brave Wallet / any injected provider
await awarizon.connectEIP1193Provider(window.ethereum, {
  name: "MetaMask",
})

// The wallet is now active — all contract writes use it
const { hash } = await token.transfer("0x...", 100n)
```

When the user switches accounts or chains in their wallet app, the SDK updates automatically — no polling, no manual refresh needed. See [Live Wallet & Chain Tracking](#live-wallet--chain-tracking).

---

## WalletConnect Integration

WalletConnect v2 is built into the SDK. Pass `walletConnectProjectId` at init and call `connectWalletConnect()`. No separate `@walletconnect/ethereum-provider` install required.

```ts
const awarizon = new AwarizonWeb3({
  chain: "base",
  walletConnectProjectId: "YOUR_WC_PROJECT_ID", // free at cloud.walletconnect.com
})

// Renders WalletConnect's built-in QR modal
await awarizon.connectWalletConnect()

// — OR — supply your own QR display (used by <ConnectButton /> internally)
await awarizon.connectWalletConnect({
  onDisplayUri: (uri) => {
    // uri is the wc:// string — render it as a QR code
    showQrModal(uri)
  },
})
```

> **Tip:** If you're using `<ConnectButton />` from `@awarizon/react`, WalletConnect is handled automatically — you just need to set `walletConnectProjectId` on `<AwarizonProvider>`.

---

## Live Wallet & Chain Tracking

When connected via `connectEIP1193Provider` or `connectWalletConnect`, the SDK subscribes to the provider's events automatically. You don't need to write any listener code.

| Provider event | SDK response |
|---|---|
| `accountsChanged` (new account) | Rebuilds the wallet client with the new account, fires `onWalletChange` |
| `accountsChanged` (empty — locked) | Calls `disconnectExternal()`, fires `onWalletChange` |
| `chainChanged` | Fires `onChainChange` |
| `disconnect` | Calls `disconnectExternal()`, fires `onWalletChange` |

Subscribe manually if needed:

```ts
// Fires whenever address changes (connect, disconnect, account switch)
const unsub = awarizon.wallet.onWalletChange(({ address, type }) => {
  console.log("wallet:", address, type) // type: "internal" | "external" | "none"
})

// Fires whenever the external wallet switches chains
const unsub2 = awarizon.wallet.onChainChange(({ chainId }) => {
  console.log("chain changed to:", chainId)
})

unsub()  // stop listening
unsub2()
```

In React, all of this is automatic via `useWallet` — see [React Integration](#react-integration).

---

## wagmi Integration

```ts
import { useWalletClient } from "wagmi"
import { AwarizonWeb3 } from "@awarizon/web3"

function useAwarizonWithWagmi() {
  const { data: walletClient } = useWalletClient()
  const awarizon = useMemo(() => new AwarizonWeb3({ chain: "base" }), [])

  useEffect(() => {
    if (walletClient) awarizon.connectWallet(walletClient)
    else awarizon.disconnectWallet()
  }, [walletClient, awarizon])

  return awarizon
}
```

Or use `useWagmiSync()` from `@awarizon/react` for automatic two-way sync.

---

## Contract Interaction

```ts
const token = await awarizon.contract({
  address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  abi: ERC20_ABI,
})

// Read
const balance = await token.balanceOf("0x...")
const supply  = await token.totalSupply()

// Write
const { hash, receipt } = await token.transfer("0x...", 100_000n)
console.log("tx:", hash, "block:", receipt.blockNumber)

// Payable — pass value in the call options
const weth = await awarizon.contract({ address: "0x...", abi: wethAbi })
await weth.deposit({ value: parseEther("0.1") })
```

---

## Event Listening

```ts
// Returns an unsubscribe function
const unsub = token.on("Transfer", (log) => {
  console.log("Transfer:", log)
})

unsub() // stop listening

// Multiple events
staking.on("Staked",    (log) => console.log("Staked:", log))
staking.on("Withdrawn", (log) => console.log("Withdrawn:", log))
```

---

## Gas Estimation

```ts
const gas = await token.estimateGas("transfer", "0x...", 100n)
console.log("Gas units:", gas) // bigint
```

---

## Chain Switching

```ts
await awarizon.switchChain("polygon")
await awarizon.switchChain("arbitrum")

import { optimism } from "viem/chains"
await awarizon.switchChain(optimism)

console.log(awarizon.chain.name) // "Optimism"
console.log(awarizon.chainId)    // 10
```

---

## React Integration

### 1. Provider setup

```tsx
// Simple — pass chain and optional config directly
import { AwarizonProvider } from "@awarizon/react"

export default function RootLayout({ children }) {
  return (
    <AwarizonProvider
      chain="base"
      apiKey={process.env.NEXT_PUBLIC_AWARIZON_API_KEY}
      walletConnectProjectId={process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID}
    >
      {children}
    </AwarizonProvider>
  )
}
```

```tsx
// Advanced — pass a pre-configured SDK instance
import { AwarizonWeb3 } from "@awarizon/web3"
import { AwarizonProvider } from "@awarizon/react"

const sdk = new AwarizonWeb3({ chain: "base", walletConnectProjectId: "..." })

function App() {
  return <AwarizonProvider awarizon={sdk}><YourApp /></AwarizonProvider>
}
```

---

### 2. ConnectButton — Built-in wallet UI

Drop in a fully functional connect / account button with zero configuration. It detects the injected browser wallet (MetaMask, Rabby, Brave, Coinbase Wallet, Phantom), shows a WalletConnect QR code if `walletConnectProjectId` is set, and renders an account popup when connected.

```tsx
import { ConnectButton } from "@awarizon/react"

// Zero-config — renders with default purple styling
<ConnectButton />

// Custom label
<ConnectButton label="Sign In" />

// Tailwind / className
<ConnectButton className="rounded-full bg-indigo-600 px-5 py-2 text-white text-sm font-medium" />

// Inline style
<ConnectButton style={{ borderRadius: 8, background: "#7c3aed" }} />

// Full render prop — you control the entire UI
<ConnectButton>
  {({ isConnected, address, connect, disconnect, isConnecting }) =>
    isConnected ? (
      <button onClick={disconnect}>{address?.slice(0, 6)}…{address?.slice(-4)}</button>
    ) : (
      <button onClick={connect} disabled={isConnecting}>
        {isConnecting ? "Connecting…" : "Connect Wallet"}
      </button>
    )
  }
</ConnectButton>
```

**Connected state popup** (rendered automatically when the address button is clicked) shows:
- Active chain logo + name
- Wallet address with one-click copy
- Live native token balance (updates every 15s)
- Disconnect button

You can also use `ConnectModal` and `AccountModal` standalone if you need to compose your own flow:

```tsx
import { ConnectModal, AccountModal } from "@awarizon/react"

// Full-screen wallet selection modal
<ConnectModal onClose={() => setOpen(false)} />

// Mini account popup (position it relative to your own button)
<AccountModal
  address={address}
  chainId={chainId}
  onClose={closePopup}
  onDisconnect={handleDisconnect}
/>
```

---

### 3. useWallet

```tsx
import { useWallet } from "@awarizon/react"

function WalletStatus() {
  const {
    address,          // Address | null
    isConnected,      // boolean
    isLoading,        // true during connect/create operations
    chainId,          // number | null — current chain of the external wallet
    isChainMismatch,  // true when wallet is on a different chain than the SDK
    connectorInfo,    // { type: "external" | "internal" | "none", name?, icon? }
    create,           // () => Promise<CreatedWallet>
    importMnemonic,   // (mnemonic: string) => Promise<void>
    importPrivateKey, // (key: Hex) => Promise<void>
    disconnect,       // () => void
    signMessage,      // (msg: string) => Promise<Hex>
  } = useWallet()

  if (isChainMismatch) return <p>Wrong network — switch to the correct chain</p>
  if (!isConnected)    return <button onClick={create}>Create Wallet</button>

  return (
    <div>
      <p>Connected via {connectorInfo.name ?? connectorInfo.type}</p>
      <p>{address}</p>
    </div>
  )
}
```

`useWallet` automatically reacts to account switches, chain changes, and disconnects — no setup needed.

---

### 4. useReadContract

```tsx
import { useReadContract } from "@awarizon/react"

const { data: balance, isLoading } = useReadContract({
  address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  abi: ERC20_ABI,
  method: "balanceOf",
  args: [userAddress],
  pollingInterval: 5000, // re-fetch every 5s
})
```

---

### 5. useWriteContract

```tsx
import { useWriteContract } from "@awarizon/react"

const { write, isLoading, isSuccess, result } = useWriteContract({
  address: STAKING_ADDRESS,
  abi: STAKING_ABI,
  method: "stake",
})

<button onClick={() => write(amount)} disabled={isLoading}>
  {isLoading ? "Staking…" : "Stake"}
</button>
{isSuccess && <p>Tx: {result?.hash}</p>}
```

---

### 6. useNativeBalance

```tsx
import { useNativeBalance } from "@awarizon/react"

const { formatted, isLoading } = useNativeBalance(address, 12_000)
// formatted === "1.2345" (ETH / BNB / MATIC etc.)
```

---

### 7. useChain

```tsx
import { useChain } from "@awarizon/react"

const { chain, chainId, switchChain, isSwitching } = useChain()

<select value={chain.name} onChange={(e) => switchChain(e.target.value)} disabled={isSwitching}>
  <option value="base">Base</option>
  <option value="polygon">Polygon</option>
  <option value="arbitrum">Arbitrum</option>
</select>
```

---

### 8. Chain icons

```ts
import { getChainIcon, getChainName, getChainNativeSymbol } from "@awarizon/react"

getChainIcon(8453)          // "https://awarizon.com/base.png"
getChainName(8453)          // "Base"
getChainNativeSymbol(137)   // "POL"
```

Supported: Ethereum, BNB Chain, Polygon, Arbitrum, Optimism, Avalanche, Base, Ronin, Sonic, ZetaChain, Berachain, ApeChain, HyperLiquid — icons hosted at `awarizon.com`.

---

## Sign-In with Ethereum (SIWE)

`@awarizon/auth` implements [EIP-4361](https://eips.ethereum.org/EIPS/eip-4361) — a standard for wallet-based authentication that replaces passwords with cryptographic signatures.

### React hook — useSiwe

```tsx
import { useSiwe } from "@awarizon/react"

function LoginButton() {
  const { signIn, signOut, session, isLoading, error } = useSiwe({
    domain: "myapp.com",
    uri:    "https://myapp.com",

    // Optional: fetch a server nonce (prevents replay attacks)
    getServerNonce: async () => {
      const res = await fetch("/api/auth/nonce")
      return (await res.json()).nonce
    },

    // Optional: send to your backend for verification + session creation
    // Whatever you return here is stored in session.serverData
    onVerify: async ({ message, signature }) => {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, signature }),
      })
      return await res.json() // { userId, token, ... } → stored in session.serverData
    },

    onSignOut: async () => {
      await fetch("/api/auth/signout", { method: "POST" })
    },
  })

  if (session) {
    return (
      <div>
        <p>Signed in as {session.address}</p>
        <button onClick={signOut}>Sign Out</button>
      </div>
    )
  }

  return (
    <button onClick={signIn} disabled={isLoading}>
      {isLoading ? "Signing…" : "Sign In with Ethereum"}
    </button>
  )
}
```

> `onVerify` is the authoritative path — if it throws, the session is never set. The `session.serverData` field carries whatever your server returns (JWT, userId, roles, etc.).

### Server-side verification

**Next.js App Router**

```ts
// app/api/auth/nonce/route.ts
import { generateNonce } from "@awarizon/auth"
import { cookies } from "next/headers"

export async function GET() {
  const nonce = generateNonce()
  cookies().set("siwe_nonce", nonce, { httpOnly: true, sameSite: "strict" })
  return Response.json({ nonce })
}

// app/api/auth/verify/route.ts
import { verifySiweSignature } from "@awarizon/auth"
import { cookies } from "next/headers"

export async function POST(req: Request) {
  const { message, signature } = await req.json()
  const nonce = cookies().get("siwe_nonce")?.value

  try {
    const result = await verifySiweSignature({
      message,
      signature,
      options: { nonce, domain: "myapp.com" },
    })
    // result.address — verified wallet address
    // Create a session, issue a JWT, etc.
    return Response.json({ success: true, address: result.address })
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 401 })
  }
}
```

**Express**

```ts
import { verifySiweSignature } from "@awarizon/auth"

app.post("/api/auth/verify", async (req, res) => {
  const { message, signature } = req.body
  try {
    const result = await verifySiweSignature({
      message,
      signature,
      options: { nonce: req.session.nonce, domain: "myapp.com" },
    })
    req.session.address = result.address
    res.json({ success: true })
  } catch {
    res.status(401).json({ error: "Invalid signature" })
  }
})
```

### Standalone auth class

Use `AwarizonAuth` directly without React (Node.js backend, scripts, etc.):

```ts
import { AwarizonAuth, generateNonce, SiweMessage, verifySiweSignature } from "@awarizon/auth"

// Build and sign a SIWE message
const auth = new AwarizonAuth(awarizonInstance, {
  domain: "myapp.com",
  uri:    "https://myapp.com",
})

const { message, signature } = await auth.signIn({ nonce: generateNonce() })

// Verify (client or server — pure ECDSA, no network call)
const session = await auth.verify({ message, signature })
console.log(session.address) // verified 0x...

// Check if a stored session is still valid
auth.isValid(session)   // boolean
auth.isExpired(session) // boolean

// Build a SIWE message manually
const msg = new SiweMessage({
  domain:  "myapp.com",
  address: "0x...",
  uri:     "https://myapp.com",
  chainId: 8453,
  nonce:   generateNonce(),
})
console.log(msg.prepare()) // EIP-4361 formatted string
```

---

## React Native Integration

```tsx
import * as ExpoSecureStore from "expo-secure-store"
import { createSecureStorage, useRNWallet } from "@awarizon/react-native"
import { AwarizonWeb3 } from "@awarizon/web3"

const awarizon = new AwarizonWeb3({ chain: "base" })
const storage  = createSecureStorage(ExpoSecureStore)

function WalletScreen() {
  const { address, isConnected, isLoading, create, importMnemonic } = useRNWallet({
    awarizon,
    storage,
    walletId:    "user-wallet",
    autoRestore: true, // restore from secure storage on mount
  })

  if (!isConnected) return <Button title="Create Wallet" onPress={create} />
  return <Text>Address: {address}</Text>
}
```

> Keys are stored in the OS keychain via Expo SecureStore — never in AsyncStorage or plain text.

---

## CLI Usage

### Generate a typed contract client

```bash
npx @awarizon/cli generate \
  --abi ./abis/StakingPool.json \
  --name StakingPool \
  --address 0xYourContractAddress \
  --out ./src/contracts
```

Generates:
- `StakingPoolClient.ts` — typed class with one method per ABI function
- `useStakingPool.ts` — one React hook per method (`useReadGetStaked`, `useWriteStake`, …)

### Use the generated client

```ts
import { StakingPoolClient } from "./contracts/StakingPoolClient"

const staking = await StakingPoolClient.create(awarizon)
await staking.stake(parseEther("10"))
const staked = await staking.getStaked(userAddress)
```

### Use the generated React hooks

```tsx
import { useReadGetStaked, useWriteStake } from "./contracts/useStakingPool"

const { data: staked }          = useReadGetStaked(userAddress)
const { write: stake, isLoading } = useWriteStake()

<button onClick={() => stake(parseEther("10"))} disabled={isLoading}>
  Stake 10 ETH
</button>
```

### CLI reference

```bash
awarizon generate --help
awarizon info        # print version and supported chains
```

---

## Error Handling

```ts
import {
  WalletNotConnectedError,  // No wallet connected
  InvalidABIError,          // ABI is malformed or empty
  InvalidMnemonicError,     // Bad mnemonic phrase
  InvalidPrivateKeyError,   // Bad private key
  ContractExecutionError,   // Contract call failed
  SimulationError,          // Transaction simulation reverted
  GasEstimationError,       // Gas estimation failed
  NetworkMismatchError,     // Wrong chain
  ProviderError,            // RPC connectivity issue
  UnsupportedChainError,    // Unknown chain identifier
} from "@awarizon/web3"

try {
  await staking.stake(100n)
} catch (err) {
  if (err instanceof SimulationError) {
    // Reverted before broadcast — likely a logic error (insufficient balance etc.)
    console.error("Simulation failed:", err.message)
  } else if (err instanceof WalletNotConnectedError) {
    // Prompt user to connect
  } else if (err instanceof ContractExecutionError) {
    console.error("On-chain failure:", err.message, "function:", err.functionName)
  }
}
```

---

## Supported Chains

| Alias | Chain |
|---|---|
| `mainnet`, `ethereum`, `eth` | Ethereum Mainnet |
| `base`, `base-mainnet` | Base |
| `base-sepolia` | Base Sepolia |
| `polygon`, `matic` | Polygon |
| `arbitrum`, `arbitrum-one` | Arbitrum One |
| `optimism`, `op` | Optimism |
| `bsc`, `bnb` | BNB Smart Chain |
| `avalanche`, `avax` | Avalanche C-Chain |
| `sepolia` | Ethereum Sepolia |
| `linea` | Linea |
| `scroll` | Scroll |
| `zora` | Zora |
| `mantle` | Mantle |
| `celo` | Celo |
| `gnosis`, `xdai` | Gnosis |

Pass any `viem` chain object for unlisted chains:

```ts
import { fantom } from "viem/chains"
const awarizon = new AwarizonWeb3({ chain: fantom })
```

---

## Monorepo Structure

```
awarizon-sdk/
├── packages/
│   ├── core/           @awarizon/web3          — main SDK: contracts, wallets, tokens, prices, chains
│   ├── react/          @awarizon/react         — hooks, provider, ConnectButton, modals
│   ├── react-native/   @awarizon/react-native  — Expo / React Native hooks + secure key storage
│   ├── auth/           @awarizon/auth          — Sign-In with Ethereum (EIP-4361)
│   ├── swap/           @awarizon/swap          — multichain + cross-chain swaps (0x, Jupiter, LI.FI)
│   ├── swap-widget/    @awarizon/swap-widget   — drop-in React swap widget
│   ├── cli/            @awarizon/cli           — typed client + hook generator, offline wallet tools
│   ├── create-app/     create-awarizon-app     — project scaffolder (Next.js, Vite, Expo)
│   ├── abi-engine/     @awarizon/abi-engine    — ABI parser + method generator
│   ├── wallet-engine/  @awarizon/wallet-engine — internal + external wallet management
│   └── tx-engine/      @awarizon/tx-engine     — simulate → send → receipt lifecycle
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

```bash
pnpm install
pnpm build       # build every package
pnpm test        # run every package's tests
```

---

## Publishing Guide

### Publish order

Always publish in dependency order:

```bash
# 1. Internal engines (no cross-package deps)
cd packages/abi-engine    && npm publish --access public
cd packages/wallet-engine && npm publish --access public
cd packages/tx-engine     && npm publish --access public

# 2. Core SDK
cd packages/core          && npm publish --access public

# 3. Auth (depends on viem only)
cd packages/auth          && npm publish --access public

# 4. React (depends on @awarizon/web3 + @awarizon/auth)
cd packages/react         && npm publish --access public

# 5. React Native
cd packages/react-native  && npm publish --access public

# 6. CLI
cd packages/cli           && npm publish --access public

# 7. Scaffolder
cd packages/create-app    && npm publish --access public

# 8. Swap SDK, then its widget (depends on @awarizon/swap)
cd packages/swap          && npm publish --access public
cd packages/swap-widget   && npm publish --access public
```

### Build all

```bash
pnpm build
```

---

## Production Deployment

1. **Never expose private keys client-side.** Use internal wallets only for server-side or native-app flows. For web dApps, use external signers (MetaMask, WalletConnect, wagmi).

2. **Always simulate before broadcasting.** The SDK does this automatically — if `simulateContract` reverts, the transaction is never sent, saving users gas.

3. **Custom RPC for reliability.** Use a dedicated Alchemy / Infura / QuickNode endpoint in production:
   ```ts
   new AwarizonWeb3({ chain: "base", rpcUrl: process.env.BASE_RPC_URL })
   ```

4. **Handle simulation failures separately.** `SimulationError` means the contract would revert (logic error, insufficient balance). `ContractExecutionError` means it reverted on-chain after broadcast.

5. **Mobile key storage.** Always pass a `SecureStorageAdapter` to `useRNWallet`. Never store keys in `AsyncStorage`.

6. **SIWE nonces.** Always generate nonces server-side and bind them to the user's session to prevent replay attacks.

---

## Contributing

```bash
git clone https://github.com/awarizon/web3
cd awarizon-sdk

pnpm install
pnpm build
pnpm test
```

---

## License

MIT © Awarizon · [awarizon.com](https://awarizon.com)
