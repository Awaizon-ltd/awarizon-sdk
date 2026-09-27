# @awarizon/react-native

Expo and React Native support for the Awarizon Web3 SDK. It provides the same `contract()`, `useRead` and `useWrite` model as [`@awarizon/react`](../react), plus a wallet hook that keeps keys in the device's secure storage.

## Install

```bash
npx expo install @awarizon/react-native @awarizon/web3 viem expo-secure-store
```

Peer dependencies: `react` 18 or later and `react-native` 0.74 or later. Works in both Expo and bare React Native.

## Setup

```tsx
import { AwarizonWeb3 } from "@awarizon/web3"
import { AwarizonProvider } from "@awarizon/react-native"

const awarizon = new AwarizonWeb3({ chain: "base", apiKey: process.env.EXPO_PUBLIC_AWARIZON_API_KEY! })

export default function App() {
  return (
    <AwarizonProvider awarizon={awarizon}>
      <Home />
    </AwarizonProvider>
  )
}
```

## Wallet with secure storage

```tsx
import * as ExpoSecureStore from "expo-secure-store"
import { createSecureStorage, useRNWallet } from "@awarizon/react-native"

const storage = createSecureStorage(ExpoSecureStore)

function WalletScreen() {
  const { address, isConnected, create, importMnemonic, deleteWallet, chain, switchChain } =
    useRNWallet({ awarizon, storage })

  // The stored wallet is restored on mount. Anything created or imported is saved automatically.
  return isConnected
    ? <Text>{address} on {chain.name}</Text>
    : <Button title="Create wallet" onPress={create} />
}
```

### `useRNWallet` options

| Option | Default | Description |
|---|---|---|
| `awarizon` | — | The SDK instance. **Required.** |
| `storage` | in-memory | A `SecureStorageAdapter` from `createSecureStorage()`. |
| `walletId` | `"default"` | The storage key. Use different IDs for multiple wallets. |
| `autoRestore` | `true` | Restore the saved wallet on mount. |

It returns `address`, `isConnected`, `isLoading`, `error`, `chain`, `chainId`, `isSwitching`, `switchChain`, `create`, `importMnemonic`, `importPrivateKey` and `deleteWallet`.

`createSecureStorage(ExpoSecureStore)` uses the Keychain on iOS and the Keystore on Android. Without an argument it falls back to in-memory storage, which is fine for tests but must not be used for real keys.

## Contracts, tokens and prices

```tsx
import { contract, useRead, useWrite, useToken, usePrice, TokenIcon } from "@awarizon/react-native"
import { ERC20_ABI } from "@awarizon/web3"

const USDC = contract("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", ERC20_ABI)

const { data: balance } = useRead(USDC.balanceOf(address))
const { write: transfer, isLoading } = useWrite(USDC.transfer)
// <Pressable onPress={() => transfer(recipient, 100n)} disabled={isLoading} />
const { price } = usePrice("ETH")
```

## Exports

| Export | Purpose |
|---|---|
| `AwarizonProvider`, `useAwarizon`, `useSDK` | Context. |
| `contract`, `useRead`, `useWrite`, `useContract` | Contract calls. |
| `useRNWallet` | A wallet persisted in secure storage. |
| `useChain` | The active chain and switching. |
| `useToken`, `usePrice`, `usePrices` | Token info and USD prices. |
| `TokenIcon` | Token logo component. |
| `createSecureStorage`, `walletStorage` | Secure key storage. |

## Related packages

- [`@awarizon/web3`](../core): the core SDK
- [`create-awarizon-app`](../create-app): scaffolds a ready-made Expo app (`--template expo`)

## License

MIT
