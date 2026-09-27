import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSecureStorage, walletStorage } from '../src/storage/secure';
import type { SecureStorageAdapter } from '../src/storage/secure';

// ─── createSecureStorage ──────────────────────────────────────────────────────

describe('createSecureStorage', () => {
  it('returns an in-memory adapter when called with no argument', async () => {
    const storage = createSecureStorage();
    await storage.set('k', 'v');
    expect(await storage.get('k')).toBe('v');
  });

  it('returns an in-memory adapter when called with undefined', async () => {
    const storage = createSecureStorage(undefined);
    await storage.set('x', 'hello');
    expect(await storage.get('x')).toBe('hello');
  });

  it('returns an in-memory adapter when passed a non-object', async () => {
    const storage = createSecureStorage(42 as unknown as object);
    await storage.set('n', 'num');
    expect(await storage.get('n')).toBe('num');
  });

  it('returns an in-memory adapter when passed an object with missing methods', async () => {
    const storage = createSecureStorage({ getItemAsync: () => {} } as unknown as object);
    await storage.set('m', 'missing');
    expect(await storage.get('m')).toBe('missing');
  });

  it('returns an ExpoSecureStore adapter when passed a valid expo store', async () => {
    const backingStore = new Map<string, string>();
    const expoStore = {
      getItemAsync:    (k: string) => Promise.resolve(backingStore.get(k) ?? null),
      setItemAsync:    (k: string, v: string) => { backingStore.set(k, v); return Promise.resolve(); },
      deleteItemAsync: (k: string) => { backingStore.delete(k); return Promise.resolve(); },
    };
    const storage = createSecureStorage(expoStore);
    await storage.set('e', 'expo');
    expect(await storage.get('e')).toBe('expo');
    expect(backingStore.get('e')).toBe('expo'); // wrote through to the backing store
  });

  it('ExpoSecureStore adapter delete removes the key', async () => {
    const backingStore = new Map<string, string>();
    const expoStore = {
      getItemAsync:    (k: string) => Promise.resolve(backingStore.get(k) ?? null),
      setItemAsync:    (k: string, v: string) => { backingStore.set(k, v); return Promise.resolve(); },
      deleteItemAsync: (k: string) => { backingStore.delete(k); return Promise.resolve(); },
    };
    const storage = createSecureStorage(expoStore);
    await storage.set('del', 'value');
    await storage.delete('del');
    expect(await storage.get('del')).toBeNull();
    expect(backingStore.has('del')).toBe(false);
  });

  it('warns in __DEV__ mode when falling back to in-memory storage', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (globalThis as any).__DEV__ = true;
    createSecureStorage();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('No secure storage adapter found'),
    );
    delete (globalThis as any).__DEV__;
    warnSpy.mockRestore();
  });

  it('does NOT warn when __DEV__ is false', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (globalThis as any).__DEV__ = false;
    createSecureStorage();
    expect(warnSpy).not.toHaveBeenCalled();
    delete (globalThis as any).__DEV__;
    warnSpy.mockRestore();
  });
});

// ─── InMemoryStorage (via createSecureStorage()) ──────────────────────────────

describe('InMemoryStorage', () => {
  let storage: SecureStorageAdapter;

  beforeEach(() => {
    storage = createSecureStorage(); // always returns InMemoryStorage when no arg
  });

  it('get on a missing key returns null', async () => {
    expect(await storage.get('missing')).toBeNull();
  });

  it('set then get returns the stored value', async () => {
    await storage.set('key', 'value');
    expect(await storage.get('key')).toBe('value');
  });

  it('set overwrites a previously stored value', async () => {
    await storage.set('k', 'first');
    await storage.set('k', 'second');
    expect(await storage.get('k')).toBe('second');
  });

  it('delete removes an existing key', async () => {
    await storage.set('k', 'v');
    await storage.delete('k');
    expect(await storage.get('k')).toBeNull();
  });

  it('delete on a missing key is a no-op (does not throw)', async () => {
    await expect(storage.delete('never-set')).resolves.toBeUndefined();
  });

  it('stores multiple independent keys without cross-contamination', async () => {
    await storage.set('a', 'alpha');
    await storage.set('b', 'beta');
    expect(await storage.get('a')).toBe('alpha');
    expect(await storage.get('b')).toBe('beta');
  });

  it('stores the empty string as a valid value', async () => {
    await storage.set('empty', '');
    expect(await storage.get('empty')).toBe('');
  });
});

