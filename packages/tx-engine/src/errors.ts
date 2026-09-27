export class ContractExecutionError extends Error {
  readonly code = 'CONTRACT_EXECUTION_ERROR' as const;
  readonly functionName?: string;
  readonly cause?: Error;

  constructor(message: string, options?: { functionName?: string; cause?: Error }) {
    super(`[tx-engine] ${message}`);
    this.name = 'ContractExecutionError';
    this.functionName = options?.functionName;
    this.cause = options?.cause;
  }
}

export class SimulationError extends Error {
  readonly code = 'SIMULATION_ERROR' as const;
  readonly functionName?: string;
  readonly cause?: Error;

  constructor(message: string, options?: { functionName?: string; cause?: Error }) {
    super(`[tx-engine] Simulation failed: ${message}`);
    this.name = 'SimulationError';
    this.functionName = options?.functionName;
    this.cause = options?.cause;
  }
}

export class GasEstimationError extends Error {
  readonly code = 'GAS_ESTIMATION_ERROR' as const;
  readonly cause?: Error;

  constructor(message: string, cause?: Error) {
    super(`[tx-engine] Gas estimation failed: ${message}`);
    this.name = 'GasEstimationError';
    this.cause = cause;
  }
}

export class TransactionTimeoutError extends Error {
  readonly code = 'TRANSACTION_TIMEOUT' as const;
  readonly hash?: string;

  constructor(hash?: string) {
    super(`[tx-engine] Transaction confirmation timed out${hash ? ` (hash: ${hash})` : ''}`);
    this.name = 'TransactionTimeoutError';
    this.hash = hash;
  }
}
