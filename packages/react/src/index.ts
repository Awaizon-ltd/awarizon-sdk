// ─── @awarizon/react ──────────────────────────────────────────────────────────
// React hooks and context provider for the Awarizon Web3 SDK.

// ─── Provider ─────────────────────────────────────────────────────────────────
export { AwarizonProvider } from './provider';
export type { AwarizonProviderProps } from './provider';

// ─── Context ──────────────────────────────────────────────────────────────────
export { useAwarizon, useSDK } from './context';
export type { AwarizonContextValue } from './context';

// ─── Contract binding (beginner-friendly API) ─────────────────────────────────
export { contract, useChainContract } from './contract';
export type { ContractRef, CallDescriptor, BoundMethod } from './contract';

export { useRead } from './hooks/useRead';
export { useWrite } from './hooks/useWrite';
export { useReadMulticall } from './hooks/useReadMulticall';
export type { UseReadMulticallReturn } from './hooks/useReadMulticall';
export { usePendingTransactions } from './hooks/usePendingTransactions';
export type { PendingTransaction, UsePendingTransactionsReturn } from './hooks/usePendingTransactions';

// ─── Hooks ────────────────────────────────────────────────────────────────────
export { useWallet } from './hooks/useWallet';
export type { UseWalletReturn } from './hooks/useWallet';

export { useWagmiSync } from './hooks/useWagmiSync';
export type { UseWagmiSyncOptions } from './hooks/useWagmiSync';

export { useContract } from './hooks/useContract';
export type {
  UseContractReturn,
  UseReadContractReturn,
  UseWriteContractReturn,
  InvalidationTarget,
} from './hooks/useContract';

export { useContractEvent } from './hooks/useContractEvent';
export { useRegistered } from './hooks/useRegistered';
export { useTransactionStatus } from './hooks/useTransactionStatus';
export type { TxStatus, UseTransactionStatusReturn } from './hooks/useTransactionStatus';
export { useApproval } from './hooks/useApproval';
export type { UseApprovalReturn } from './hooks/useApproval';
export { usePermit } from './hooks/usePermit';
export type { PermitSignature, UsePermitReturn } from './hooks/usePermit';
export { useContractExists } from './hooks/useContractExists';
export type { UseContractExistsReturn } from './hooks/useContractExists';
export { useBlockNumber } from './hooks/useBlockNumber';
export type { UseBlockNumberReturn } from './hooks/useBlockNumber';
export { useMintWindow } from './hooks/useMintWindow';
export type { MintWindowStatus, UseMintWindowReturn } from './hooks/useMintWindow';
export { useMintProgress } from './hooks/useMintProgress';
export type { UseMintProgressReturn } from './hooks/useMintProgress';

// ─── Utilities ────────────────────────────────────────────────────────────────
export {
  formatUnits, parseUnits, formatEther, parseEther, isAddress,
  shortenAddress, getExplorerUrl, formatTimestamp, formatTokenAmount,
} from './utils';

export { useChain } from './hooks/useChain';
export type { UseChainReturn } from './hooks/useChain';

export { useToken } from './hooks/useToken';
export type { UseTokenReturn } from './hooks/useToken';

export { useNFT } from './hooks/useNFT';
export type { UseNFTReturn } from './hooks/useNFT';

export { useNativeBalance } from './hooks/useNativeBalance';
export type { UseNativeBalanceReturn } from './hooks/useNativeBalance';

export { usePrice, usePrices } from './hooks/usePrice';
export type { UsePriceReturn, UsePricesReturn } from './hooks/usePrice';

export { useSiwe } from './hooks/useSiwe';
export type { UseSiweOptions, UseSiweReturn } from './hooks/useSiwe';

// ─── Components ───────────────────────────────────────────────────────────────
export { TokenIcon } from './components/TokenIcon';
export type { TokenIconProps } from './components/TokenIcon';

export { ChainIcon } from './components/ChainIcon';
export type { ChainIconProps } from './components/ChainIcon';

export { ConnectButton } from './components/ConnectButton';
export type { ConnectButtonProps, ConnectRenderProps } from './components/ConnectButton';

export { ConnectModal } from './components/ConnectModal';
export type { ConnectModalProps } from './components/ConnectModal';

export { AccountModal } from './components/AccountModal';
export type { AccountModalProps } from './components/AccountModal';

export { AwarizonDevTools } from './components/AwarizonDevTools';
export type { AwarizonDevToolsProps } from './components/AwarizonDevTools';

export {
  CHAIN_ICONS,
  CHAIN_LOGO_URIS,
  CHAIN_NAMES,
  CHAIN_NATIVE_SYMBOLS,
  getChainIcon,
  getChainName,
  getChainNativeSymbol,
} from './components/chainIcons';
