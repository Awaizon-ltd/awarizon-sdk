import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { contract } from '../src/contract';
import type { CallDescriptor, BoundMethod } from '../src/contract';
import { useRead } from '../src/hooks/useRead';
import { useWrite } from '../src/hooks/useWrite';
import { AwarizonProvider } from '../src/provider';
import type { AwarizonWeb3 } from '@awarizon/web3';
import type { Abi } from 'viem';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ADDR = '0x1234567890123456789012345678901234567890' as const;
const ABI: Abi = [
  { name: 'name',       type: 'function', inputs: [],                                                    outputs: [{ type: 'string' }],  stateMutability: 'view' },
  { name: 'symbol',     type: 'function', inputs: [],                                                    outputs: [{ type: 'string' }],  stateMutability: 'view' },
  { name: 'balanceOf',  type: 'function', inputs: [{ name: 'owner', type: 'address' }],                  outputs: [{ type: 'uint256' }], stateMutability: 'view' },
  { name: 'transfer',   type: 'function', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }], stateMutability: 'nonpayable' },
  { name: 'Transfer',   type: 'event',    inputs: [],                                                    anonymous: false },
] as const;

// minimal SDK mock: contract() resolves with a fake instance
function makeSDK(contractInstance?: Record<string, unknown>): AwarizonWeb3 {
  const instance = contractInstance ?? {
    name:      vi.fn().mockResolvedValue('MyToken'),
    symbol:    vi.fn().mockResolvedValue('MTK'),
    balanceOf: vi.fn().mockResolvedValue(1000n),
    transfer:  vi.fn().mockResolvedValue({ hash: '0xabc', receipt: {} }),
  };
  return {
    chain: { id: 1, name: 'Ethereum' },
    onSdkChainChange: vi.fn(() => () => {}),
    contract: vi.fn().mockResolvedValue(instance),
  } as unknown as AwarizonWeb3;
}

function wrapper(sdk: AwarizonWeb3) {
  return ({ children }: { children: React.ReactNode }) => (
    <AwarizonProvider awarizon={sdk}>{children}</AwarizonProvider>
  );
}

// ─── contract() ───────────────────────────────────────────────────────────────

describe('contract()', () => {
  it('returns an object with one key per ABI function', () => {
    const ref = contract(ADDR, ABI);
    expect(typeof ref.name).toBe('function');
    expect(typeof ref.symbol).toBe('function');
    expect(typeof ref.balanceOf).toBe('function');
    expect(typeof ref.transfer).toBe('function');
  });

  it('does NOT include event entries on the ref', () => {
    const ref = contract(ADDR, ABI);
    expect((ref as any).Transfer).toBeUndefined();
  });

  it('calling a method returns a CallDescriptor with address, abi, method, args', () => {
    const ref = contract(ADDR, ABI);
    const desc: CallDescriptor = ref.balanceOf('0xuser');
    expect(desc.address).toBe(ADDR);
    expect(desc.abi).toBe(ABI);
    expect(desc.method).toBe('balanceOf');
    expect(desc.args).toEqual(['0xuser']);
  });

  it('calling with no args sets args to []', () => {
    const ref = contract(ADDR, ABI);
    const desc = ref.name();
    expect(desc.args).toEqual([]);
  });

  it('calling with multiple args captures all of them', () => {
    const ref = contract(ADDR, ABI);
    const desc = ref.transfer('0xto', 500n);
    expect(desc.args).toEqual(['0xto', 500n]);
  });

  it('each method carries address, abi, method as own properties for useWrite()', () => {
    const ref = contract(ADDR, ABI);
    const method: BoundMethod = ref.transfer;
    expect(method.address).toBe(ADDR);
    expect(method.abi).toBe(ABI);
    expect(method.method).toBe('transfer');
  });

  it('un-called method is a function (to be passed directly to useWrite)', () => {
    const ref = contract(ADDR, ABI);
    expect(typeof ref.transfer).toBe('function');
  });

  it('different contracts with different addresses produce different descriptors', () => {
    const ADDR2 = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const;
    const ref1 = contract(ADDR, ABI);
    const ref2 = contract(ADDR2, ABI);
    expect(ref1.name().address).toBe(ADDR);
    expect(ref2.name().address).toBe(ADDR2);
  });

  it('ABI with no functions returns an empty-ish ref without throwing', () => {
    const emptyAbi: Abi = [{ name: 'Transfer', type: 'event', inputs: [], anonymous: false }];
    expect(() => contract(ADDR, emptyAbi)).not.toThrow();
    const ref = contract(ADDR, emptyAbi);
    expect((ref as any).Transfer).toBeUndefined();
  });

  it('duplicate function names in ABI — first definition wins, does not throw', () => {
    const overloadedAbi: Abi = [
      { name: 'foo', type: 'function', inputs: [],                           outputs: [{ type: 'uint256' }], stateMutability: 'view' },
      { name: 'foo', type: 'function', inputs: [{ type: 'address' }],        outputs: [{ type: 'uint256' }], stateMutability: 'view' },
    ] as const;
    const ref = contract(ADDR, overloadedAbi);
    expect(typeof ref.foo).toBe('function');
  });

  it('multiple calls produce independent descriptors (no shared state)', () => {
    const ref = contract(ADDR, ABI);
    const d1 = ref.balanceOf('0xaaa');
    const d2 = ref.balanceOf('0xbbb');
    expect(d1.args).toEqual(['0xaaa']);
    expect(d2.args).toEqual(['0xbbb']);
  });
});

