/**
 * Comprehensive TransactionEngine simulation tests.
 * Covers every method, param path, error class, and extractRevertReason branch
 * not addressed in transaction.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TransactionEngine } from '../src/transaction';
import {
  ContractExecutionError,
  SimulationError,
  GasEstimationError,
  TransactionTimeoutError,
} from '../src/errors';

// ─── Shared fixtures ──────────────────────────────────────────────────────────

const CONTRACT_ADDRESS = '0x0000000000000000000000000000000000000001' as const;
const CALLER_ADDRESS   = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as const;
const MOCK_HASH        = '0xdeadbeef00000000000000000000000000000000000000000000000000000001' as `0x${string}`;

const MOCK_RECEIPT = {
  transactionHash: MOCK_HASH,
  blockNumber: 100n,
  status: 'success',
} as any;

const ABI = [
  {
    type: 'function', name: 'balanceOf',
    stateMutability: 'view',
    inputs:  [{ name: 'account', type: 'address' }],
    outputs: [{ name: '',        type: 'uint256' }],
  },
  {
    type: 'function', name: 'transfer',
    stateMutability: 'nonpayable',
    inputs:  [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }],
    outputs: [{ name: '',   type: 'bool' }],
  },
  {
    type: 'function', name: 'deposit',
    stateMutability: 'payable',
    inputs:  [],
    outputs: [],
  },
] as const;

/** Build a fully-wired mock pair. All overrides are per-method. */
function makeClients(opts: {
  readContract?:             ReturnType<typeof vi.fn>;
  simulateContract?:         ReturnType<typeof vi.fn>;
  writeContract?:            ReturnType<typeof vi.fn>;
  waitForTransactionReceipt?: ReturnType<typeof vi.fn>;
  estimateContractGas?:      ReturnType<typeof vi.fn>;
  getGasPrice?:              ReturnType<typeof vi.fn>;
  accountAddress?:           string | null;
} = {}) {
  const publicClient = {
    readContract:             opts.readContract             ?? vi.fn().mockResolvedValue(1000n),
    simulateContract:         opts.simulateContract         ?? vi.fn().mockResolvedValue({ request: { fn: 'transfer' } }),
    waitForTransactionReceipt: opts.waitForTransactionReceipt ?? vi.fn().mockResolvedValue(MOCK_RECEIPT),
    estimateContractGas:      opts.estimateContractGas      ?? vi.fn().mockResolvedValue(21_000n),
    getGasPrice:              opts.getGasPrice              ?? vi.fn().mockResolvedValue(1_000_000_000n),
  } as any;

  const account = opts.accountAddress === null
    ? undefined
    : { address: opts.accountAddress ?? CALLER_ADDRESS };

  const walletClient = {
    account,
    writeContract: opts.writeContract ?? vi.fn().mockResolvedValue(MOCK_HASH),
  } as any;

  return { publicClient, walletClient };
}

function makeEngine(opts: Parameters<typeof makeClients>[0] = {}) {
  const { publicClient, walletClient } = makeClients(opts);
  const engine = new TransactionEngine(publicClient, () => walletClient);
  return { engine, publicClient, walletClient };
}

// ─────────────────────────────────────────────────────────────────────────────
// Error classes
// ─────────────────────────────────────────────────────────────────────────────

