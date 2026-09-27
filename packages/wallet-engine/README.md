# @awarizon/wallet-engine

Wallet management for the Awarizon Web3 SDK. It handles two kinds of wallet behind one interface:

- **Internal wallets:** generated or imported from a BIP-39 mnemonic or a private key.
- **External wallets:** a viem `WalletClient` (wagmi, WalletConnect) or any EIP-1193 provider such as `window.ethereum`.

It also tracks account and chain changes live, handles chain switching and signs messages and typed data.

Most apps use this through `@awarizon/web3` (`awarizon.wallet`). Import it directly when you want wallet handling without the rest of the SDK.

## Install

```bash
npm install @awarizon/wallet-engine viem @scure/bip39
```

## Usage

```ts
import { WalletEngine } from "@awarizon/wallet-engine"
import { createPublicClient, http } from "viem"
import { base } from "viem/chains"

const publicClient = createPublicClient({ chain: base, transport: http() })
const wallet = new WalletEngine({ chain: base, publicClient })

// Internal wallet
const { address, mnemonic } = await wallet.create()
await wallet.importMnemonic("test test test … junk")
await wallet.importPrivateKey("0x…")

// Browser wallet
await wallet.connectEIP1193(window.ethereum, { name: "MetaMask" })

// Live tracking: both return an unsubscribe function
const offWallet = wallet.onWalletChange((e) => console.log("account", e))
const offChain  = wallet.onChainChange((e) => console.log("chain", e))

const sig = await wallet.signMessage("hello")
```

## Configuration

| Option | Type | Description |
|---|---|---|
| `chain` | `Chain` | The viem chain to start on. **Required.** |
| `publicClient` | `PublicClient` | Used for reads and chain checks. **Required.** |
| `rpcUrl` | `string` | Custom RPC for the internal wallet client. |
| `getTransport` | `(chain) => Transport` | Rebuilds clients after `switchChain`. Pass `getChainTransport` from `@awarizon/web3` for automatic RPC fallback. Defaults to `http(rpcUrl)`. |

## API

| Method | Description |
|---|---|
| `create()` | Generate a new wallet. Returns `{ address, mnemonic, derivationPath }` (MetaMask-compatible path). |
| `importMnemonic(phrase, …)` | Import from a BIP-39 phrase. |
| `importPrivateKey(key)` | Import from a `0x…` private key. |
| `connectExternal(walletClient, info?)` | Attach a viem `WalletClient`. |
| `connectEIP1193(provider, info?)` | Attach an EIP-1193 provider. |
| `disconnectExternal()` / `disconnect()` | Drop the external wallet / every wallet. |
| `switchChain(chain)` | Switch chains and rebuild clients. |
| `signMessage(msg)` / `signTypedData(params)` | EIP-191 / EIP-712 signing. |
| `getChainId()` / `isChainMismatch()` | Compare the wallet's chain with the configured one. |
| `onWalletChange(cb)` / `onChainChange(cb)` | Subscribe to changes. Each returns an unsubscribe function. |
| `address()`, `getChain()`, `getWalletClient()`, `getPublicClient()` | Current state. |
| `isConnected()`, `hasExternalWallet()`, `hasInternalWallet()`, `getConnectorInfo()` | Connection status. |

## Errors

| Error | Thrown when |
|---|---|
| `WalletNotConnectedError` | A signing call runs with no wallet attached. |
| `InvalidMnemonicError` | The phrase fails BIP-39 validation. |
| `InvalidPrivateKeyError` | The key isn't a valid 32-byte hex string. |
| `ChainSwitchError` | The wallet refused or failed a chain switch. |
| `ChainMismatchError` | The wallet is on a different chain from the SDK. |

## Security

Internal wallets keep key material in memory only. Persisting keys is up to you. On mobile, use the secure storage in [`@awarizon/react-native`](../react-native). Never ship a mnemonic or private key in client-side code.

## Related packages

- [`@awarizon/web3`](../core): exposes this engine as `awarizon.wallet`
- [`@awarizon/tx-engine`](../tx-engine): sends transactions with the signer this engine provides

## License

MIT
