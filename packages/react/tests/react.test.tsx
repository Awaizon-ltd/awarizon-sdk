import { vi, describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, act } from '@testing-library/react';

// Mock viem's recoverMessageAddress (used inside useSiwe → auth.verify)
vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return { ...actual, recoverMessageAddress: vi.fn() };
});
import { recoverMessageAddress } from 'viem';
const mockRecover = vi.mocked(recoverMessageAddress);

import { AwarizonProvider }  from '../src/provider';
import { useAwarizon, useSDK } from '../src/context';
import { useWallet }           from '../src/hooks/useWallet';
import { useChain }            from '../src/hooks/useChain';
import { useContract, useReadContract, useWriteContract } from '../src/hooks/useContract';
import { useNativeBalance }    from '../src/hooks/useNativeBalance';
import { useToken }            from '../src/hooks/useToken';
import { useNFT }              from '../src/hooks/useNFT';
import { useWagmiSync }        from '../src/hooks/useWagmiSync';
import { useSiwe }             from '../src/hooks/useSiwe';
import type { Address }        from 'viem';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const WALLET_ADDR = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address;
// r (32 bytes, non-zero) + s (32 bytes, non-zero) + v — @awarizon/auth validates
// signature format/range (r,s must both be in [1, n)) before recoverMessageAddress
// is even called (which is mocked below), so this can't be all-zero padding.
const FAKE_SIG    = ('0x' + '11'.repeat(32) + '22'.repeat(32) + '1b') as `0x${string}`;
const FAKE_ADDR   = '0x000000000000000000000000000000000000dEaD' as Address;
const TOKEN_ADDR  = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as Address;
const NFT_ADDR    = '0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D' as Address;

type WalletEventCb = (event: { address: Address | null; type: string; name?: string }) => void;
type ChainEventCb  = (event: { chainId: number; chain: any }) => void;

