import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRNWallet } from '../src/hooks/useRNWallet';
import { createSecureStorage, walletStorage } from '../src/storage/secure';
import type { SecureStorageAdapter } from '../src/storage/secure';
import type { AwarizonWeb3 } from '@awarizon/web3';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ADDR  = '0x1234567890123456789012345678901234567890' as const;
const ADDR2 = '0xABCDEFABCDEFABCDEFABCDEFABCDEFABCDEFABCD' as const;
const PK    = '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef' as const;
const MN    = 'word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12';

function makeSDK(overrides: Record<string, unknown> = {}): AwarizonWeb3 {
  return {
    chain: { id: 1, name: 'Ethereum' },
    onSdkChainChange: vi.fn(() => () => {}),
    wallet: {
      // Matches the real CreatedWallet shape ({ address, mnemonic, derivationPath })
      // — create() persists the mnemonic, not a raw private key. See wallet-engine.
      create:           vi.fn().mockResolvedValue({ address: ADDR, mnemonic: MN, privateKey: PK }),
      importPrivateKey: vi.fn().mockResolvedValue({ address: ADDR }),
      importMnemonic:   vi.fn().mockResolvedValue({ address: ADDR }),
      disconnect:       vi.fn(),
      getChainId:       vi.fn().mockResolvedValue(1),
      onChainChange:    vi.fn(() => () => {}),
      ...overrides,
    },
  } as unknown as AwarizonWeb3;
}

// ─── Initial state ────────────────────────────────────────────────────────────

describe('useRNWallet — initial state', () => {
  it('starts with address=null and isConnected=false when no storage', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));
    expect(result.current.address).toBeNull();
    expect(result.current.isConnected).toBe(false);
  });

  it('starts with isLoading=false when autoRestore=false', () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage, autoRestore: false }),
    );
    expect(result.current.isLoading).toBe(false);
  });

  it('starts with isLoading=true when autoRestore=true and storage is provided', () => {
    const sdk = makeSDK();
    // Give the SDK a never-resolving import so loading stays true during the assertion
    sdk.wallet.importPrivateKey = vi.fn(() => new Promise(() => {}));
    sdk.wallet.importMnemonic   = vi.fn(() => new Promise(() => {}));
    const storage = createSecureStorage();
    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage, autoRestore: true }),
    );
    expect(result.current.isLoading).toBe(true);
  });

  it('starts with isLoading=false when no storage (even if autoRestore=true)', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, autoRestore: true }),
    );
    expect(result.current.isLoading).toBe(false);
  });

  it('starts with error=null', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));
    expect(result.current.error).toBeNull();
  });
});

// ─── Auto-restore ─────────────────────────────────────────────────────────────

describe('useRNWallet — auto-restore', () => {
  it('restores from stored private key on mount', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'default', PK);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage }),
    );
    await act(async () => {});

    expect(sdk.wallet.importPrivateKey).toHaveBeenCalledWith(PK);
    expect(result.current.address).toBe(ADDR);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isConnected).toBe(true);
  });

  it('restores from stored mnemonic when no private key is present', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    await walletStorage.saveMnemonic(storage, 'default', MN);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage }),
    );
    await act(async () => {});

    expect(sdk.wallet.importMnemonic).toHaveBeenCalledWith(MN);
    expect(result.current.address).toBe(ADDR);
    expect(result.current.isConnected).toBe(true);
  });

  it('prefers private key over mnemonic when both are stored', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'default', PK);
    await walletStorage.saveMnemonic(storage, 'default', MN);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage }),
    );
    await act(async () => {});

    expect(sdk.wallet.importPrivateKey).toHaveBeenCalledWith(PK);
    expect(sdk.wallet.importMnemonic).not.toHaveBeenCalled();
    expect(result.current.address).toBe(ADDR);
  });

  it('leaves address=null and isLoading=false when storage is empty', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage }),
    );
    await act(async () => {});

    expect(result.current.address).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isConnected).toBe(false);
  });

  it('sets error and isLoading=false when restore throws', async () => {
    const sdk = makeSDK();
    sdk.wallet.importPrivateKey = vi.fn().mockRejectedValue(new Error('bad key'));
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'default', PK);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage }),
    );
    await act(async () => {});

    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe('bad key');
    expect(result.current.isLoading).toBe(false);
  });

  it('wraps non-Error rejections in an Error during restore', async () => {
    const sdk = makeSDK();
    sdk.wallet.importPrivateKey = vi.fn().mockRejectedValue('string error');
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'default', PK);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage }),
    );
    await act(async () => {});

    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe('string error');
  });

  it('skips restore when autoRestore=false even if storage has a key', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'default', PK);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage, autoRestore: false }),
    );
    await act(async () => {});

    expect(sdk.wallet.importPrivateKey).not.toHaveBeenCalled();
    expect(result.current.address).toBeNull();
  });

  it('uses the custom walletId to load the correct key', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'custom-id', PK);

    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage, walletId: 'custom-id' }),
    );
    await act(async () => {});

    expect(sdk.wallet.importPrivateKey).toHaveBeenCalledWith(PK);
    expect(result.current.address).toBe(ADDR);
  });
});