// ─── useRead() ────────────────────────────────────────────────────────────────

describe('useRead()', () => {
  it('fetches data from the contract method described by the CallDescriptor', async () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useRead<string>(ref.name()),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});

    expect(result.current.data).toBe('MyToken');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('passes args from the descriptor to the contract method', async () => {
    const balanceOfFn = vi.fn().mockResolvedValue(999n);
    const sdk = makeSDK({ balanceOf: balanceOfFn, name: vi.fn(), symbol: vi.fn(), transfer: vi.fn() });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useRead<bigint>(ref.balanceOf('0xuser')),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});

    expect(balanceOfFn).toHaveBeenCalledWith('0xuser');
    expect(result.current.data).toBe(999n);
  });

  it('forwards pollingInterval to the underlying hook', async () => {
    vi.useFakeTimers();
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useRead<string>(ref.name(), { pollingInterval: 200 }),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});
    const callsAfterMount = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    await act(async () => { vi.advanceTimersByTime(200); });
    expect((sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(callsAfterMount);

    vi.useRealTimers();
  });

  it('exposes error when the method fails', async () => {
    const sdk = makeSDK({ name: vi.fn().mockRejectedValue(new Error('revert: paused')) });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useRead<string>(ref.name()),
      { wrapper: wrapper(sdk) },
    );
    await act(async () => {});

    expect(result.current.data).toBeNull();
    expect(result.current.error?.message).toBe('revert: paused');
  });

  it('starts loading while the contract is being fetched', () => {
    // contract() never resolves → perpetual loading state
    const sdk = {
      chain: { id: 1, name: 'Ethereum' },
      onSdkChainChange: vi.fn(() => () => {}),
      contract: vi.fn(() => new Promise(() => {})),
    } as unknown as AwarizonWeb3;
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useRead<string>(ref.name()),
      { wrapper: wrapper(sdk) },
    );

    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeNull();
  });

  it('different contract refs use their own address/abi in the SDK call', async () => {
    const ADDR2 = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as const;
    const sdk = makeSDK();
    const ref1 = contract(ADDR, ABI);
    const ref2 = contract(ADDR2, ABI);

    const { result: r1 } = renderHook(() => useRead<string>(ref1.name()), { wrapper: wrapper(sdk) });
    const { result: r2 } = renderHook(() => useRead<string>(ref2.name()), { wrapper: wrapper(sdk) });

    await act(async () => {});

    const calls = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls;
    const addresses = calls.map((c: [{ address: string }]) => c[0].address);
    expect(addresses).toContain(ADDR);
    expect(addresses).toContain(ADDR2);
  });
});

// ─── useWrite() ───────────────────────────────────────────────────────────────

describe('useWrite()', () => {
  it('executes the bound method when write() is called', async () => {
    const tx = { hash: '0x1', receipt: {} };
    const transferFn = vi.fn().mockResolvedValue(tx);
    const sdk = makeSDK({ transfer: transferFn, name: vi.fn(), symbol: vi.fn(), balanceOf: vi.fn() });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useWrite(ref.transfer),
      { wrapper: wrapper(sdk) },
    );

    let returned: unknown;
    await act(async () => { returned = await result.current.write('0xRec', 100n); });

    expect(returned).toBe(tx);
    expect(transferFn).toHaveBeenCalledWith('0xRec', 100n);
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.result).toBe(tx);
  });

  it('starts with idle state — no loading, no success, no error', () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useWrite(ref.transfer),
      { wrapper: wrapper(sdk) },
    );

    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('sets error and re-throws when the contract method rejects', async () => {
    const sdk = makeSDK({ transfer: vi.fn().mockRejectedValue(new Error('out of gas')) });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useWrite(ref.transfer),
      { wrapper: wrapper(sdk) },
    );

    let thrown: Error | undefined;
    await act(async () => {
      try { await result.current.write('0xRec', 50n); } catch (e) { thrown = e as Error; }
    });

    expect(thrown?.message).toBe('out of gas');
    expect(result.current.error?.message).toBe('out of gas');
    expect(result.current.isSuccess).toBe(false);
  });

  it('reset() clears all state after a successful write', async () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(
      () => useWrite(ref.transfer),
      { wrapper: wrapper(sdk) },
    );

    await act(async () => { await result.current.write('0xRec', 1n); });
    expect(result.current.isSuccess).toBe(true);

    act(() => { result.current.reset(); });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('write identity is stable across re-renders (contract ref is module-level)', async () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result, rerender } = renderHook(
      () => useWrite(ref.transfer),
      { wrapper: wrapper(sdk) },
    );
    const write1 = result.current.write;
    rerender();
    const write2 = result.current.write;
    expect(write1).toBe(write2);
  });
});
