// ─── @awarizon/react-native ───────────────────────────────────────────────────
// React Native and Expo support for the Awarizon Web3 SDK.
// Includes secure key storage, mobile-safe crypto, and RN-aware hooks.

// ─── Provider & context ───────────────────────────────────────────────────────
export { AwarizonProvider, AwarizonContext, useAwarizon, useSDK } from './context';
export type { AwarizonProviderProps, AwarizonContextValue } from './context';

// ─── Contract binding (beginner-friendly API) ─────────────────────────────────
export { contract } from './contract';
export type { ContractRef, CallDescriptor, BoundMethod } from './contract';

export { useRead } from './hooks/useRead';
export { useWrite } from './hooks/useWrite';

// ─── Hooks ────────────────────────────────────────────────────────────────────
export { useRNWallet } from './hooks/useRNWallet';
export type { UseRNWalletReturn, UseRNWalletOptions } from './hooks/useRNWallet';

export { useChain } from './hooks/useChain';
export type { UseChainReturn } from './hooks/useChain';

export { useToken } from './hooks/useToken';
export type { UseTokenReturn } from './hooks/useToken';

export { useContract } from './hooks/useContract';
export type {
  UseContractReturn,
  UseReadContractReturn,
  UseWriteContractReturn,
} from './hooks/useContract';

export { usePrice, usePrices } from './hooks/usePrice';
export type { UsePriceReturn, UsePricesReturn } from './hooks/usePrice';

// ─── Components ───────────────────────────────────────────────────────────────
export { TokenIcon } from './components/TokenIcon';
export type { TokenIconProps } from './components/TokenIcon';

// ─── Secure storage ───────────────────────────────────────────────────────────
export { createSecureStorage, walletStorage } from './storage/secure';
export type { SecureStorageAdapter } from './storage/secure';