// ─── create ───────────────────────────────────────────────────────────────────

describe('useRNWallet — create', () => {
  it('calls awarizon.wallet.create and sets address', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    let returned: { address: string; privateKey: string } | undefined;
    await act(async () => { returned = await result.current.create(); });

    expect(sdk.wallet.create).toHaveBeenCalled();
    expect(result.current.address).toBe(ADDR);
    expect(result.current.isConnected).toBe(true);
    expect(returned).toEqual({ address: ADDR, mnemonic: MN, privateKey: PK });
  });

  it('saves the mnemonic to storage when storage is provided (create() persists the mnemonic, not a raw private key)', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage }));

    await act(async () => { await result.current.create(); });

    expect(await walletStorage.loadMnemonic(storage, 'default')).toBe(MN);
  });

  it('uses the custom walletId when saving after create', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage, walletId: 'my-wallet' }),
    );

    await act(async () => { await result.current.create(); });

    expect(await walletStorage.loadMnemonic(storage, 'my-wallet')).toBe(MN);
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBeNull();
  });

  it('does not save to storage when no storage adapter is given', async () => {
    const sdk = makeSDK();
    const saveSpy = vi.spyOn(walletStorage, 'savePrivateKey');
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { await result.current.create(); });

    expect(saveSpy).not.toHaveBeenCalled();
    saveSpy.mockRestore();
  });

  it('sets isLoading=true during create then false after', async () => {
    const sdk = makeSDK();
    let resolveCreate!: (v: unknown) => void;
    sdk.wallet.create = vi.fn(() => new Promise((r) => { resolveCreate = r; }));
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    // Start the create (don't await)
    act(() => { result.current.create(); });
    expect(result.current.isLoading).toBe(true);

    // Resolve it
    await act(async () => { resolveCreate({ address: ADDR, privateKey: PK }); });
    expect(result.current.isLoading).toBe(false);
  });

  it('sets error and re-throws when wallet.create fails', async () => {
    const sdk = makeSDK();
    sdk.wallet.create = vi.fn().mockRejectedValue(new Error('create failed'));
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    let thrown: Error | undefined;
    await act(async () => { try { await result.current.create(); } catch (e) { thrown = e as Error; } });

    expect(thrown?.message).toBe('create failed');
    expect(result.current.error?.message).toBe('create failed');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.address).toBeNull();
  });

  it('clears error from a previous attempt on the next create call', async () => {
    const sdk = makeSDK();
    sdk.wallet.create = vi.fn()
      .mockRejectedValueOnce(new Error('first fail'))
      .mockResolvedValueOnce({ address: ADDR, privateKey: PK });
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { try { await result.current.create(); } catch {} });
    expect(result.current.error).not.toBeNull();

    await act(async () => { await result.current.create(); });
    expect(result.current.error).toBeNull();
  });
});

// ─── importMnemonic ───────────────────────────────────────────────────────────

describe('useRNWallet — importMnemonic', () => {
  it('calls awarizon.wallet.importMnemonic with the provided mnemonic', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { await result.current.importMnemonic(MN); });

    expect(sdk.wallet.importMnemonic).toHaveBeenCalledWith(MN);
    expect(result.current.address).toBe(ADDR);
    expect(result.current.isConnected).toBe(true);
  });

  it('persists mnemonic to storage', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage }));

    await act(async () => { await result.current.importMnemonic(MN); });

    expect(await walletStorage.loadMnemonic(storage, 'default')).toBe(MN);
  });

  it('sets error and re-throws when importMnemonic fails', async () => {
    const sdk = makeSDK();
    sdk.wallet.importMnemonic = vi.fn().mockRejectedValue(new Error('invalid mnemonic'));
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    let thrown: Error | undefined;
    await act(async () => { try { await result.current.importMnemonic('bad mn'); } catch (e) { thrown = e as Error; } });

    expect(thrown?.message).toBe('invalid mnemonic');
    expect(result.current.error?.message).toBe('invalid mnemonic');
    expect(result.current.address).toBeNull();
  });

  it('wraps non-Error rejections in an Error', async () => {
    const sdk = makeSDK();
    sdk.wallet.importMnemonic = vi.fn().mockRejectedValue({ code: 42 });
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { try { await result.current.importMnemonic(MN); } catch {} });

    expect(result.current.error).toBeInstanceOf(Error);
  });
});

// ─── importPrivateKey ─────────────────────────────────────────────────────────