// ─── walletStorage helpers ────────────────────────────────────────────────────

describe('walletStorage', () => {
  let storage: SecureStorageAdapter;

  beforeEach(() => {
    storage = createSecureStorage();
  });

  // ── private key ─────────────────────────────────────────────────────────────

  it('savePrivateKey / loadPrivateKey round-trips the private key', async () => {
    await walletStorage.savePrivateKey(storage, 'default', '0xabc');
    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBe('0xabc');
  });

  it('loadPrivateKey returns null when nothing is stored', async () => {
    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBeNull();
  });

  it('deletePrivateKey removes the private key', async () => {
    await walletStorage.savePrivateKey(storage, 'default', '0xabc');
    await walletStorage.deletePrivateKey(storage, 'default');
    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBeNull();
  });

  it('deletePrivateKey on a missing key is a no-op', async () => {
    await expect(walletStorage.deletePrivateKey(storage, 'nope')).resolves.toBeUndefined();
  });

  // ── mnemonic ────────────────────────────────────────────────────────────────

  it('saveMnemonic / loadMnemonic round-trips the mnemonic', async () => {
    const mn = 'word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12';
    await walletStorage.saveMnemonic(storage, 'default', mn);
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBe(mn);
  });

  it('loadMnemonic returns null when nothing is stored', async () => {
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBeNull();
  });

  it('deleteMnemonic removes the mnemonic', async () => {
    await walletStorage.saveMnemonic(storage, 'default', 'test mnemonic');
    await walletStorage.deleteMnemonic(storage, 'default');
    expect(await walletStorage.loadMnemonic(storage, 'default')).toBeNull();
  });

  it('deleteMnemonic on a missing key is a no-op', async () => {
    await expect(walletStorage.deleteMnemonic(storage, 'nope')).resolves.toBeUndefined();
  });

  // ── key isolation ────────────────────────────────────────────────────────────

  it('different wallet IDs use separate storage keys', async () => {
    await walletStorage.savePrivateKey(storage, 'wallet-a', '0xAAA');
    await walletStorage.savePrivateKey(storage, 'wallet-b', '0xBBB');
    expect(await walletStorage.loadPrivateKey(storage, 'wallet-a')).toBe('0xAAA');
    expect(await walletStorage.loadPrivateKey(storage, 'wallet-b')).toBe('0xBBB');
  });

  it('private key and mnemonic for the same wallet ID use separate storage keys', async () => {
    await walletStorage.savePrivateKey(storage, 'default', '0xPK');
    await walletStorage.saveMnemonic(storage,  'default', 'my mnemonic');
    // Deleting one should leave the other intact
    await walletStorage.deletePrivateKey(storage, 'default');
    expect(await walletStorage.loadPrivateKey(storage, 'default')).toBeNull();
    expect(await walletStorage.loadMnemonic(storage,  'default')).toBe('my mnemonic');
  });

  it('deletePrivateKey does not affect stored mnemonic', async () => {
    await walletStorage.saveMnemonic(storage, 'w', 'seed phrase here');
    await walletStorage.deletePrivateKey(storage, 'w');
    expect(await walletStorage.loadMnemonic(storage, 'w')).toBe('seed phrase here');
  });

  it('deleteMnemonic does not affect stored private key', async () => {
    await walletStorage.savePrivateKey(storage, 'w', '0xDeadBeef');
    await walletStorage.deleteMnemonic(storage, 'w');
    expect(await walletStorage.loadPrivateKey(storage, 'w')).toBe('0xDeadBeef');
  });
});
