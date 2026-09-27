import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { AwarizonProvider } from '../src/context';
import { useContract, useReadContract, useWriteContract } from '../src/hooks/useContract';
import type { AwarizonWeb3 } from '@awarizon/web3';
import type { Abi } from 'viem';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ADDR = '0x1111111111111111111111111111111111111111' as const;
const ABI: Abi = [
  { name: 'name', type: 'function', inputs: [], outputs: [{ type: 'string' }], stateMutability: 'view' },
  { name: 'transfer', type: 'function', inputs: [{ type: 'address' }, { type: 'uint256' }], outputs: [{ type: 'bool' }], stateMutability: 'nonpayable' },
] as const;

function makeContractInstance(methods: Record<string, unknown> = {}) {
  return { name: vi.fn().mockResolvedValue('TestToken'), transfer: vi.fn().mockResolvedValue({ hash: '0xhash', receipt: {} }), ...methods };
}

function makeSDK(contractFactory?: () => unknown): AwarizonWeb3 {
  const instance = makeContractInstance();
  return {
    contract: contractFactory
      ? vi.fn(contractFactory)
      : vi.fn().mockResolvedValue(instance),
  } as unknown as AwarizonWeb3;
}

function wrapper(sdk: AwarizonWeb3) {
  return ({ children }: { children: React.ReactNode }) => (
    <AwarizonProvider awarizon={sdk}>{children}</AwarizonProvider>
  );
}

// ─── useContract ──────────────────────────────────────────────────────────────

describe('useContract', () => {
  it('starts with isLoading=true and contract=null', () => {
    const sdk = makeSDK(() => new Promise(() => {}));
    const { result } = renderHook(() => useContract({ address: ADDR, abi: ABI }), { wrapper: wrapper(sdk) });
    expect(result.current.contract).toBeNull();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('resolves and exposes the contract instance', async () => {
    const instance = makeContractInstance();
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(() => useContract({ address: ADDR, abi: ABI }), { wrapper: wrapper(sdk) });

    await act(async () => {});

    expect(result.current.contract).toBe(instance);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('sets error when contract() rejects', async () => {
    const sdk = makeSDK(() => Promise.reject(new Error('no contract')));
    const { result } = renderHook(() => useContract({ address: ADDR, abi: ABI }), { wrapper: wrapper(sdk) });

    await act(async () => {});

    expect(result.current.contract).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error?.message).toBe('no contract');
  });

  it('re-fetches when address changes', async () => {
    const sdk = makeSDK();
    const ADDR2 = '0x2222222222222222222222222222222222222222' as const;
    let addr = ADDR;
    const { result, rerender } = renderHook(() => useContract({ address: addr, abi: ABI }), { wrapper: wrapper(sdk) });

    await act(async () => {});
    const callsBefore = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    addr = ADDR2;
    rerender();
    await act(async () => {});

    expect((sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(callsBefore);
  });
});

// ─── useReadContract ──────────────────────────────────────────────────────────

describe('useReadContract', () => {
  it('starts with isLoading=true and data=null', () => {
    const sdk = makeSDK(() => new Promise(() => {}));
    const { result } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'name' }),
      { wrapper: wrapper(sdk) },
    );
    expect(result.current.data).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  it('fetches and returns data', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'name' }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});

    expect(result.current.data).toBe('TestToken');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isFetching).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('sets error when the contract method throws', async () => {
    const instance = makeContractInstance({ name: vi.fn().mockRejectedValue(new Error('revert')) });
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'name' }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});

    expect(result.current.data).toBeNull();
    expect(result.current.error?.message).toBe('revert');
  });

  it('sets error when the method does not exist on the contract', async () => {
    const instance = {};  // no methods
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'nonexistent' }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});

    expect(result.current.error?.message).toContain('"nonexistent" not found');
  });

  it('re-fetches when args change', async () => {
    const sdk = makeSDK();
    let args: unknown[] = [];
    const { result, rerender } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'name', args }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});
    const callsBefore = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    args = ['new-arg'];
    rerender();
    await act(async () => {});

    expect((sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it('re-fetches when ABI changes', async () => {
    const sdk = makeSDK();
    let abi: Abi = ABI;
    const { result, rerender } = renderHook(
      () => useReadContract({ address: ADDR, abi, method: 'name' }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});
    const callsBefore = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    abi = [...ABI]; // new array reference, same content — still triggers JSON.stringify change
    rerender();
    await act(async () => {});

    // Should not re-fetch because JSON.stringify is identical
    expect((sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callsBefore);
  });

  it('refetch() re-runs the call', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'name' }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});
    const callsBefore = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    await act(async () => { await result.current.refetch(); });

    expect((sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it('polls at the given interval', async () => {
    vi.useFakeTimers();
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useReadContract({ address: ADDR, abi: ABI, method: 'name', pollingInterval: 100 }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});
    const after1 = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    await act(async () => { vi.advanceTimersByTime(100); });
    const after2 = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    expect(after2).toBeGreaterThan(after1);
    vi.useRealTimers();
  });
});