describe('useRNWallet — importPrivateKey', () => {
  it('calls awarizon.wallet.importPrivateKey with the provided key', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { await result.current.importPrivateKey(PK); });

    expect(sdk.wallet.importPrivateKey).toHaveBeenCalledWith(PK);
    expect(result.current.address).toBe(ADDR);
  });

  it('persists private key to storage', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage }));

    await act(async () => { await result.current.importPrivateKey(PK); });

    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBe(PK);
  });

  it('sets error and re-throws when importPrivateKey fails', async () => {
    const sdk = makeSDK();
    sdk.wallet.importPrivateKey = vi.fn().mockRejectedValue(new Error('bad pk'));
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    let thrown: Error | undefined;
    await act(async () => { try { await result.current.importPrivateKey(PK); } catch (e) { thrown = e as Error; } });

    expect(thrown?.message).toBe('bad pk');
    expect(result.current.error?.message).toBe('bad pk');
  });
});

// ─── deleteWallet ─────────────────────────────────────────────────────────────

describe('useRNWallet — deleteWallet', () => {
  it('clears address and calls disconnect', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { await result.current.importPrivateKey(PK); });
    expect(result.current.isConnected).toBe(true);

    await act(async () => { await result.current.deleteWallet(); });

    expect(result.current.address).toBeNull();
    expect(result.current.isConnected).toBe(false);
    expect(sdk.wallet.disconnect).toHaveBeenCalled();
  });

  it('deletes the private key from storage (imported wallets store a private key)', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage }));

    await act(async () => { await result.current.importPrivateKey(PK); });
    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBe(PK);

    await act(async () => { await result.current.deleteWallet(); });
    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBeNull();
  });

  it('deletes the mnemonic from storage (security fix — previously untested)', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage }));

    // Import via mnemonic — only a mnemonic key is written, not a private key
    await act(async () => { await result.current.importMnemonic(MN); });
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBe(MN);

    // Delete should wipe the mnemonic too
    await act(async () => { await result.current.deleteWallet(); });
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBeNull();
  });

  it('deletes both private key and mnemonic when both are stored', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    await walletStorage.savePrivateKey(storage, 'default', PK);
    await walletStorage.saveMnemonic(storage, 'default', MN);
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage, autoRestore: false }));

    await act(async () => { await result.current.deleteWallet(); });

    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBeNull();
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBeNull();
  });

  it('still disconnects even when storage deletion fails', async () => {
    const sdk = makeSDK();
    const storage: SecureStorageAdapter = {
      get:    vi.fn().mockResolvedValue(null),
      set:    vi.fn(),
      delete: vi.fn().mockRejectedValue(new Error('storage error')),
    };
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk, storage, autoRestore: false }));

    await act(async () => { await result.current.deleteWallet(); });

    // UI state cleared even though storage threw
    expect(result.current.address).toBeNull();
    expect(sdk.wallet.disconnect).toHaveBeenCalled();
    // Error is reported
    expect(result.current.error?.message).toBe('storage error');
  });

  it('works without storage (no-op on storage, still disconnects)', async () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));

    await act(async () => { await result.current.importPrivateKey(PK); });
    await act(async () => { await result.current.deleteWallet(); });

    expect(result.current.address).toBeNull();
    expect(sdk.wallet.disconnect).toHaveBeenCalled();
  });

  it('uses the custom walletId when deleting keys', async () => {
    const sdk = makeSDK();
    const storage = createSecureStorage();
    const { result } = renderHook(() =>
      useRNWallet({ awarizon: sdk, storage, walletId: 'vault', autoRestore: false }),
    );
    await walletStorage.savePrivateKey(storage, 'vault', PK);
    await walletStorage.saveMnemonic(storage, 'vault', MN);
    // Unrelated wallet should be untouched
    await walletStorage.savePrivateKey(storage, 'other', '0xOTHER');

    await act(async () => { await result.current.deleteWallet(); });

    expect(await walletStorage.loadPrivateKey(storage, 'vault')).toBeNull();
    expect(await walletStorage.loadMnemonic(storage, 'vault')).toBeNull();
    expect(await walletStorage.loadPrivateKey(storage, 'other')).toBe('0xOTHER');
  });
});

// ─── isConnected ──────────────────────────────────────────────────────────────

describe('useRNWallet — isConnected', () => {
  it('is false when address is null', () => {
    const { result } = renderHook(() => useRNWallet({ awarizon: makeSDK() }));
    expect(result.current.isConnected).toBe(false);
  });

  it('is true after a successful create', async () => {
    const { result } = renderHook(() => useRNWallet({ awarizon: makeSDK() }));
    await act(async () => { await result.current.create(); });
    expect(result.current.isConnected).toBe(true);
  });

  it('flips back to false after deleteWallet', async () => {
    const { result } = renderHook(() => useRNWallet({ awarizon: makeSDK() }));
    await act(async () => { await result.current.create(); });
    await act(async () => { await result.current.deleteWallet(); });
    expect(result.current.isConnected).toBe(false);
  });

  it('is true when address is a valid hex string (non-null)', async () => {
    const sdk = makeSDK();
    sdk.wallet.importPrivateKey = vi.fn().mockResolvedValue({ address: ADDR2 });
    const { result } = renderHook(() => useRNWallet({ awarizon: sdk }));
    await act(async () => { await result.current.importPrivateKey(PK); });
    expect(result.current.isConnected).toBe(true);
    expect(result.current.address).toBe(ADDR2);
  });
});
