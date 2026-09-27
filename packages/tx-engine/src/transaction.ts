import type {
  PublicClient,
  WalletClient,
  SimulateContractParameters,
  EstimateContractGasParameters,
} from 'viem';

// ─── Revert reason extractor ─────────────────────────────────────────────────
// Walks the viem error chain to surface the human-readable revert reason
// (e.g. "ERC20: transfer amount exceeds balance") instead of a raw hex string.

function extractRevertReason(error: unknown): string {
  if (!error || typeof error !== 'object') return String(error);

  const e = error as Record<string, unknown>;

  // viem ContractFunctionRevertedError: .reason holds the require() string
  if (typeof e['reason'] === 'string' && e['reason']) return e['reason'];

  // Custom Solidity errors expose .data.errorName
  if (e['data'] && typeof e['data'] === 'object') {
    const data = e['data'] as Record<string, unknown>;
    if (typeof data['errorName'] === 'string' && data['errorName']) {
      const args = Array.isArray(data['args']) && data['args'].length
        ? `(${data['args'].join(', ')})`
        : '';
      return `${data['errorName']}${args}`;
    }
  }

  // viem BaseError always has a short, human-readable shortMessage
  if (typeof e['shortMessage'] === 'string' && e['shortMessage']) return e['shortMessage'];

  // Walk nested cause chain (viem wraps errors in cause chains)
  if (e['cause']) return extractRevertReason(e['cause']);

  return (error as Error).message ?? String(error);
}
import {
  ContractExecutionError,
  SimulationError,
  GasEstimationError,
} from './errors';
import type {
  ReadContractParams,
  WriteContractParams,
  TransactionResult,
  GasEstimate,
} from './types';

// ─── TransactionEngine ────────────────────────────────────────────────────────

/**
 * Handles the complete transaction lifecycle:
 *   read  → readContract via PublicClient
 *   write → simulate → writeContract → waitForReceipt
 *
 * Automatically handles:
 *   • ABI encoding / decoding (delegated to viem)
 *   • Gas estimation (via simulation)
 *   • Simulation before broadcast (catches reverts early)
 *   • Receipt polling
 */
export class TransactionEngine {
  constructor(
    private readonly publicClient: PublicClient,
    private readonly getWalletClient: () => WalletClient,
  ) {}

  // ─── Read ─────────────────────────────────────────────────────────────────

  /**
   * Execute a read-only contract call (view / pure functions).
   * Returns the decoded output — single values or tuples.
   */
  async read(params: ReadContractParams): Promise<unknown> {
    try {
      return await this.publicClient.readContract({
        address: params.address,
        abi: params.abi,
        functionName: params.functionName,
        args: params.args as readonly unknown[],
      });
    } catch (error) {
      throw new ContractExecutionError(
        `read(${params.functionName}) failed: ${extractRevertReason(error)}`,
        { functionName: params.functionName, cause: error as Error },
      );
    }
  }

  // ─── Write ────────────────────────────────────────────────────────────────

  /**
   * Execute a state-mutating contract call:
   *   1. Simulate the transaction (surfaces revert reasons before spending gas)
   *   2. Broadcast the signed transaction
   *   3. Wait for on-chain confirmation
   *
   * @returns { hash, receipt } — the tx hash and on-chain receipt
   */
  async write(params: WriteContractParams): Promise<TransactionResult> {
    const walletClient = this.getWalletClient();
    const account = walletClient.account;

    if (!account) {
      throw new ContractExecutionError(
        `write(${params.functionName}): wallet client has no account attached`,
        { functionName: params.functionName },
      );
    }

    // ── 0. Chain check — switch wallet before simulation so both run on the same chain ──
    const expectedChainId = this.publicClient.chain?.id;
    if (expectedChainId) {
      const walletChainId = await walletClient.getChainId();
      if (walletChainId !== expectedChainId) {
        try {
          await walletClient.switchChain({ id: expectedChainId });
        } catch {
          throw new ContractExecutionError(
            `write(${params.functionName}): wallet is on chain ${walletChainId}, ` +
            `expected ${expectedChainId}. Automatic switch failed — user must switch manually.`,
            { functionName: params.functionName },
          );
        }
      }
    }

    // ── 1. Simulate ──────────────────────────────────────────────────────────
    let request: any;
    try {
      const simulation = await this.publicClient.simulateContract({
        address: params.address,
        abi: params.abi,
        functionName: params.functionName,
        args: params.args as readonly unknown[],
        account: account as any,
        value: params.value,
        gas: params.gas,
      } as SimulateContractParameters);
      request = simulation.request;
    } catch (error) {
      throw new SimulationError(
        `${params.functionName}: ${extractRevertReason(error)}`,
        { functionName: params.functionName, cause: error as Error },
      );
    }

    // ── 2. Broadcast ─────────────────────────────────────────────────────────
    let hash: `0x${string}`;
    try {
      hash = await walletClient.writeContract(request);
    } catch (error) {
      throw new ContractExecutionError(
        `write(${params.functionName}) broadcast failed: ${(error as Error).message}`,
        { functionName: params.functionName, cause: error as Error },
      );
    }

    // ── 3. Wait for receipt ──────────────────────────────────────────────────
    let receipt: any;
    try {
      receipt = await this.publicClient.waitForTransactionReceipt({ hash });
    } catch (error) {
      throw new ContractExecutionError(
        `write(${params.functionName}) receipt wait failed: ${(error as Error).message}`,
        { functionName: params.functionName, cause: error as Error },
      );
    }

    return { hash, receipt };
  }

  // ─── Gas estimation ───────────────────────────────────────────────────────

  /**
   * Estimate gas for a write transaction.
   * Useful for displaying fee previews before the user confirms.
   */
  async estimateGas(params: WriteContractParams): Promise<GasEstimate> {
    const walletClient = this.getWalletClient();
    const account = walletClient.account;

    if (!account) {
      throw new GasEstimationError('Wallet client has no account attached');
    }

    try {
      const gas = await this.publicClient.estimateContractGas({
        address: params.address,
        abi: params.abi,
        functionName: params.functionName,
        args: params.args as readonly unknown[],
        account: account as any,
        value: params.value,
      } as EstimateContractGasParameters);

      // Optionally attach gas cost if we can fetch the current gas price
      let gasCost: bigint | undefined;
      try {
        const gasPrice = await this.publicClient.getGasPrice();
        gasCost = gas * gasPrice;
      } catch {
        // Gas price may not be available on all networks
      }

      return { gas, gasCost };
    } catch (error) {
      throw new GasEstimationError(extractRevertReason(error), error as Error);
    }
  }
}