function makeSDK(connected = false) {
  const walletCbs = new Set<WalletEventCb>();
  const chainCbs  = new Set<ChainEventCb>();
  const sdkChainCbs = new Set<() => void>();
  const baseChain = { id: 1, name: 'Ethereum', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['https://eth.rpc'] } } };

  const wallet = {
    isConnected:     vi.fn(() => connected),
    address:         vi.fn(() => { if (!connected) throw new Error('not connected'); return WALLET_ADDR; }),
    getConnectorInfo:vi.fn(() => ({ type: connected ? 'internal' : 'none' })),
    getChainId:      vi.fn(async () => 1),
    onWalletChange:  vi.fn((cb: WalletEventCb) => { walletCbs.add(cb); return () => walletCbs.delete(cb); }),
    onChainChange:   vi.fn((cb: ChainEventCb) => { chainCbs.add(cb); return () => chainCbs.delete(cb); }),
    create:          vi.fn(async () => ({ address: WALLET_ADDR, privateKey: '0xabc123' as `0x${string}` })),
    importMnemonic:  vi.fn(async () => ({ address: WALLET_ADDR, mnemonic: 'test mnemonic words' })),
    importPrivateKey:vi.fn(async () => ({ address: WALLET_ADDR })),
  };

  const mockContractInstance = {
    balanceOf: vi.fn(async (_owner: Address) => 100n),
    transfer:  vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}`, receipt: {} })),
  };

  // Shape matches TokenRef (the object awarizon.token(id) returns) — see
  // packages/core/src/tokenRef.ts. .on() returns itself so chain-scoping is a no-op here.
  const mockToken: any = {
    info:         vi.fn(async () => ({
      address: TOKEN_ADDR, decimals: 6, symbol: 'USDC', name: 'USD Coin',
      logoURI: '', chain: 'base',
    })),
    balance:      vi.fn(async () => 500n),
    totalSupply:  vi.fn(async () => 1_000_000_000n),
    allowance:    vi.fn(async () => 0n),
    send:         vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
    approve:      vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
    transferFrom: vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
    watch:        vi.fn(async () => () => {}),
  };
  mockToken.on = vi.fn(() => mockToken);

  const mockNFT = {
    name:              vi.fn(async () => 'Bored Ape Yacht Club'),
    symbol:            vi.fn(async () => 'BAYC'),
    ownerOf:           vi.fn(async () => WALLET_ADDR),
    tokenURI:          vi.fn(async () => 'https://ipfs.io/ipfs/abc/1'),
    balanceOf:         vi.fn(async () => 2n),
    getApproved:       vi.fn(async () => FAKE_ADDR),
    isApprovedForAll:  vi.fn(async () => false),
    transferFrom:      vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
    safeTransferFrom:  vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
    approve:           vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
    setApprovalForAll: vi.fn(async () => ({ hash: '0xtxhash' as `0x${string}` })),
  };

  const sdk: any = {
    chain:           baseChain,
    wallet,
    signMessage:     vi.fn(async () => FAKE_SIG),
    signTypedData:   vi.fn(async () => FAKE_SIG),
    switchChain:     vi.fn(async function(this: any) { sdkChainCbs.forEach(cb => cb()); }),
    onSdkChainChange:vi.fn((cb: () => void) => { sdkChainCbs.add(cb); return () => sdkChainCbs.delete(cb); }),
    connectWallet:   vi.fn(),
    disconnectWallet:vi.fn(),
    publicClient:    { getBalance: vi.fn(async () => 1_500_000_000_000_000_000n) },
    contract:        vi.fn(async () => mockContractInstance),
    token:           vi.fn(() => mockToken),
    erc721:          vi.fn(async () => mockNFT),
    // expose helpers for manual event triggering
    _walletCbs: walletCbs,
    _chainCbs:  chainCbs,
    _sdkChainCbs: sdkChainCbs,
    _chain:     baseChain,
    _wallet:    wallet,
    _token:     mockToken,
    _nft:       mockNFT,
    _contract:  mockContractInstance,
  };

  return sdk;
}

function makeWrapper(sdk: any) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(AwarizonProvider, { awarizon: sdk }, children);
  };
}

// ─── AwarizonProvider / useAwarizon / useSDK ──────────────────────────────────

describe('AwarizonProvider + useAwarizon + useSDK', () => {
  it('useAwarizon throws when called outside <AwarizonProvider>', () => {
    expect(() => renderHook(() => useAwarizon())).toThrow(
      '[awarizon/react] useAwarizon() must be used inside <AwarizonProvider>',
    );
  });

  it('useAwarizon returns context value inside provider', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useAwarizon(), { wrapper: makeWrapper(sdk) });
    expect(result.current.awarizon).toBe(sdk);
  });

  it('useSDK returns the awarizon instance directly', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useSDK(), { wrapper: makeWrapper(sdk) });
    expect(result.current).toBe(sdk);
  });
});

// ─── useWallet ────────────────────────────────────────────────────────────────

describe('useWallet', () => {
  it('starts disconnected: address=null, isConnected=false, isLoading=false', () => {
    const sdk = makeSDK(false);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(result.current.address).toBeNull();
    expect(result.current.isConnected).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('starts connected: address pre-loaded from wallet', () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(result.current.address).toBe(WALLET_ADDR);
    expect(result.current.isConnected).toBe(true);
  });

  it('address updates when onWalletChange fires', async () => {
    const sdk = makeSDK(false);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(result.current.address).toBeNull();

    await act(async () => {
      sdk._walletCbs.forEach((cb: WalletEventCb) =>
        cb({ address: WALLET_ADDR, type: 'internal' }),
      );
    });

    expect(result.current.address).toBe(WALLET_ADDR);
    expect(result.current.isConnected).toBe(true);
  });

  it('address clears to null when wallet disconnects via event', async () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(result.current.address).toBe(WALLET_ADDR);

    await act(async () => {
      sdk._walletCbs.forEach((cb: WalletEventCb) => cb({ address: null, type: 'none' }));
    });

    expect(result.current.address).toBeNull();
    expect(result.current.isConnected).toBe(false);
  });

  it('connectorInfo updates when wallet changes', async () => {
    const sdk = makeSDK(false);
    sdk.wallet.getConnectorInfo.mockReturnValue({ type: 'external', name: 'MetaMask' });
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });

    await act(async () => {
      sdk._walletCbs.forEach((cb: WalletEventCb) =>
        cb({ address: WALLET_ADDR, type: 'external', name: 'MetaMask' }),
      );
    });

    expect(result.current.connectorInfo.type).toBe('external');
  });

  it('create() calls wallet.create and returns result', async () => {
    const sdk = makeSDK(false);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });

    let created: any;
    await act(async () => { created = await result.current.create(); });

    expect(sdk.wallet.create).toHaveBeenCalled();
    expect(created.address).toBe(WALLET_ADDR);
  });

  it('create() sets isLoading=true during call then false after', async () => {
    let resolveCreate!: (v: any) => void;
    const sdk = makeSDK(false);
    sdk.wallet.create = vi.fn(() => new Promise(res => { resolveCreate = res; }));

    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });

    let createPromise!: Promise<any>;
    act(() => { createPromise = result.current.create(); });
    expect(result.current.isLoading).toBe(true);

    await act(async () => { resolveCreate({ address: WALLET_ADDR, privateKey: '0x1' }); await createPromise; });
    expect(result.current.isLoading).toBe(false);
  });

  it('create() sets error on failure and rethrows', async () => {
    const sdk = makeSDK(false);
    sdk.wallet.create = vi.fn(async () => { throw new Error('wallet create failed'); });
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });

    await act(async () => {
      await expect(result.current.create()).rejects.toThrow('wallet create failed');
    });
    expect(result.current.error?.message).toBe('wallet create failed');
  });

  it('importMnemonic() calls wallet.importMnemonic with mnemonic and accountIndex', async () => {
    const sdk = makeSDK(false);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.importMnemonic('word1 word2 word3', 2); });
    expect(sdk.wallet.importMnemonic).toHaveBeenCalledWith('word1 word2 word3', 2);
  });

  it('importPrivateKey() calls wallet.importPrivateKey', async () => {
    const sdk = makeSDK(false);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.importPrivateKey('0xdeadbeef' as `0x${string}`); });
    expect(sdk.wallet.importPrivateKey).toHaveBeenCalledWith('0xdeadbeef');
  });

  it('connect() calls awarizon.connectWallet with walletClient and info', async () => {
    const sdk = makeSDK(false);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    const fakeClient = { account: { address: WALLET_ADDR } } as any;
    act(() => { result.current.connect(fakeClient, { name: 'MetaMask' }); });
    expect(sdk.connectWallet).toHaveBeenCalledWith(fakeClient, { name: 'MetaMask' });
  });

  it('disconnect() calls awarizon.disconnectWallet', () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    act(() => { result.current.disconnect(); });
    expect(sdk.disconnectWallet).toHaveBeenCalled();
  });

  it('signMessage() calls awarizon.signMessage and returns hex', async () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    let sig: any;
    await act(async () => { sig = await result.current.signMessage('Hello'); });
    expect(sdk.signMessage).toHaveBeenCalledWith('Hello');
    expect(sig).toBe(FAKE_SIG);
  });

  it('signTypedData() calls awarizon.signTypedData', async () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    const params = { domain: {}, types: {}, primaryType: 'Test', message: {} } as any;
    await act(async () => { await result.current.signTypedData(params); });
    expect(sdk.signTypedData).toHaveBeenCalledWith(params);
  });

  it('signMessage() sets error and rethrows on failure', async () => {
    const sdk = makeSDK(true);
    sdk.signMessage = vi.fn(async () => { throw new Error('sign rejected'); });
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    await act(async () => {
      await expect(result.current.signMessage('msg')).rejects.toThrow('sign rejected');
    });
    expect(result.current.error?.message).toBe('sign rejected');
  });

  it('chainId reflects awarizon.chain and updates when the SDK chain changes', () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(result.current.chainId).toBe(1);

    act(() => {
      sdk.chain = { ...sdk._chain, id: 8453 };
      sdk._sdkChainCbs.forEach((cb: () => void) => cb());
    });
    expect(result.current.chainId).toBe(8453);
  });

  it('auto-follows when the external wallet switches to a different chain (no manual mismatch check needed)', async () => {
    const sdk = makeSDK(true);
    sdk.wallet.getChainId = vi.fn(async () => 137); // wallet is on Polygon; sdk.chain.id is 1
    renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    await act(async () => {
      sdk._chainCbs.forEach((cb: ChainEventCb) => cb({ chainId: 137, chain: {} }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sdk.switchChain).toHaveBeenCalledWith(137);
  });

  it('does not call switchChain when the wallet chain already matches sdk.chain.id', async () => {
    const sdk = makeSDK(true);
    sdk.wallet.getChainId = vi.fn(async () => 1); // already matches sdk.chain.id
    renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    await act(async () => {
      sdk._chainCbs.forEach((cb: ChainEventCb) => cb({ chainId: 1, chain: {} }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sdk.switchChain).not.toHaveBeenCalled();
  });

  it('subscribes to onWalletChange on mount', () => {
    const sdk = makeSDK(false);
    renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(sdk.wallet.onWalletChange).toHaveBeenCalled();
  });

  it('subscribes to onChainChange on mount', () => {
    const sdk = makeSDK(false);
    renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    expect(sdk.wallet.onChainChange).toHaveBeenCalled();
  });
});

// ─── useChain ─────────────────────────────────────────────────────────────────

describe('useChain', () => {
  it('initial chain and chainId come from sdk.chain', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useChain(), { wrapper: makeWrapper(sdk) });
    expect(result.current.chain).toBe(sdk.chain);
    expect(result.current.chainId).toBe(1);
    expect(result.current.isSwitching).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('switchChain() calls awarizon.switchChain', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useChain(), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.switchChain('polygon'); });
    expect(sdk.switchChain).toHaveBeenCalledWith('polygon');
  });

  it('switchChain() sets isSwitching during call', async () => {
    let resolveFn!: () => void;
    const sdk = makeSDK();
    sdk.switchChain = vi.fn(() => new Promise<void>(res => { resolveFn = res; }));

    const { result } = renderHook(() => useChain(), { wrapper: makeWrapper(sdk) });

    let switchPromise!: Promise<void>;
    act(() => { switchPromise = result.current.switchChain('base'); });
    expect(result.current.isSwitching).toBe(true);

    await act(async () => { resolveFn(); await switchPromise; });
    expect(result.current.isSwitching).toBe(false);
  });

  it('switchChain() sets error on failure and rethrows', async () => {
    const sdk = makeSDK();
    sdk.switchChain = vi.fn(async () => { throw new Error('unsupported chain'); });
    const { result } = renderHook(() => useChain(), { wrapper: makeWrapper(sdk) });
    await act(async () => {
      await expect(result.current.switchChain('unknown')).rejects.toThrow('unsupported chain');
    });
    expect(result.current.error?.message).toBe('unsupported chain');
    expect(result.current.isSwitching).toBe(false);
  });

  it('switchChain() updates chain after success', async () => {
    const newChain = { id: 8453, name: 'Base' };
    const sdk = makeSDK();
    sdk.switchChain = vi.fn(async () => { sdk.chain = newChain; });
    const { result } = renderHook(() => useChain(), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.switchChain('base'); });
    expect(result.current.chain).toEqual(newChain);
    expect(result.current.chainId).toBe(8453);
  });
});

// ─── useContract ──────────────────────────────────────────────────────────────

describe('useContract', () => {
  // Stable reference — inline `[]` creates a new array every render and
  // changes the useEffect deps, causing an infinite re-render loop.
  const STABLE_ABI: any[] = [];

  it('starts with isLoading=true and contract=null', () => {
    const sdk = makeSDK();
    sdk.contract = vi.fn(() => new Promise(() => {})); // never resolves
    const { result } = renderHook(
      () => useContract({ address: TOKEN_ADDR, abi: STABLE_ABI }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(result.current.isLoading).toBe(true);
    expect(result.current.contract).toBeNull();
  });

  it('resolves contract instance after async load', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useContract({ address: TOKEN_ADDR, abi: STABLE_ABI }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.contract).toBe(sdk._contract);
    expect(result.current.error).toBeNull();
  });

  it('sets error when awarizon.contract() throws', async () => {
    const sdk = makeSDK();
    sdk.contract = vi.fn(async () => { throw new Error('load failed'); });
    const { result } = renderHook(
      () => useContract({ address: TOKEN_ADDR, abi: STABLE_ABI }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.error?.message).toBe('load failed');
    expect(result.current.isLoading).toBe(false);
  });
});

// ─── useReadContract ──────────────────────────────────────────────────────────

describe('useReadContract', () => {
  it('starts with isLoading=true and data=null', () => {
    const sdk = makeSDK();
    sdk.contract = vi.fn(() => new Promise(() => {}));
    const { result } = renderHook(
      () => useReadContract({ address: TOKEN_ADDR, abi: [] as any, method: 'balanceOf', args: [WALLET_ADDR] }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeNull();
  });

  it('resolves data after async fetch', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useReadContract({ address: TOKEN_ADDR, abi: [] as any, method: 'balanceOf', args: [WALLET_ADDR] }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.data).toBe(100n);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('sets error when method is not found on contract', async () => {
    const sdk = makeSDK();
    sdk.contract = vi.fn(async () => ({})); // no methods
    const { result } = renderHook(
      () => useReadContract({ address: TOKEN_ADDR, abi: [] as any, method: 'nonexistent' }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.error?.message).toContain('"nonexistent" not found');
  });

  it('refetch() re-runs the read and updates data', async () => {
    const sdk = makeSDK();
    let callCount = 0;
    sdk._contract.balanceOf = vi.fn(async () => { callCount++; return BigInt(callCount * 100); });
    const { result } = renderHook(
      () => useReadContract({ address: TOKEN_ADDR, abi: [] as any, method: 'balanceOf', args: [WALLET_ADDR] }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.data).toBe(100n);

    await act(async () => { await result.current.refetch(); });
    expect(result.current.data).toBe(200n);
  });

  it('reads the latest ABI via ref on refetch (abi intentionally isn\'t a fetch() dep, so inline abi array literals don\'t cause a refetch loop every render)', async () => {
    const sdk = makeSDK();
    let abi: any[] = [{ name: 'balanceOf' }];
    sdk._contract.balanceOf = vi.fn(async () => 1n);

    const { result, rerender } = renderHook(
      () => useReadContract({ address: TOKEN_ADDR, abi, method: 'balanceOf' }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.data).toBe(1n);
    expect(sdk.contract).toHaveBeenCalledTimes(1);

    // Changing the abi reference alone does not auto-refetch — by design.
    abi = [{ name: 'balanceOf' }, { name: 'totalSupply' }];
    await act(async () => { rerender(); await Promise.resolve(); });
    expect(sdk.contract).toHaveBeenCalledTimes(1);

    // A manual refetch() picks up the new abi via the ref.
    sdk._contract.balanceOf = vi.fn(async () => 2n);
    await act(async () => { await result.current.refetch(); });
    expect(result.current.data).toBe(2n);
  });
});

// ─── useWriteContract ─────────────────────────────────────────────────────────

describe('useWriteContract', () => {
  it('initial state: isLoading=false, isSuccess=false, result=null', () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useWriteContract({ address: TOKEN_ADDR, abi: [] as any, method: 'transfer' }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('write() calls the contract method with provided args', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useWriteContract({ address: TOKEN_ADDR, abi: [] as any, method: 'transfer' }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.write(FAKE_ADDR, 50n); });
    expect(sdk._contract.transfer).toHaveBeenCalledWith(FAKE_ADDR, 50n);
  });

  it('write() sets isSuccess=true and stores result on success', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useWriteContract({ address: TOKEN_ADDR, abi: [] as any, method: 'transfer' }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.write(FAKE_ADDR, 1n); });
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.result).toEqual({ hash: '0xtxhash', receipt: {} });
  });

  it('write() sets error and rethrows on failure', async () => {
    const sdk = makeSDK();
    sdk._contract.transfer = vi.fn(async () => { throw new Error('tx reverted'); });
    const { result } = renderHook(
      () => useWriteContract({ address: TOKEN_ADDR, abi: [] as any, method: 'transfer' }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => {
      await expect(result.current.write(FAKE_ADDR, 1n)).rejects.toThrow('tx reverted');
    });
    expect(result.current.error?.message).toBe('tx reverted');
    expect(result.current.isSuccess).toBe(false);
  });

  it('reset() clears all state', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useWriteContract({ address: TOKEN_ADDR, abi: [] as any, method: 'transfer' }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.write(FAKE_ADDR, 1n); });
    expect(result.current.isSuccess).toBe(true);

    act(() => { result.current.reset(); });
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('write() has stable identity when inline ABI is passed (abiRef fix)', () => {
    // Before fix: params.abi in useCallback deps → new write fn every render.
    // After fix: abiRef pattern → write identity is stable across re-renders.
    const sdk = makeSDK();
    const { result, rerender } = renderHook(
      () => useWriteContract({ address: TOKEN_ADDR, abi: [] as any, method: 'transfer' }),
      { wrapper: makeWrapper(sdk) },
    );
    const firstWrite = result.current.write;
    rerender();
    expect(result.current.write).toBe(firstWrite); // same reference
  });
});

// ─── useNativeBalance ─────────────────────────────────────────────────────────

describe('useNativeBalance', () => {
  it('with undefined address: balance=null, isLoading=false immediately', () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useNativeBalance(undefined),
      { wrapper: makeWrapper(sdk) },
    );
    expect(result.current.balance).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('with address: fetches balance and sets balance + formatted', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useNativeBalance(WALLET_ADDR),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.balance).toBe(1_500_000_000_000_000_000n);
    expect(result.current.formatted).toBe('1.5');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('sets error when getBalance throws', async () => {
    const sdk = makeSDK();
    sdk.publicClient.getBalance = vi.fn(async () => { throw new Error('rpc error'); });
    const { result } = renderHook(
      () => useNativeBalance(WALLET_ADDR),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.error?.message).toBe('rpc error');
  });

  it('refetch() re-fetches and updates balance', async () => {
    const sdk = makeSDK();
    let call = 0;
    sdk.publicClient.getBalance = vi.fn(async () => { call++; return BigInt(call) * 10n ** 18n; });

    const { result } = renderHook(
      () => useNativeBalance(WALLET_ADDR),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(result.current.balance).toBe(1n * 10n ** 18n);

    await act(async () => { await result.current.refetch(); });
    expect(result.current.balance).toBe(2n * 10n ** 18n);
  });

  it('skips fetch when address is undefined in refetch', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(
      () => useNativeBalance(undefined),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.refetch(); });
    expect(sdk.publicClient.getBalance).not.toHaveBeenCalled();
  });
});

// ─── useToken ─────────────────────────────────────────────────────────────────

describe('useToken', () => {
  it('starts with isLoading=true and null info', () => {
    const sdk = makeSDK();
    sdk._token.info = vi.fn(() => new Promise(() => {}));
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.info).toBeNull();
  });

  it('loads name, symbol, decimals, totalSupply on mount', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    expect(result.current.info?.name).toBe('USD Coin');
    expect(result.current.info?.symbol).toBe('USDC');
    expect(result.current.info?.decimals).toBe(6);
    expect(result.current.isLoading).toBe(false);
    await expect(result.current.totalSupply()).resolves.toBe(1_000_000_000n);
  });

  it('sets error when token info fetch throws', async () => {
    const sdk = makeSDK();
    sdk._token.info = vi.fn(async () => { throw new Error('token not found'); });
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    expect(result.current.error?.message).toBe('token not found');
    expect(result.current.isLoading).toBe(false);
  });

  it('balance() delegates to token.balance', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    const balance = await result.current.balance(WALLET_ADDR);
    expect(balance).toBe(500n);
    expect(sdk._token.balance).toHaveBeenCalledWith(WALLET_ADDR);
  });

  it('allowance() delegates to token.allowance', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    await result.current.allowance(WALLET_ADDR, FAKE_ADDR);
    expect(sdk._token.allowance).toHaveBeenCalledWith(WALLET_ADDR, FAKE_ADDR);
  });

  it('send() delegates to token.send', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    await result.current.send(FAKE_ADDR, 100n);
    expect(sdk._token.send).toHaveBeenCalledWith(FAKE_ADDR, 100n);
  });

  it('approve() delegates to token.approve', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useToken(TOKEN_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    await result.current.approve(FAKE_ADDR, 999n);
    expect(sdk._token.approve).toHaveBeenCalledWith(FAKE_ADDR, 999n);
  });
});

// ─── useNFT ───────────────────────────────────────────────────────────────────

describe('useNFT', () => {
  it('starts with isLoading=true and null metadata', () => {
    const sdk = makeSDK();
    sdk.erc721 = vi.fn(() => new Promise(() => {}));
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.name).toBeNull();
  });

  it('loads name and symbol on mount', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    expect(result.current.name).toBe('Bored Ape Yacht Club');
    expect(result.current.symbol).toBe('BAYC');
    expect(result.current.isLoading).toBe(false);
  });

  it('sets name=null when nft.name() rejects (allSettled — other fields survive)', async () => {
    const sdk = makeSDK();
    sdk._nft.name = vi.fn(async () => { throw new Error('no name'); });
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    expect(result.current.name).toBeNull();
    expect(result.current.symbol).toBe('BAYC'); // still loaded
  });

  it('sets error when erc721() itself throws', async () => {
    const sdk = makeSDK();
    sdk.erc721 = vi.fn(async () => { throw new Error('nft load error'); });
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    expect(result.current.error?.message).toBe('nft load error');
  });

  it('ownerOf() delegates to nft.ownerOf', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    const owner = await result.current.ownerOf(1n);
    expect(owner).toBe(WALLET_ADDR);
    expect(sdk._nft.ownerOf).toHaveBeenCalledWith(1n);
  });

  it('tokenURI() delegates to nft.tokenURI', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    const uri = await result.current.tokenURI(1n);
    expect(uri).toBe('https://ipfs.io/ipfs/abc/1');
  });

  it('safeTransferFrom() delegates to nft.safeTransferFrom', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    await result.current.safeTransferFrom(WALLET_ADDR, FAKE_ADDR, 42n);
    expect(sdk._nft.safeTransferFrom).toHaveBeenCalledWith(WALLET_ADDR, FAKE_ADDR, 42n);
  });

  it('setApprovalForAll() delegates to nft.setApprovalForAll', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useNFT(NFT_ADDR), { wrapper: makeWrapper(sdk) });
    await act(async () => { await Promise.resolve(); });
    await result.current.setApprovalForAll(FAKE_ADDR, true);
    expect(sdk._nft.setApprovalForAll).toHaveBeenCalledWith(FAKE_ADDR, true);
  });
});

// ─── useWagmiSync ─────────────────────────────────────────────────────────────

describe('useWagmiSync', () => {
  const fakeWalletClient = { account: { address: WALLET_ADDR } } as any;

  it('with walletClient: calls awarizon.connectWallet', () => {
    const sdk = makeSDK();
    renderHook(
      () => useWagmiSync(fakeWalletClient),
      { wrapper: makeWrapper(sdk) },
    );
    expect(sdk.connectWallet).toHaveBeenCalledWith(fakeWalletClient, { name: undefined, icon: undefined });
  });

  it('with walletClient + options: passes connectorName and icon', () => {
    const sdk = makeSDK();
    renderHook(
      () => useWagmiSync(fakeWalletClient, { connectorName: 'MetaMask', connectorIcon: 'mm.png' }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(sdk.connectWallet).toHaveBeenCalledWith(fakeWalletClient, { name: 'MetaMask', icon: 'mm.png' });
  });

  it('calls onConnect callback with the wallet address', () => {
    const sdk = makeSDK();
    const onConnect = vi.fn();
    renderHook(
      () => useWagmiSync(fakeWalletClient, { onConnect }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(onConnect).toHaveBeenCalledWith(WALLET_ADDR);
  });

  it('with null walletClient: calls awarizon.disconnectWallet', () => {
    const sdk = makeSDK();
    renderHook(
      () => useWagmiSync(null),
      { wrapper: makeWrapper(sdk) },
    );
    expect(sdk.disconnectWallet).toHaveBeenCalled();
  });

  it('with undefined walletClient: calls awarizon.disconnectWallet', () => {
    const sdk = makeSDK();
    renderHook(
      () => useWagmiSync(undefined),
      { wrapper: makeWrapper(sdk) },
    );
    expect(sdk.disconnectWallet).toHaveBeenCalled();
  });

  it('calls onDisconnect callback when walletClient is null', () => {
    const sdk = makeSDK();
    const onDisconnect = vi.fn();
    renderHook(
      () => useWagmiSync(null, { onDisconnect }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(onDisconnect).toHaveBeenCalled();
  });

  it('does NOT call onConnect when walletClient is null', () => {
    const sdk = makeSDK();
    const onConnect = vi.fn();
    renderHook(
      () => useWagmiSync(null, { onConnect }),
      { wrapper: makeWrapper(sdk) },
    );
    expect(onConnect).not.toHaveBeenCalled();
  });
});

// ─── useSiwe ──────────────────────────────────────────────────────────────────

describe('useSiwe', () => {
  beforeEach(() => {
    mockRecover.mockReset();
    mockRecover.mockResolvedValue(WALLET_ADDR);
  });

  const siweOpts = { domain: 'myapp.com', uri: 'https://myapp.com' };

  it('initial state: isAuthenticated=false, session=null, isLoading=false', () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useSiwe(siweOpts), { wrapper: makeWrapper(sdk) });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.session).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.address).toBeNull();
  });

  it('signIn() without onVerify: sets isAuthenticated=true and session after success', async () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useSiwe(siweOpts), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.signIn(); });
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.session).not.toBeNull();
    expect(result.current.address).toBe(WALLET_ADDR);
  });

  it('signIn() without onVerify: session has address, chainId, message, signature', async () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useSiwe(siweOpts), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.signIn(); });
    expect(result.current.session?.address).toBe(WALLET_ADDR);
    expect(result.current.session?.chainId).toBe(1);
    expect(result.current.session?.message).toContain('myapp.com wants you to sign in');
    expect(result.current.session?.signature).toBe(FAKE_SIG);
  });

  it('signIn() uses getNonce when provided', async () => {
    const sdk = makeSDK(true);
    const getNonce = vi.fn(async () => 'server-nonce-abc');
    const { result } = renderHook(
      () => useSiwe({ ...siweOpts, getNonce }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.signIn(); });
    expect(getNonce).toHaveBeenCalledTimes(1);
    expect(result.current.session?.message).toContain('server-nonce-abc');
  });

  it('signIn() with onVerify: calls onVerify with {message, signature}', async () => {
    const sdk = makeSDK(true);
    const onVerify = vi.fn(async () => ({ userId: 'user-123' }));
    const { result } = renderHook(
      () => useSiwe({ ...siweOpts, onVerify }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.signIn(); });
    expect(onVerify).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.any(String), signature: FAKE_SIG }),
    );
  });

  it('signIn() with onVerify: stores return value as session.serverData', async () => {
    const sdk = makeSDK(true);
    const onVerify = vi.fn(async () => ({ userId: 'user-123', role: 'admin' }));
    const { result } = renderHook(
      () => useSiwe({ ...siweOpts, onVerify }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.signIn(); });
    expect(result.current.session?.serverData).toEqual({ userId: 'user-123', role: 'admin' });
  });

  it('signIn() sets error and rethrows when sdk.signMessage fails', async () => {
    const sdk = makeSDK(true);
    sdk.signMessage = vi.fn(async () => { throw new Error('user rejected'); });
    const { result } = renderHook(() => useSiwe(siweOpts), { wrapper: makeWrapper(sdk) });
    await act(async () => {
      await expect(result.current.signIn()).rejects.toThrow('user rejected');
    });
    expect(result.current.error?.message).toBe('user rejected');
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('signIn() clears error on a subsequent successful attempt', async () => {
    const sdk = makeSDK(true);
    let shouldFail = true;
    sdk.signMessage = vi.fn(async () => {
      if (shouldFail) { shouldFail = false; throw new Error('first attempt fails'); }
      return FAKE_SIG;
    });
    const { result } = renderHook(() => useSiwe(siweOpts), { wrapper: makeWrapper(sdk) });
    await act(async () => {
      await expect(result.current.signIn()).rejects.toThrow();
    });
    expect(result.current.error).not.toBeNull();

    await act(async () => { await result.current.signIn(); });
    expect(result.current.error).toBeNull();
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('signOut() clears session and sets isAuthenticated=false', async () => {
    const sdk = makeSDK(true);
    const { result } = renderHook(() => useSiwe(siweOpts), { wrapper: makeWrapper(sdk) });
    await act(async () => { await result.current.signIn(); });
    expect(result.current.isAuthenticated).toBe(true);

    await act(async () => { await result.current.signOut(); });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.session).toBeNull();
    expect(result.current.address).toBeNull();
  });

  it('signOut() calls onSignOut when provided', async () => {
    const sdk = makeSDK(true);
    const onSignOut = vi.fn(async () => {});
    const { result } = renderHook(
      () => useSiwe({ ...siweOpts, onSignOut }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await result.current.signIn(); });
    await act(async () => { await result.current.signOut(); });
    expect(onSignOut).toHaveBeenCalled();
  });

  it('signOut() sets error when onSignOut throws', async () => {
    const sdk = makeSDK(true);
    const onSignOut = vi.fn(async () => { throw new Error('sign out failed'); });
    const { result } = renderHook(
      () => useSiwe({ ...siweOpts, onSignOut }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => {
      await expect(result.current.signOut()).rejects.toThrow('sign out failed');
    });
    expect(result.current.error?.message).toBe('sign out failed');
  });
});

// ─── Crash-safety ─────────────────────────────────────────────────────────────

describe('crash-safety', () => {
  // ── useAwarizon: undefined awarizon prop ──────────────────────────────────

  it('useAwarizon throws when awarizon prop is undefined (async-init guard)', () => {
    // Common mistake: <AwarizonProvider awarizon={sdk ?? undefined}> before SDK loads.
    // Before the fix, ctx was { awarizon: undefined } (truthy object), so no throw —
    // every hook then crashed with "Cannot read properties of undefined".
    expect(() =>
      renderHook(() => useAwarizon(), {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(AwarizonProvider, { awarizon: undefined as any }, children),
      }),
    ).toThrow('[awarizon/react]');
  });

  it('useSDK throws (not silently crashes) when awarizon prop is null', () => {
    expect(() =>
      renderHook(() => useSDK(), {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(AwarizonProvider, { awarizon: null as any }, children),
      }),
    ).toThrow('[awarizon/react]');
  });

  // ── useWallet: getConnectorInfo throws on mount ───────────────────────────

  it('useWallet mounts safely even when getConnectorInfo throws', () => {
    const sdk = makeSDK(false);
    sdk.wallet.getConnectorInfo = vi.fn(() => { throw new Error('wallet not ready'); });
    // Before the fix, the lazy useState initializer had no try/catch — crash on mount.
    const { result } = renderHook(() => useWallet(), { wrapper: makeWrapper(sdk) });
    // Should mount without throwing; connectorInfo falls back to { type: 'none' }
    expect(result.current.isConnected).toBe(false);
    expect(result.current.error).toBeNull();
  });

  // ── useContract: inline ABI reference stability ───────────────────────────

  it('useContract does not infinite-loop when ABI is an inline literal', async () => {
    // Before the fix: `params.abi` in useEffect deps — new `[]` ref each render
    // → deps change → effect re-runs → setIsLoading(true) → re-render → loop.
    // After the fix: deps use JSON.stringify(params.abi) — stable string.
    const sdk = makeSDK();
    sdk.contract = vi.fn(() => new Promise(() => {})); // never resolves

    const { result } = renderHook(
      // Inline literal — new reference on every render
      () => useContract({ address: TOKEN_ADDR, abi: [] as any }),
      { wrapper: makeWrapper(sdk) },
    );

    // Allow a few event-loop ticks; if looping, contract would be called many times
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });

    expect(result.current.isLoading).toBe(true);
    expect(sdk.contract).toHaveBeenCalledTimes(1); // called exactly once, not in a loop
  });
});