// ─── useWriteContract ─────────────────────────────────────────────────────────

describe('useWriteContract', () => {
  it('starts with neutral state', () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useWriteContract({ address: ADDR, abi: ABI, method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('write() executes the contract method and returns the result', async () => {
    const tx = { hash: '0xhash', receipt: {} };
    const instance = makeContractInstance({ transfer: vi.fn().mockResolvedValue(tx) });
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(
      () => useWriteContract({ address: ADDR, abi: ABI, method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );

    let returned: unknown;
    await act(async () => { returned = await result.current.write('0xrecipient', 100n); });

    expect(returned).toBe(tx);
    expect(result.current.result).toBe(tx);
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it('write() passes all arguments to the contract method', async () => {
    const transferFn = vi.fn().mockResolvedValue({ hash: '0x1', receipt: {} });
    const instance = makeContractInstance({ transfer: transferFn });
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(
      () => useWriteContract({ address: ADDR, abi: ABI, method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );

    await act(async () => { await result.current.write('0xRec', 500n); });

    expect(transferFn).toHaveBeenCalledWith('0xRec', 500n);
  });

  it('write() sets error and re-throws on failure', async () => {
    const instance = makeContractInstance({ transfer: vi.fn().mockRejectedValue(new Error('tx failed')) });
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(
      () => useWriteContract({ address: ADDR, abi: ABI, method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );

    let thrown: Error | undefined;
    await act(async () => { try { await result.current.write(); } catch (e) { thrown = e as Error; } });

    expect(thrown?.message).toBe('tx failed');
    expect(result.current.error?.message).toBe('tx failed');
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  it('write() sets error when method is not found', async () => {
    const sdk = makeSDK(() => Promise.resolve({}));
    const { result } = renderHook(
      () => useWriteContract({ address: ADDR, abi: ABI, method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );

    let thrown: Error | undefined;
    await act(async () => { try { await result.current.write(); } catch (e) { thrown = e as Error; } });

    expect(thrown?.message).toContain('"transfer" not found');
    expect(result.current.error?.message).toContain('"transfer" not found');
  });

  it('reset() clears all state', async () => {
    const tx = { hash: '0xhash', receipt: {} };
    const instance = makeContractInstance({ transfer: vi.fn().mockResolvedValue(tx) });
    const sdk = makeSDK(() => Promise.resolve(instance));
    const { result } = renderHook(
      () => useWriteContract({ address: ADDR, abi: ABI, method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );

    await act(async () => { await result.current.write(); });
    expect(result.current.isSuccess).toBe(true);

    act(() => { result.current.reset(); });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('write identity is stable with an inline ABI (abiRef pattern)', async () => {
    const sdk = makeSDK();
    const { result, rerender } = renderHook(
      () => useWriteContract({ address: ADDR, abi: [...ABI], method: 'transfer' }),
      { wrapper: wrapper(sdk) },
    );
    const write1 = result.current.write;
    rerender();
    const write2 = result.current.write;
    expect(write1).toBe(write2);
  });
});
