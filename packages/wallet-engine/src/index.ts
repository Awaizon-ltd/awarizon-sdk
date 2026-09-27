// ─── Wallet Engine ────────────────────────────────────────────────────────────
// Manages internally-generated wallets (private key / mnemonic) and
// externally-injected signers (wagmi, WalletConnect, viem WalletClient).

export { WalletEngine } from './wallet';

export type {
  WalletEngineConfig,
  CreatedWallet,
  ImportedWalletFromMnemonic,
  ImportedWalletFromPrivateKey,
  ExternalWalletClient,
  EIP1193Provider,
  ConnectorInfo,
  WalletChangeEvent,
  ChainChangeEvent,
  SignTypedDataParams,
  Address,
  Chain,
  WalletClient,
  PublicClient,
  Hex,
  Account,
} from './types';

export {
  WalletNotConnectedError,
  InvalidMnemonicError,
  InvalidPrivateKeyError,
  ChainSwitchError,
  ChainMismatchError,
} from './errors';
