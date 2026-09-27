import type { Address, Chain, WalletClient, PublicClient, Hex, Account, Transport } from 'viem';

export type { Address, Chain, WalletClient, PublicClient, Hex, Account, Transport };

// ─── Wallet info returned after create / import ───────────────────────────────

export interface CreatedWallet {
  /** The Ethereum address (first account at m/44'/60'/0'/0/0) */
  address: Address;
  /** BIP-39 seed phrase — 12 words. Back this up; it is the only way to recover the wallet. */
  mnemonic: string;
  /** BIP-44 derivation path used — matches MetaMask and Phantom */
  derivationPath: string;
}

export interface ImportedWalletFromMnemonic {
  address: Address;
  mnemonic: string;
  /** BIP-44 derivation path used: m/44'/60'/0'/0/{addressIndex} */
  derivationPath: string;
}

export interface ImportedWalletFromPrivateKey {
  address: Address;
}

// ─── Config ───────────────────────────────────────────────────────────────────

export interface WalletEngineConfig {
  chain: Chain;
  publicClient: PublicClient;
  /** Custom RPC URL to use when creating the internal wallet client */
  rpcUrl?: string;
  /**
   * Optional transport factory invoked when the engine needs to rebuild
   * its internal clients (e.g. after switchChain). When omitted the engine
   * falls back to `http(rpcUrl)`.
   *
   * Pass `getChainTransport` from `@awarizon/core` to get automatic fallback
   * handling for chains with unreliable default public RPCs.
   */
  getTransport?: (chain: Chain) => Transport;
}

// ─── External signer types supported by connectWallet ────────────────────────

/**
 * Any viem-compatible WalletClient, including those produced by wagmi,
 * WalletConnect, or custom providers implementing EIP-1193.
 */
export type ExternalWalletClient = WalletClient;

// ─── EIP-1193 provider (window.ethereum, WalletConnect, etc.) ────────────────

export interface EIP1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, handler: (...args: unknown[]) => void): void;
  removeListener?(event: string, handler: (...args: unknown[]) => void): void;
}

// ─── Connector metadata ───────────────────────────────────────────────────────

export interface ConnectorInfo {
  /** How this wallet was connected */
  type: 'internal' | 'external' | 'none';
  /** Human-readable connector name, e.g. "MetaMask", "Coinbase Wallet" */
  name?: string;
  /** URL to the connector's icon image */
  icon?: string;
}

// ─── Event payloads ───────────────────────────────────────────────────────────

export interface WalletChangeEvent {
  /** Active address after the change, or null if disconnected */
  address: Address | null;
  /** Source of the active wallet after the change */
  type: 'internal' | 'external' | 'none';
  /** Connector name if type is 'external' */
  name?: string;
}

export interface ChainChangeEvent {
  /** The new chain ID */
  chainId: number;
  /** The full viem Chain object */
  chain: Chain;
}

// ─── Sign typed data params (EIP-712) ────────────────────────────────────────

export interface SignTypedDataParams {
  domain?: {
    name?: string;
    version?: string;
    chainId?: number | bigint;
    verifyingContract?: Address;
    salt?: Hex;
  };
  types: Record<string, Array<{ name: string; type: string }>>;
  primaryType: string;
  message: Record<string, unknown>;
}
