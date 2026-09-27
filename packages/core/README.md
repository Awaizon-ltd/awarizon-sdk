# @awarizon/web3

The core Awarizon Web3 SDK: an EVM abstraction layer built on [viem](https://viem.sh).

One object gives you wallets, contracts, tokens, prices and chains. Every ABI function becomes a method on the contract, so there's no manual encoding and no `ethers.Contract`.

## Install

```bash
npm install @awarizon/web3 viem
```

You need an API key. Create one at [awarizon.com/dashboard/api-keys](https://awarizon.com/dashboard/api-keys).

## Quick start

```ts
import { AwarizonWeb3, ERC20_ABI } from "@awarizon/web3"
import { parseEther } from "viem"

const awarizon = new AwarizonWeb3({ chain: "base", apiKey: process.env.AWARIZON_API_KEY! })

// Connect a browser wallet…
await awarizon.connectEIP1193Provider(window.ethereum, { name: "MetaMask" })
// …or create an internal one
const wallet = await awarizon.wallet.create()

// Every ABI function becomes a method
const staking = await awarizon.contract({ address: "0x…", abi })
await staking.stake(parseEther("10"))
const staked = await staking.getStaked(awarizon.wallet.address())
staking.on("Staked", (log) => console.log("New stake:", log))
```

## Configuration

```ts
new AwarizonWeb3({
  apiKey: "awz_live_…",                        // required
  chain: "base",                               // one chain…
  chains: ["base", "ethereum", "arbitrum"],    // …or several (the first is the default)
  rpcUrl: "https://…",                         // optional RPC override
  walletConnectProjectId: "…",                 // enables connectWalletConnect()
})
```

`chain` accepts a string alias (your editor autocompletes them) or a viem `Chain`. If you pass both, `chains` wins.

## Contracts

```ts
// One contract, or several loaded in parallel
const token = await awarizon.contract({ address, abi })
const [usdc, pool] = await awarizon.contracts([
  { address: usdcAddr, abi: ERC20_ABI },
  { address: poolAddr, abi: POOL_ABI },
])

// One-off calls with no instance
const supply   = await awarizon.read({ address, abi, method: "totalSupply" })
const { hash } = await awarizon.write({ address, abi, method: "transfer", args: [to, amount] })

// Batch reads in a single RPC call (multicall3)
const [bal, total] = await awarizon.multicall([
  { address, abi, method: "balanceOf", args: [user] },
  { address, abi, method: "totalSupply" },
])

// Typed ERC standard clients
const nft = await awarizon.erc721("0x…")

// Named registry
awarizon.register("staking", { address, abi })
const s = await awarizon.use("staking")
```

Writes are simulated before they're sent, so a revert throws `SimulationError` with the decoded reason before any gas is spent.

## Tokens

The SDK ships a token registry, so you can refer to tokens by symbol. Amounts are human-readable and scaled by the token's decimals automatically.

```ts
await awarizon.token("usdc").on("base").send(to, 100)       // sends 100 USDC
await awarizon.token("usdc").approve(spender, "max")
const bal = await awarizon.token("usdc").balance()

// Without an SDK instance
import { token, allTokens } from "@awarizon/web3"
token("usdc").address("base")   // "0x8335…2913"
allTokens("base")               // every registry token on Base
```

You can add your own tokens with `awarizon.registerToken(id, entry)` or `awarizon.loadRegistry(data)`.

## Prices

```ts
const { price, source, stale } = await awarizon.price.get("ETH")   // Chainlink, falling back to CoinGecko
const prices = await awarizon.price.getMany(["ETH", "USDC", "WBTC"])
```

## Wallets and chains

```ts
awarizon.connectWallet(walletClient)                                  // viem / wagmi WalletClient
await awarizon.connectWalletConnect({ onDisplayUri: (uri) => showQr(uri) })
await awarizon.switchChain("arbitrum")                                // name, chain ID or viem Chain

awarizon.onWalletChange((e) => …)
awarizon.onChainChange((e) => …)

await awarizon.signMessage("hello")
await awarizon.signTypedData({ domain, types, primaryType, message })
```

## Errors

Every error is a named class that you can catch with `instanceof`:

| Area | Errors |
|---|---|
| Wallet | `WalletNotConnectedError`, `InvalidMnemonicError`, `InvalidPrivateKeyError`, `ChainSwitchError`, `ChainMismatchError` |
| Transactions | `SimulationError`, `ContractExecutionError`, `GasEstimationError`, `TransactionTimeoutError` |
| ABI | `InvalidABIError`, `UnsupportedABIItemError`, `DuplicateFunctionError` |
| SDK | `NetworkMismatchError`, `ProviderError`, `ContractNotLoadedError`, `UnsupportedChainError`, `ApiKeyRequiredError`, `InvalidApiKeyError` |
| Tokens | `TokenNotFoundError`, `TokenNotInRegistryError` |

## Other exports

- **Chains:** `resolveChain`, `resolveChainById`, `getSupportedChainIds`, `CHAINS`, `getChainTransport`, `CHAIN_BLOCK_TIMES`
- **Standards:** `ERC20_ABI`, `ERC721_ABI`, `ERC1155_ABI`
- **Token metadata:** `TOKEN_METADATA`, `getTokenLogo`, `getTokenColor`, `getTokenMeta`
- **Engines, for advanced use:** `WalletEngine`, `TransactionEngine`, `parseABI` and the other ABI helpers

## Related packages

- [`@awarizon/react`](../react): hooks and wallet UI for React
- [`@awarizon/react-native`](../react-native): Expo and React Native support
- [`@awarizon/auth`](../auth): Sign-In with Ethereum
- [`@awarizon/cli`](../cli): typed client generation

## License

MIT
