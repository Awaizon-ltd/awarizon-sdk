import type {
  Hash,
  TransactionReceipt,
  Address,
  Abi,
  EstimateContractGasParameters,
} from 'viem';

export type { Hash, TransactionReceipt, Address, Abi };

// ─── Write params ─────────────────────────────────────────────────────────────

export interface WriteContractParams {
  address: Address;
  abi: Abi;
  functionName: string;
  args: unknown[];
  /** ETH value to send with payable calls (in wei) */
  value?: bigint;
  /** Gas limit override */
  gas?: bigint;
  /** Optional configuration overrides */
  config?: TransactionConfig;
}

// ─── Read params ──────────────────────────────────────────────────────────────

export interface ReadContractParams {
  address: Address;
  abi: Abi;
  functionName: string;
  args: unknown[];
}

// ─── Config ───────────────────────────────────────────────────────────────────

export interface TransactionConfig {
  /** Whether to simulate the transaction before sending (default: true) */
  simulate?: boolean;
  /** Multiplier applied to the estimated gas limit (default: 1.0 — no buffer) */
  gasBuffer?: number;
}

// ─── Result ───────────────────────────────────────────────────────────────────

export interface TransactionResult {
  /** Transaction hash */
  hash: Hash;
  /** On-chain receipt, available once the tx is confirmed */
  receipt: TransactionReceipt;
}

export interface GasEstimate {
  gas: bigint;
  /** gas * gasPrice, if gasPrice is available */
  gasCost?: bigint;
}