describe('Error classes', () => {
  describe('ContractExecutionError', () => {
    it('has code CONTRACT_EXECUTION_ERROR', () => {
      expect(new ContractExecutionError('oops').code).toBe('CONTRACT_EXECUTION_ERROR');
    });
    it('has correct name', () => {
      expect(new ContractExecutionError('oops').name).toBe('ContractExecutionError');
    });
    it('prefixes the message', () => {
      expect(new ContractExecutionError('oops').message).toContain('[tx-engine]');
    });
    it('stores functionName option', () => {
      const e = new ContractExecutionError('oops', { functionName: 'transfer' });
      expect(e.functionName).toBe('transfer');
    });
    it('stores cause option', () => {
      const cause = new Error('root cause');
      const e = new ContractExecutionError('oops', { cause });
      expect(e.cause).toBe(cause);
    });
    it('functionName is undefined when not supplied', () => {
      expect(new ContractExecutionError('oops').functionName).toBeUndefined();
    });
    it('instanceof Error', () => {
      expect(new ContractExecutionError('x')).toBeInstanceOf(Error);
    });
  });

  describe('SimulationError', () => {
    it('has code SIMULATION_ERROR', () => {
      expect(new SimulationError('bad').code).toBe('SIMULATION_ERROR');
    });
    it('has correct name', () => {
      expect(new SimulationError('bad').name).toBe('SimulationError');
    });
    it('includes "Simulation failed" in message', () => {
      expect(new SimulationError('bad').message).toContain('Simulation failed');
    });
    it('stores functionName option', () => {
      const e = new SimulationError('bad', { functionName: 'stake' });
      expect(e.functionName).toBe('stake');
    });
    it('stores cause option', () => {
      const cause = new Error('revert');
      const e = new SimulationError('bad', { cause });
      expect(e.cause).toBe(cause);
    });
  });

  describe('GasEstimationError', () => {
    it('has code GAS_ESTIMATION_ERROR', () => {
      expect(new GasEstimationError('no gas').code).toBe('GAS_ESTIMATION_ERROR');
    });
    it('has correct name', () => {
      expect(new GasEstimationError('x').name).toBe('GasEstimationError');
    });
    it('includes "Gas estimation failed" in message', () => {
      expect(new GasEstimationError('x').message).toContain('Gas estimation failed');
    });
    it('stores cause positional arg', () => {
      const cause = new Error('root');
      const e = new GasEstimationError('x', cause);
      expect(e.cause).toBe(cause);
    });
  });

  describe('TransactionTimeoutError', () => {
    it('has code TRANSACTION_TIMEOUT', () => {
      expect(new TransactionTimeoutError().code).toBe('TRANSACTION_TIMEOUT');
    });
    it('has correct name', () => {
      expect(new TransactionTimeoutError().name).toBe('TransactionTimeoutError');
    });
    it('includes hash in message when provided', () => {
      const e = new TransactionTimeoutError('0xabc');
      expect(e.message).toContain('0xabc');
      expect(e.hash).toBe('0xabc');
    });
    it('omits hash from message when not provided', () => {
      expect(new TransactionTimeoutError().hash).toBeUndefined();
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// read()
// ─────────────────────────────────────────────────────────────────────────────

describe('read()', () => {
  it('passes address, abi, functionName, and args to readContract', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [CALLER_ADDRESS] });
    expect(publicClient.readContract).toHaveBeenCalledWith({
      address: CONTRACT_ADDRESS,
      abi: ABI,
      functionName: 'balanceOf',
      args: [CALLER_ADDRESS],
    });
  });

  it('returns the decoded value from readContract', async () => {
    const { engine } = makeEngine({ readContract: vi.fn().mockResolvedValue(42n) });
    const result = await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    expect(result).toBe(42n);
  });

  it('works with an empty args array', async () => {
    const { engine, publicClient } = makeEngine({ readContract: vi.fn().mockResolvedValue('hello') });
    const result = await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    expect(result).toBe('hello');
    expect(publicClient.readContract).toHaveBeenCalledWith(expect.objectContaining({ args: [] }));
  });

  it('wraps errors in ContractExecutionError with functionName attached', async () => {
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(new Error('revert')) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ContractExecutionError);
      expect((e as ContractExecutionError).functionName).toBe('balanceOf');
    }
  });

  it('attaches the original error as cause', async () => {
    const root = new Error('original');
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(root) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as ContractExecutionError).cause).toBe(root);
    }
  });

  // extractRevertReason branches ─────────────────────────────────────────────

  it('extracts .reason string from a viem ContractFunctionRevertedError', async () => {
    const viemError = Object.assign(new Error('raw hex'), { reason: 'ERC20: insufficient balance' });
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(viemError) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('ERC20: insufficient balance');
    }
  });

  it('extracts .data.errorName without args', async () => {
    const viemError = Object.assign(new Error('raw'), { data: { errorName: 'InsufficientAllowance' } });
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(viemError) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('InsufficientAllowance');
    }
  });

  it('extracts .data.errorName with args formatted as "(arg1, arg2)"', async () => {
    const viemError = Object.assign(new Error('raw'), {
      data: { errorName: 'InvalidAmount', args: [100, 200] },
    });
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(viemError) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('InvalidAmount(100, 200)');
    }
  });

  it('extracts .shortMessage when present', async () => {
    const viemError = Object.assign(new Error('raw'), { shortMessage: 'execution reverted' });
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(viemError) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('execution reverted');
    }
  });

  it('walks nested .cause chain to find the reason', async () => {
    const root  = Object.assign(new Error('root'), { reason: 'Unauthorized' });
    const outer = Object.assign(new Error('outer'), { cause: root });
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(outer) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('Unauthorized');
    }
  });

  it('falls back to error.message when no structured fields', async () => {
    const plain = new Error('plain error message');
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue(plain) });
    try {
      await engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('plain error message');
    }
  });

  it('handles non-object thrown values (e.g. a string)', async () => {
    const { engine } = makeEngine({ readContract: vi.fn().mockRejectedValue('string error') });
    await expect(
      engine.read({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'balanceOf', args: [] }),
    ).rejects.toBeInstanceOf(ContractExecutionError);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// write()
// ─────────────────────────────────────────────────────────────────────────────

describe('write()', () => {
  it('throws ContractExecutionError immediately when wallet has no account', async () => {
    const { engine } = makeEngine({ accountAddress: null });
    await expect(
      engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow(ContractExecutionError);
  });

  it('no-account error carries the functionName', async () => {
    const { engine } = makeEngine({ accountAddress: null });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as ContractExecutionError).functionName).toBe('transfer');
    }
  });

  it('passes value to simulateContract for payable calls', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.write({
      address: CONTRACT_ADDRESS, abi: ABI as any,
      functionName: 'deposit', args: [], value: 1_000_000_000_000_000_000n,
    });
    expect(publicClient.simulateContract).toHaveBeenCalledWith(
      expect.objectContaining({ value: 1_000_000_000_000_000_000n }),
    );
  });

  it('passes gas override to simulateContract', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.write({
      address: CONTRACT_ADDRESS, abi: ABI as any,
      functionName: 'transfer', args: [], gas: 50_000n,
    });
    expect(publicClient.simulateContract).toHaveBeenCalledWith(
      expect.objectContaining({ gas: 50_000n }),
    );
  });

  it('passes account to simulateContract', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    expect(publicClient.simulateContract).toHaveBeenCalledWith(
      expect.objectContaining({ account: { address: CALLER_ADDRESS } }),
    );
  });

  it('the simulated request object is forwarded to walletClient.writeContract', async () => {
    const fakeRequest = { fn: 'transfer', nonce: 7 };
    const { engine, walletClient } = makeEngine({
      simulateContract: vi.fn().mockResolvedValue({ request: fakeRequest }),
    });
    await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    expect(walletClient.writeContract).toHaveBeenCalledWith(fakeRequest);
  });

  it('returned hash matches what walletClient.writeContract resolved with', async () => {
    const { engine } = makeEngine();
    const { hash } = await engine.write({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [],
    });
    expect(hash).toBe(MOCK_HASH);
  });

  it('passes the hash to waitForTransactionReceipt', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    expect(publicClient.waitForTransactionReceipt).toHaveBeenCalledWith({ hash: MOCK_HASH });
  });

  it('returned receipt matches waitForTransactionReceipt result', async () => {
    const { engine } = makeEngine();
    const { receipt } = await engine.write({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [],
    });
    expect(receipt).toEqual(MOCK_RECEIPT);
  });

  it('SimulationError carries the functionName', async () => {
    const { engine } = makeEngine({
      simulateContract: vi.fn().mockRejectedValue(new Error('revert: NotOwner')),
    });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect(e).toBeInstanceOf(SimulationError);
      expect((e as SimulationError).functionName).toBe('transfer');
    }
  });

  it('SimulationError carries the original cause', async () => {
    const root = new Error('revert');
    const { engine } = makeEngine({ simulateContract: vi.fn().mockRejectedValue(root) });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as SimulationError).cause).toBe(root);
    }
  });

  it('SimulationError message contains extracted revert reason (.reason field)', async () => {
    const err = Object.assign(new Error('raw'), { reason: 'ERC20: transfer amount exceeds balance' });
    const { engine } = makeEngine({ simulateContract: vi.fn().mockRejectedValue(err) });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('ERC20: transfer amount exceeds balance');
    }
  });

  it('SimulationError message contains custom Solidity errorName', async () => {
    const err = Object.assign(new Error('raw'), { data: { errorName: 'Unauthorized', args: [] } });
    const { engine } = makeEngine({ simulateContract: vi.fn().mockRejectedValue(err) });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('Unauthorized');
    }
  });

  it('broadcast failure throws ContractExecutionError (not SimulationError)', async () => {
    const { engine } = makeEngine({
      writeContract: vi.fn().mockRejectedValue(new Error('user rejected')),
    });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect(e).toBeInstanceOf(ContractExecutionError);
      expect(e).not.toBeInstanceOf(SimulationError);
    }
  });

  it('broadcast ContractExecutionError carries functionName', async () => {
    const { engine } = makeEngine({
      writeContract: vi.fn().mockRejectedValue(new Error('user rejected')),
    });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as ContractExecutionError).functionName).toBe('transfer');
    }
  });

  it('receipt-wait failure throws ContractExecutionError', async () => {
    const { engine } = makeEngine({
      waitForTransactionReceipt: vi.fn().mockRejectedValue(new Error('timeout')),
    });
    await expect(
      engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow(ContractExecutionError);
  });

  it('receipt-wait ContractExecutionError carries functionName', async () => {
    const { engine } = makeEngine({
      waitForTransactionReceipt: vi.fn().mockRejectedValue(new Error('timeout')),
    });
    try {
      await engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as ContractExecutionError).functionName).toBe('transfer');
    }
  });

  it('writeContract is NOT called when simulation fails', async () => {
    const { engine, walletClient } = makeEngine({
      simulateContract: vi.fn().mockRejectedValue(new Error('revert')),
    });
    await expect(
      engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow();
    expect(walletClient.writeContract).not.toHaveBeenCalled();
  });

  it('waitForTransactionReceipt is NOT called when broadcast fails', async () => {
    const { engine, publicClient } = makeEngine({
      writeContract: vi.fn().mockRejectedValue(new Error('rejected')),
    });
    await expect(
      engine.write({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow();
    expect(publicClient.waitForTransactionReceipt).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// estimateGas()
// ─────────────────────────────────────────────────────────────────────────────

describe('estimateGas()', () => {
  it('returns the gas value from estimateContractGas', async () => {
    const { engine } = makeEngine({ estimateContractGas: vi.fn().mockResolvedValue(55_000n) });
    const { gas } = await engine.estimateGas({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [],
    });
    expect(gas).toBe(55_000n);
  });

  it('computes gasCost as gas × gasPrice', async () => {
    const { engine } = makeEngine({
      estimateContractGas: vi.fn().mockResolvedValue(21_000n),
      getGasPrice:         vi.fn().mockResolvedValue(2_000_000_000n),
    });
    const { gasCost } = await engine.estimateGas({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [],
    });
    expect(gasCost).toBe(21_000n * 2_000_000_000n);
  });

  it('gasCost is undefined when getGasPrice fails', async () => {
    const { engine } = makeEngine({
      getGasPrice: vi.fn().mockRejectedValue(new Error('unsupported')),
    });
    const { gas, gasCost } = await engine.estimateGas({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [],
    });
    expect(gas).toBe(21_000n);
    expect(gasCost).toBeUndefined();
  });

  it('passes value to estimateContractGas for payable calls', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.estimateGas({
      address: CONTRACT_ADDRESS, abi: ABI as any,
      functionName: 'deposit', args: [], value: 500_000_000_000_000_000n,
    });
    expect(publicClient.estimateContractGas).toHaveBeenCalledWith(
      expect.objectContaining({ value: 500_000_000_000_000_000n }),
    );
  });

  it('passes account to estimateContractGas', async () => {
    const { engine, publicClient } = makeEngine();
    await engine.estimateGas({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [],
    });
    expect(publicClient.estimateContractGas).toHaveBeenCalledWith(
      expect.objectContaining({ account: { address: CALLER_ADDRESS } }),
    );
  });

  it('throws GasEstimationError when wallet has no account', async () => {
    const { engine } = makeEngine({ accountAddress: null });
    await expect(
      engine.estimateGas({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow(GasEstimationError);
  });

  it('throws GasEstimationError when estimateContractGas fails', async () => {
    const { engine } = makeEngine({
      estimateContractGas: vi.fn().mockRejectedValue(new Error('out of gas')),
    });
    await expect(
      engine.estimateGas({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow(GasEstimationError);
  });

  it('GasEstimationError carries the original cause', async () => {
    const root = new Error('estimation failed');
    const { engine } = makeEngine({
      estimateContractGas: vi.fn().mockRejectedValue(root),
    });
    try {
      await engine.estimateGas({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as GasEstimationError).cause).toBe(root);
    }
  });

  it('GasEstimationError message contains extracted revert reason', async () => {
    const err = Object.assign(new Error('raw'), { reason: 'SafeERC20: low-level call failed' });
    const { engine } = makeEngine({ estimateContractGas: vi.fn().mockRejectedValue(err) });
    try {
      await engine.estimateGas({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] });
    } catch (e) {
      expect((e as Error).message).toContain('SafeERC20: low-level call failed');
    }
  });

  it('getGasPrice is not called when estimateContractGas throws', async () => {
    const { engine, publicClient } = makeEngine({
      estimateContractGas: vi.fn().mockRejectedValue(new Error('fail')),
    });
    await expect(
      engine.estimateGas({ address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer', args: [] }),
    ).rejects.toThrow();
    expect(publicClient.getGasPrice).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TransactionConfig — types defined but not yet wired into the engine
// ─────────────────────────────────────────────────────────────────────────────

describe('TransactionConfig (types only — not yet implemented in engine)', () => {
  it('simulate: false field is accepted by the type system without error', async () => {
    // If the engine ignores it, simulation still runs — just verify no type error and no crash
    const { engine, publicClient } = makeEngine();
    await engine.write({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer',
      args: [], config: { simulate: false },
    });
    // Engine currently always simulates — config.simulate is not read yet
    expect(publicClient.simulateContract).toHaveBeenCalled();
  });

  it('gasBuffer field is accepted by the type system without error', async () => {
    const { engine } = makeEngine();
    const { gas } = await engine.estimateGas({
      address: CONTRACT_ADDRESS, abi: ABI as any, functionName: 'transfer',
      args: [], config: { gasBuffer: 1.2 },
    });
    // Engine does not apply the buffer yet — raw gas is returned
    expect(gas).toBe(21_000n);
  });
});
