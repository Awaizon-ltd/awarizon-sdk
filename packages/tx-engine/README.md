# @awarizon/tx-engine

The transaction lifecycle engine for the Awarizon Web3 SDK: **read → simulate → write → receipt**.

Every write is simulated before it's broadcast, so reverts surface early with a decoded reason instead of costing gas. The engine then waits for the receipt and returns the hash and the receipt together.

Most apps use this through `@awarizon/web3`. Import it directly when you have your own viem clients and just want safe, simulated writes.

## Install

```bash
npm install @awarizon/tx-engine viem
```

## Usage

```ts
import { TransactionEngine } from "@awarizon/tx-engine"

// A PublicClient, plus a function that returns the current WalletClient
const tx = new TransactionEngine(publicClient, () => walletClient)

// Read
const balance = await tx.read({
  address: token, abi, functionName: "balanceOf", args: [user],
})

// Write: simulated first, then sent, then awaited
const { hash, receipt } = await tx.write({
  address: token, abi, functionName: "transfer", args: [to, 10n ** 18n],
  config: { gasBuffer: 1.2 },   // add 20% to the gas estimate
})

// Gas estimate without sending
const { gas, gasCost } = await tx.estimateGas({
  address: token, abi, functionName: "transfer", args: [to, 1n],
})
```

## API

| Method | Description |
|---|---|
| `new TransactionEngine(publicClient, getWalletClient)` | `getWalletClient` is called on every write, so a wallet switch takes effect immediately. |
| `read(params)` | Calls a `view` or `pure` function and returns the decoded output. |
| `write(params)` | Simulate, send, then wait for the receipt. Returns `{ hash, receipt }`. |
| `estimateGas(params)` | Returns `{ gas, gasCost? }`. |

### `WriteContractParams`

| Field | Type | Description |
|---|---|---|
| `address` | `Address` | Contract address. |
| `abi` | `Abi` | Contract ABI. |
| `functionName` | `string` | Function to call. |
| `args` | `unknown[]` | Function arguments. |
| `value` | `bigint` | Native value in wei, for payable functions. |
| `gas` | `bigint` | Gas limit override. |
| `config.simulate` | `boolean` | Simulate before sending. Default `true`. |
| `config.gasBuffer` | `number` | Multiplier on the estimated gas. Default `1.0`. |

## Errors

| Error | Thrown when |
|---|---|
| `SimulationError` | The simulation reverted. Includes the decoded reason. |
| `ContractExecutionError` | The transaction failed on-chain. |
| `GasEstimationError` | Gas couldn't be estimated. |
| `TransactionTimeoutError` | No receipt arrived in time. |

## Related packages

- [`@awarizon/web3`](../core): routes every `awarizon.write()` and contract method through this engine
- [`@awarizon/wallet-engine`](../wallet-engine): provides the signer

## License

MIT
