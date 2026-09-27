# @awarizon/cli

The command-line tool for the Awarizon Web3 SDK. It generates typed contract clients and React hooks from an ABI, and creates or imports wallets offline.

## Install

```bash
npm install -D @awarizon/cli
# or run it without installing
npx @awarizon/cli --help
```

This installs the `awarizon` command.

## `awarizon generate`

Generates a typed client, plus React hooks by default, from an ABI JSON file.

```bash
npx awarizon generate \
  --abi ./abis/StakingPool.json \
  --name StakingPool \
  --address 0x1234…abcd
```

This writes two files to `./src/contracts`:

- `StakingPoolClient.ts`: a typed client for `@awarizon/web3`
- `useStakingPool.ts`: React hooks for `@awarizon/react`

```ts
import { StakingPoolClient } from "./contracts/StakingPoolClient"
import { useStakingPool } from "./contracts/useStakingPool"
```

| Option | Default | Description |
|---|---|---|
| `-a, --abi <path>` | — | Path to the ABI JSON. **Required.** |
| `-n, --name <name>` | — | Contract name in PascalCase. **Required.** |
| `--address <address>` | — | Deployed address. **Required.** |
| `-o, --out <dir>` | `./src/contracts` | Output directory. |
| `--lang <ts\|js>` | `ts` | Output language. |
| `--hook-style <style>` | `awarizon` | `awarizon`, or `wagmi` for wagmi-style hooks. |
| `--no-react` | — | Generate the client only, with no hooks. |

The alias `awarizon gen` works too.

## `awarizon wallet`

Wallet tools that run entirely offline and need no API key.

```bash
# New wallet from a BIP-39 mnemonic (MetaMask / Phantom compatible)
npx awarizon wallet create
npx awarizon wallet create --words 24

# Derive the address for an existing mnemonic or private key
npx awarizon wallet import --mnemonic "word1 word2 …" --index 0
npx awarizon wallet import --private-key 0x…
```

| Option | Description |
|---|---|
| `create --words <12\|24>` | Mnemonic length. Default 12. |
| `import --mnemonic <phrase>` | Import a seed phrase. |
| `import --private-key <key>` | Import a raw key. |
| `import --index <n>` | Account index for mnemonic imports. Default `0`, which matches MetaMask's Account 1. |

> **Caution:** passing a mnemonic or key as a flag stores it in your shell history. Use these commands on a trusted machine, and clear your history afterwards if the wallet holds real funds.

## `awarizon info`

Prints the SDK version and the supported chains.

## Related packages

- [`@awarizon/web3`](../core): what the generated clients call
- [`@awarizon/react`](../react): what the generated hooks call
- [`@awarizon/abi-engine`](../abi-engine): the ABI parser behind `generate`

## License

MIT
