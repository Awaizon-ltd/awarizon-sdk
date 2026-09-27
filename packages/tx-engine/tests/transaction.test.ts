import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TransactionEngine } from '../src/transaction';
import {
  ContractExecutionError,
  SimulationError,
} from '../src/errors';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const MOCK_RECEIPT = {
  transactionHash: '0xabc123',
  blockNumber: 1n,
  status: 'success',
} as any;

function makeClients(overrides?: {
  readContract?: ReturnType<typeof vi.fn>;
  simulateContract?: ReturnType<typeof vi.fn>;
  writeContract?: ReturnType<typeof vi.fn>;
  waitForTransactionReceipt?: ReturnType<typeof vi.fn>;
}) {
  const publicClient = {
    readContract: overrides?.readContract ?? vi.fn().mockResolvedValue(1000n),
    simulateContract:
      overrides?.simulateContract ??
      vi.fn().mockResolvedValue({ request: { functionName: 'transfer', args: [] } }),
    waitForTransactionReceipt:
      overrides?.waitForTransactionReceipt ?? vi.fn().mockResolvedValue(MOCK_RECEIPT),
    estimateContractGas: vi.fn().mockResolvedValue(21000n),
    getGasPrice: vi.fn().mockResolvedValue(1_000_000_000n),
  } as any;

  const walletClient = {
    account: { address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' },
    writeContract:
      overrides?.writeContract ??
      vi.fn().mockResolvedValue('0xdeadbeef000000000000000000000000000000000000000000000000000000001'),
  } as any;

  return { publicClient, walletClient };
}

const MINIMAL_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'transfer',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

const CONTRACT_ADDRESS = '0x0000000000000000000000000000000000000001' as const;

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('TransactionEngine', () => {
  describe('read()', () => {
    it('calls publicClient.readContract with correct params', async () => {
      const { publicClient, walletClient } = makeClients();
      const engine = new TransactionEngine(publicClient, () => walletClient);

      const result = await engine.read({
        address: CONTRACT_ADDRESS,
        abi: MINIMAL_ABI as any,
        functionName: 'balanceOf',
        args: ['0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'],
      });

      expect(result).toBe(1000n);
      expect(publicClient.readContract).toHaveBeenCalledWith({
        address: CONTRACT_ADDRESS,
        abi: MINIMAL_ABI,
        functionName: 'balanceOf',
        args: ['0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'],
      });
    });

    it('wraps readContract errors in ContractExecutionError', async () => {
      const { publicClient, walletClient } = makeClients({
        readContract: vi.fn().mockRejectedValue(new Error('revert: Unauthorized')),
      });
      const engine = new TransactionEngine(publicClient, () => walletClient);

      await expect(
        engine.read({ address: CONTRACT_ADDRESS, abi: MINIMAL_ABI as any, functionName: 'balanceOf', args: [] }),
      ).rejects.toThrow(ContractExecutionError);
    });
  });

  describe('write()', () => {
    it('returns hash and receipt on success', async () => {
      const { publicClient, walletClient } = makeClients();
      const engine = new TransactionEngine(publicClient, () => walletClient);

      const result = await engine.write({
        address: CONTRACT_ADDRESS,
        abi: MINIMAL_ABI as any,
        functionName: 'transfer',
        args: ['0x70997970C51812dc3A010C7d01b50e0d17dc79C8', 1000n],
      });

      expect(result.hash).toBeDefined();
      expect(result.receipt).toEqual(MOCK_RECEIPT);
    });

    it('calls simulateContract before writeContract', async () => {
      const { publicClient, walletClient } = makeClients();
      const engine = new TransactionEngine(publicClient, () => walletClient);

      await engine.write({
        address: CONTRACT_ADDRESS,
        abi: MINIMAL_ABI as any,
        functionName: 'transfer',
        args: ['0x70997970C51812dc3A010C7d01b50e0d17dc79C8', 1000n],
      });

      expect(publicClient.simulateContract).toHaveBeenCalled();
      expect(walletClient.writeContract).toHaveBeenCalled();
    });

    it('throws SimulationError when simulation fails', async () => {
      const { publicClient, walletClient } = makeClients({
        simulateContract: vi.fn().mockRejectedValue(new Error('execution reverted: InsufficientBalance')),
      });
      const engine = new TransactionEngine(publicClient, () => walletClient);

      await expect(
        engine.write({ address: CONTRACT_ADDRESS, abi: MINIMAL_ABI as any, functionName: 'transfer', args: [] }),
      ).rejects.toThrow(SimulationError);
    });

    it('throws ContractExecutionError when broadcast fails', async () => {
      const { publicClient, walletClient } = makeClients({
        writeContract: vi.fn().mockRejectedValue(new Error('user rejected')),
      });
      const engine = new TransactionEngine(publicClient, () => walletClient);

      await expect(
        engine.write({ address: CONTRACT_ADDRESS, abi: MINIMAL_ABI as any, functionName: 'transfer', args: [] }),
      ).rejects.toThrow(ContractExecutionError);
    });
  });

  describe('estimateGas()', () => {
    it('returns gas estimate and cost', async () => {
      const { publicClient, walletClient } = makeClients();
      const engine = new TransactionEngine(publicClient, () => walletClient);

      const estimate = await engine.estimateGas({
        address: CONTRACT_ADDRESS,
        abi: MINIMAL_ABI as any,
        functionName: 'transfer',
        args: ['0x70997970C51812dc3A010C7d01b50e0d17dc79C8', 1000n],
      });

      expect(estimate.gas).toBe(21000n);
      expect(estimate.gasCost).toBe(21000n * 1_000_000_000n);
    });
  });
});
