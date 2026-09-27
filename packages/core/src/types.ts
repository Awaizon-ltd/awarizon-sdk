import type { Abi, Chain, WalletClient, Address, Hash, TransactionReceipt } from 'viem';
import type { TransactionResult } from '@awarizon/tx-engine';
import type { SupportedChain } from './chains';

export type { Abi, Chain, WalletClient, Address, Hash, TransactionReceipt, TransactionResult };
export type { SupportedChain };

// ─── SDK initialisation config ────────────────────────────────────────────────

export interface AwarizonConfig {
  /**
   * Target chain — or the first/default chain when using multichain mode.
   *
   * Accepts a string identifier (autocompleted by your IDE) or a raw viem Chain:
   * ```ts
   * chain: "base"          // ← IDE autocompletes all valid aliases
   * chain: "bsc-testnet"
   * chain: base            // viem Chain object also accepted
   * ```
   *
   * For multichain support (switchable networks) use `chains` instead.
   */
  chain?: SupportedChain | Chain | (string & {});

  /**
   * Multiple chains for chain-switching support (like RainbowKit).
   *
   * - The **first** entry is the default chain on startup.
   * - Users can switch between them with `awarizon.switchChain()` or the
   *   built-in chain-switcher in `<AccountModal />`.
   * - WalletConnect automatically registers all chains so wallets can sign on
   *   any of them.
   *
   * ```ts
   * chains: ["base", "ethereum", "polygon", "arbitrum"]
   * //        ↑ first = default
   * ```
   *
   * `chain` and `chains` are mutually exclusive — `chains` takes priority.
   */
  chains?: readonly (SupportedChain | Chain | (string & {}))[];

  /**
   * Awarizon API key (required).
   * Generate one at https://awarizon.com/dashboard/api-keys
   * Format: "awz_live_..."
   */
  apiKey: string;

  /**
   * Optional RPC URL override.
   * If omitted, the chain's default public RPC endpoint is used.
   */
  rpcUrl?: string;

  /**
   * Optional pre-connected external signer.
   * Equivalent to calling `awarizon.connectWallet(signer)` after construction.
   */
  signer?: WalletClient;

  /**
   * Base URL of the Awarizon API. Defaults to "https://awarizon.com".
   * Override for local development or staging environments.
   */
  baseUrl?: string;

  /**
   * When true, the SDK automatically requests a chain switch on the external
   * wallet before every write if the wallet is on the wrong network.
   * Only affects external wallets (wagmi, RainbowKit, EIP-1193).
   */
  autoSwitchChain?: boolean;

  /**
   * WalletConnect v2 project ID.
   * Required when using `awarizon.connectWalletConnect()` or the built-in
   * `<ConnectButton />` to connect mobile wallets via WalletConnect.
   *
   * Get a free project ID at https://cloud.walletconnect.com
   *
   * @example
   * new AwarizonWeb3({ chain: "base", apiKey: "awz_live_...", walletConnectProjectId: "abc123" })
   */
  walletConnectProjectId?: string;
}

// ─── Contract loading ─────────────────────────────────────────────────────────

export interface ContractConfig<TAbi extends Abi = Abi> {
  /** The deployed contract address */
  address: Address;
  /** The contract ABI */
  abi: TAbi;
}

// ─── Generated contract instance ─────────────────────────────────────────────

/** Callback type returned by contract.on() for cleaning up event subscriptions */
export type EventUnsubscribe = () => void;

/** Options accepted by payable write methods */
export interface PayableOptions {
  /** ETH value in wei */
  value?: bigint;
  /** Optional gas limit override */
  gas?: bigint;
}

/**
 * The dynamically-generated contract instance returned by awarizon.contract().
 *
 * Every function in the ABI is exposed as a method:
 *  - read functions (view/pure) → return decoded values
 *  - write functions (nonpayable/payable) → return { hash, receipt }
 *
 * Additional built-in methods:
 *  - on(event, callback) → subscribe to events; returns unsubscribe fn
 *  - estimateGas(method, ...args) → estimate gas for a write call
 */
export interface ContractInstance {
  // Dynamic read/write methods — typed loosely to allow any generated method
  [method: string]: ((...args: unknown[]) => Promise<unknown>) | unknown;

  /** Subscribe to a contract event. Returns an unsubscribe function.
   *  Pass `fromBlock` to replay past events on subscribe (avoids missing early events). */
  on(event: string, callback: (log: unknown) => void, options?: { fromBlock?: bigint }): EventUnsubscribe;

  /** Estimate gas for a write function before sending */
  estimateGas(method: string, ...args: unknown[]): Promise<bigint>;

  /** The contract address this instance is bound to */
  readonly _address: Address;

  /** The ABI used to generate this instance */
  readonly _abi: Abi;
}

// ─── Wallet info ──────────────────────────────────────────────────────────────

export interface SDKWalletInfo {
  address: Address;
  chain: Chain;
  isExternal: boolean;
  /** Name of the connector if an external wallet is active, e.g. "MetaMask" */
  connectorName?: string;
}

// ─── Named contract registry ──────────────────────────────────────────────────

export interface ContractRegistryEntry {
  address: Address;
  abi: Abi;
}
