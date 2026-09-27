# @awarizon/abi-engine

ABI parsing and method generation for the Awarizon Web3 SDK.

It reads a raw contract ABI, sorts every function into **read**, **write** or **payable**, and produces human-readable TypeScript signatures. `@awarizon/web3` uses it to turn each ABI function into a method, and `@awarizon/cli` uses it to generate typed clients.

Most apps never import this package directly. Use it when you need ABI introspection on its own, for example in a code generator, an ABI explorer or a test harness.

## Install

```bash
npm install @awarizon/abi-engine viem
```

## Usage

```ts
import { parseABI, generateAllMethodSignatures, isPayableFunction } from "@awarizon/abi-engine"

const parsed = parseABI(abi)

parsed.readFunctions     // view / pure functions: callable without a signer
parsed.writeFunctions    // nonpayable + payable: need a signer
parsed.payableFunctions  // the payable subset of writeFunctions
parsed.events            // every event on the contract

for (const m of generateAllMethodSignatures(parsed)) {
  console.log(m.kind, m.signature)
  // read  balanceOf(account: `0x${string}`): Promise<bigint>
  // write transfer(to: `0x${string}`, amount: bigint): Promise<TransactionResult>
}
```

## API

| Export | Description |
|---|---|
| `parseABI(abi)` | Validates an ABI and returns a `ParsedABI` (`readFunctions`, `writeFunctions`, `payableFunctions`, `events`, …). Throws `InvalidABIError` on malformed input. |
| `getFunctionMetadata(fn)` | `{ name, kind, inputs, outputs, stateMutability }` for one function. |
| `isWriteFunction(fn)` | `true` for `nonpayable` and `payable` functions. |
| `isPayableFunction(fn)` | `true` for `payable` functions. |
| `generateMethodSignature(fn)` | A `GeneratedMethod`: `{ name, kind, signature, params }`. |
| `generateAllMethodSignatures(parsed)` | Signatures for every function in a `ParsedABI`. |

**Types:** `ParsedABI`, `FunctionMetadata`, `FunctionKind` (`"read" | "write" | "payable"`), `GeneratedMethod`, plus the `Abi`, `AbiFunction`, `AbiEvent`, `AbiConstructor` and `AbiParameter` types re-exported from abitype.

## Errors

| Error | Thrown when |
|---|---|
| `InvalidABIError` | The input isn't a valid ABI array. |
| `UnsupportedABIItemError` | An ABI item has a type the engine can't handle. |
| `DuplicateFunctionError` | Two functions collide in a way that can't be disambiguated. |

## Related packages

- [`@awarizon/web3`](../core): the core SDK, built on this engine
- [`@awarizon/cli`](../cli): generates typed contract clients from ABIs

## License

MIT
