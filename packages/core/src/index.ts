// ─── @awarizon/web3 ───────────────────────────────────────────────────────────
// Production-grade EVM blockchain abstraction layer powered by viem.
//
// Quick start:
//   import { AwarizonWeb3 } from "@awarizon/web3"
//   const awarizon = new AwarizonWeb3({ chain: "base", apiKey: "awz_live_..." })
//   const wallet  = await awarizon.wallet.create()
//
//   // Load one contract
//   const token   = await awarizon.contract({ address, abi })
//   const balance = await token.balanceOf(wallet.address)
//
//   // Load multiple contracts in parallel
//   const [token, staking] = await awarizon.contracts([
//     { address: tokenAddr, abi: ERC20_ABI },
//     { address: stakingAddr, abi: STAKING_ABI },
//   ])
//
//   // One-off read / write (no contract instance needed)
//   const supply = await awarizon.read({ address, abi, method: "totalSupply" })
//   const { hash } = await awarizon.write({ address, abi, method: "transfer", args: [to, amount] })
//
//   // Batch reads in a single RPC call via multicall3
//   const [bal, supply] = await awarizon.multicall([
//     { address, abi, method: "balanceOf", args: [userAddr] },
//     { address, abi, method: "totalSupply" },
//   ])

// ─── Core SDK ─────────────────────────────────────────────────────────────────
export { AwarizonWeb3 } from './sdk';

// ─── Types ────────────────────────────────────────────────────────────────────
export type {
  AwarizonConfig,
  ContractConfig,
  ContractInstance,
  ContractRegistryEntry,
  EventUnsubscribe,
  PayableOptions,
  SDKWalletInfo,
  Abi,
  Chain,
  WalletClient,
  Address,
  Hash,
  TransactionReceipt,
  TransactionResult,
} from './types';

// ─── ERC Standard Clients ─────────────────────────────────────────────────────
export { ERC20_ABI, ERC721_ABI, ERC1155_ABI } from './standards';
export type { Erc20Contract, Erc721Contract, Erc1155Contract } from './standards';

// ─── Chain utilities ──────────────────────────────────────────────────────────
export { resolveChain, resolveChainById, getSupportedChainIds, CHAINS, getChainTransport, CHAIN_BLOCK_TIMES } from './chains';
export type { SupportedChain } from './chains';

// ─── Errors ───────────────────────────────────────────────────────────────────
export {
  // Wallet errors
  WalletNotConnectedError,
  InvalidMnemonicError,
  InvalidPrivateKeyError,
  ChainSwitchError,
  ChainMismatchError,
} from '@awarizon/wallet-engine';

export {
  // Transaction errors
  ContractExecutionError,
  SimulationError,
  GasEstimationError,
  TransactionTimeoutError,
} from '@awarizon/tx-engine';

export {
  // ABI errors
  InvalidABIError,
  UnsupportedABIItemError,
  DuplicateFunctionError,
} from '@awarizon/abi-engine';

export {
  // SDK-level errors
  NetworkMismatchError,
  ProviderError,
  ContractNotLoadedError,
  UnsupportedChainError,
  ApiKeyRequiredError,
  InvalidApiKeyError,
} from './errors';

// ─── Token metadata ───────────────────────────────────────────────────────────
export { TOKEN_METADATA, getTokenLogo, getTokenColor, getTokenMeta } from './tokenMetadata';
export type { TokenMeta } from './tokenMetadata';

// ─── Token registry + fluent SDK token API ───────────────────────────────────
export { TokenRegistry, chainToRegistryName } from './tokenRegistry';
export type {
  TokenRegistryData,
  RegistryToken,
  RegistryChainEntry,
  DevTokenEntry,
  ResolvedTokenInfo,
} from './tokenRegistry';
export { TokenRef, TokenNotInRegistryError } from './tokenRef';
export type { TokenInfo } from './tokenRef';

// ─── Standalone token resolver (no SDK instance required) ────────────────────
export {
  token,
  tryToken,
  tokenByAddress,
  allTokens,
  TokenLookup,
  ChainBound,
  TokenNotFoundError,
} from './tokens';
export type { TokenChainInfo } from './tokens';

// ─── Price engine ─────────────────────────────────────────────────────────────
export { PriceEngine } from './price';
export type { PriceResult } from './price';
export { CHAINLINK_FEEDS, COINGECKO_IDS } from './price/feeds';

// ─── Telemetry ────────────────────────────────────────────────────────────────
export { TelemetryClient } from './telemetry';
export type { TelemetryEvent, TelemetryEventType } from './telemetry';

// ─── Wallet engine types (re-exported for SDK consumers) ─────────────────────
export type {
  EIP1193Provider,
  ConnectorInfo,
  WalletChangeEvent,
  ChainChangeEvent,
  SignTypedDataParams,
  CreatedWallet,
  ImportedWalletFromMnemonic,
  ImportedWalletFromPrivateKey,
} from '@awarizon/wallet-engine';

// ─── Sub-package re-exports ───────────────────────────────────────────────────
// Advanced consumers can access sub-engines directly
export { WalletEngine } from '@awarizon/wallet-engine';
export { TransactionEngine } from '@awarizon/tx-engine';
export {
  parseABI,
  generateMethodSignature,
  generateAllMethodSignatures,
  isWriteFunction,
  isPayableFunction,
} from '@awarizon/abi-engine';
