// ─── TX Engine ────────────────────────────────────────────────────────────────
// Handles the complete transaction lifecycle: read, simulate, write, receipt.

export { TransactionEngine } from './transaction';

export type {
  WriteContractParams,
  ReadContractParams,
  TransactionConfig,
  TransactionResult,
  GasEstimate,
  Hash,
  TransactionReceipt,
  Address,
  Abi,
} from './types';

export {
  ContractExecutionError,
  SimulationError,
  GasEstimationError,
  TransactionTimeoutError,
} from './errors';
