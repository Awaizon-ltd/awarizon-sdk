// ─── SecureStorage abstraction ────────────────────────────────────────────────
// Provides a unified interface over Expo SecureStore and react-native-keychain.
// Falls back to in-memory storage for environments where neither is available
// (e.g. tests, plain Node.js).

export interface SecureStorageAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

// ─── In-memory fallback ───────────────────────────────────────────────────────

class InMemoryStorage implements SecureStorageAdapter {
  private store = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

// ─── Expo SecureStore adapter ─────────────────────────────────────────────────

class ExpoSecureStoreAdapter implements SecureStorageAdapter {
  private store: {
    getItemAsync(key: string): Promise<string | null>;
    setItemAsync(key: string, value: string): Promise<void>;
    deleteItemAsync(key: string): Promise<void>;
  };

  constructor(store: ExpoSecureStoreAdapter['store']) {
    this.store = store;
  }

  async get(key: string): Promise<string | null> {
    return this.store.getItemAsync(key);
  }

  async set(key: string, value: string): Promise<void> {
    return this.store.setItemAsync(key, value);
  }

  async delete(key: string): Promise<void> {
    return this.store.deleteItemAsync(key);
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────────

/**
 * Creates the best available SecureStorage adapter for the current environment.
 * Priority: expo-secure-store → in-memory fallback.
 *
 * @example
 * import * as ExpoSecureStore from "expo-secure-store"
 * const storage = createSecureStorage(ExpoSecureStore)
 */
export function createSecureStorage(expoSecureStore?: unknown): SecureStorageAdapter {
  if (expoSecureStore && typeof expoSecureStore === 'object') {
    const store = expoSecureStore as any;
    if (
      typeof store.getItemAsync === 'function' &&
      typeof store.setItemAsync === 'function' &&
      typeof store.deleteItemAsync === 'function'
    ) {
      return new ExpoSecureStoreAdapter(store);
    }
  }

  // Warn in development that keys are only in-memory
  const isDev = typeof (globalThis as any).__DEV__ !== 'undefined'
    ? (globalThis as any).__DEV__
    : false;
  if (isDev) {
    (globalThis as any)?.console?.warn(
      '[awarizon/react-native] No secure storage adapter found. ' +
      'Private keys will be stored in memory only. ' +
      'Pass expo-secure-store to createSecureStorage() for production use.',
    );
  }

  return new InMemoryStorage();
}

// ─── Wallet key helpers ───────────────────────────────────────────────────────

const WALLET_KEY_PREFIX = '@awarizon:wallet:';

/**
 * Helpers for persisting and restoring wallet private keys via SecureStorage.
 */
export const walletStorage = {
  async savePrivateKey(storage: SecureStorageAdapter, id: string, privateKey: string): Promise<void> {
    await storage.set(`${WALLET_KEY_PREFIX}${id}:pk`, privateKey);
  },

  async loadPrivateKey(storage: SecureStorageAdapter, id: string): Promise<string | null> {
    return storage.get(`${WALLET_KEY_PREFIX}${id}:pk`);
  },

  async deletePrivateKey(storage: SecureStorageAdapter, id: string): Promise<void> {
    await storage.delete(`${WALLET_KEY_PREFIX}${id}:pk`);
  },

  async saveMnemonic(storage: SecureStorageAdapter, id: string, mnemonic: string): Promise<void> {
    await storage.set(`${WALLET_KEY_PREFIX}${id}:mnemonic`, mnemonic);
  },

  async loadMnemonic(storage: SecureStorageAdapter, id: string): Promise<string | null> {
    return storage.get(`${WALLET_KEY_PREFIX}${id}:mnemonic`);
  },

  async deleteMnemonic(storage: SecureStorageAdapter, id: string): Promise<void> {
    await storage.delete(`${WALLET_KEY_PREFIX}${id}:mnemonic`);
  },
};
