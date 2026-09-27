import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { contract } from '../src/contract';
import type { CallDescriptor, BoundMethod } from '../src/contract';
import { useRead } from '../src/hooks/useRead';
import { useWrite } from '../src/hooks/useWrite';
import { AwarizonProvider } from '../src/context';
import type { AwarizonWeb3 } from '@awarizon/web3';
import type { Abi } from 'viem';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ADDR = '0x1234567890123456789012345678901234567890' as const;
const ABI: Abi = [
  { name: 'name',      type: 'function', inputs: [],                                                     outputs: [{ type: 'string' }],  stateMutability: 'view' },
  { name: 'balanceOf', type: 'function', inputs: [{ name: 'owner', type: 'address' }],                   outputs: [{ type: 'uint256' }], stateMutability: 'view' },
  { name: 'transfer',  type: 'function', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }], stateMutability: 'nonpayable' },
  { name: 'Transfer',  type: 'event',    inputs: [],                                                     anonymous: false },
] as const;

function makeSDK(contractInstance?: Record<string, unknown>): AwarizonWeb3 {
  const instance = contractInstance ?? {
    name:      vi.fn().mockResolvedValue('RNToken'),
    balanceOf: vi.fn().mockResolvedValue(500n),
    transfer:  vi.fn().mockResolvedValue({ hash: '0xrn', receipt: {} }),
  };
  return {
    contract: vi.fn().mockResolvedValue(instance),
  } as unknown as AwarizonWeb3;
}

function wrapper(sdk: AwarizonWeb3) {
  return ({ children }: { children: React.ReactNode }) => (
    <AwarizonProvider awarizon={sdk}>{children}</AwarizonProvider>
  );
}

// ─── contract() ───────────────────────────────────────────────────────────────

describe('contract() [react-native]', () => {
  it('exposes one key per ABI function (not events)', () => {
    const ref = contract(ADDR, ABI);
    expect(typeof ref.name).toBe('function');
    expect(typeof ref.balanceOf).toBe('function');
    expect(typeof ref.transfer).toBe('function');
    expect((ref as any).Transfer).toBeUndefined();
  });

  it('calling a method returns a correct CallDescriptor', () => {
    const ref = contract(ADDR, ABI);
    const desc: CallDescriptor = ref.balanceOf('0xuser');
    expect(desc.address).toBe(ADDR);
    expect(desc.abi).toBe(ABI);
    expect(desc.method).toBe('balanceOf');
    expect(desc.args).toEqual(['0xuser']);
  });

  it('un-called method carries address/abi/method properties for useWrite()', () => {
    const ref = contract(ADDR, ABI);
    const m: BoundMethod = ref.transfer;
    expect(m.address).toBe(ADDR);
    expect(m.abi).toBe(ABI);
    expect(m.method).toBe('transfer');
  });

  it('no-arg call sets args to []', () => {
    const ref = contract(ADDR, ABI);
    expect(ref.name().args).toEqual([]);
  });

  it('multiple calls to the same method do not share state', () => {
    const ref = contract(ADDR, ABI);
    const d1 = ref.balanceOf('0xaaa');
    const d2 = ref.balanceOf('0xbbb');
    expect(d1.args[0]).toBe('0xaaa');
    expect(d2.args[0]).toBe('0xbbb');
  });
});

// ─── useRead() ────────────────────────────────────────────────────────────────

describe('useRead() [react-native]', () => {
  it('returns data from the contract method', async () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useRead<string>(ref.name()), { wrapper: wrapper(sdk) });
    await act(async () => {});

    expect(result.current.data).toBe('RNToken');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('passes args from the descriptor to the contract method', async () => {
    const balanceOfFn = vi.fn().mockResolvedValue(777n);
    const sdk = makeSDK({ balanceOf: balanceOfFn, name: vi.fn(), transfer: vi.fn() });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useRead<bigint>(ref.balanceOf('0xwallet')), { wrapper: wrapper(sdk) });
    await act(async () => {});

    expect(balanceOfFn).toHaveBeenCalledWith('0xwallet');
    expect(result.current.data).toBe(777n);
  });

  it('polls at the given interval', async () => {
    vi.useFakeTimers();
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useRead<string>(ref.name(), { pollingInterval: 150 }), { wrapper: wrapper(sdk) });
    await act(async () => {});
    const after1 = (sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length;

    await act(async () => { vi.advanceTimersByTime(150); });
    expect((sdk.contract as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(after1);

    vi.useRealTimers();
  });

  it('surfaces errors from the contract method', async () => {
    const sdk = makeSDK({ name: vi.fn().mockRejectedValue(new Error('mobile revert')) });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useRead<string>(ref.name()), { wrapper: wrapper(sdk) });
    await act(async () => {});

    expect(result.current.error?.message).toBe('mobile revert');
    expect(result.current.data).toBeNull();
  });
});

// ─── useWrite() ───────────────────────────────────────────────────────────────

describe('useWrite() [react-native]', () => {
  it('executes the method and returns the tx result', async () => {
    const tx = { hash: '0xmobile', receipt: {} };
    const transferFn = vi.fn().mockResolvedValue(tx);
    const sdk = makeSDK({ transfer: transferFn, name: vi.fn(), balanceOf: vi.fn() });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useWrite(ref.transfer), { wrapper: wrapper(sdk) });

    let returned: unknown;
    await act(async () => { returned = await result.current.write('0xDest', 200n); });

    expect(returned).toBe(tx);
    expect(transferFn).toHaveBeenCalledWith('0xDest', 200n);
    expect(result.current.isSuccess).toBe(true);
  });

  it('starts in idle state', () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useWrite(ref.transfer), { wrapper: wrapper(sdk) });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('captures error when the method rejects', async () => {
    const sdk = makeSDK({ transfer: vi.fn().mockRejectedValue(new Error('gas limit')) });
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useWrite(ref.transfer), { wrapper: wrapper(sdk) });

    let thrown: Error | undefined;
    await act(async () => {
      try { await result.current.write('0x0', 1n); } catch (e) { thrown = e as Error; }
    });

    expect(thrown?.message).toBe('gas limit');
    expect(result.current.error?.message).toBe('gas limit');
  });

  it('reset() returns to idle after a write', async () => {
    const sdk = makeSDK();
    const ref = contract(ADDR, ABI);

    const { result } = renderHook(() => useWrite(ref.transfer), { wrapper: wrapper(sdk) });

    await act(async () => { await result.current.write('0xRec', 1n); });
    expect(result.current.isSuccess).toBe(true);

    act(() => { result.current.reset(); });
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
  });
});
