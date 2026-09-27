import { useState, useCallback, useEffect, useRef } from 'react';
import type { Address, Chain } from 'viem';
import type { AwarizonWeb3, TransactionResult, CreatedWallet } from '@awarizon/web3';
import type { SecureStorageAdapter } from '../storage/secure';
import { walletStorage } from '../storage/secure';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UseRNWalletOptions {
  awarizon: AwarizonWeb3;
  storage?: SecureStorageAdapter;
  /** Wallet ID used as the storage key. Default: "default" */
  walletId?: string;
  /** Auto-restore wallet from secure storage on mount. Default: true */
  autoRestore?: boolean;
}

export interface UseRNWalletReturn {
  address: Address | null;
  isConnected: boolean;
  isLoading: boolean;
  error: Error | null;

  // ── Chain ─────────────────────────────────────────────────────────────────
  /** The active chain — always in sync with the connected wallet */
  chain: Chain;
  /** Shorthand for chain.id */
  chainId: number;
  /** True while a chain switch is in progress */
  isSwitching: boolean;
  /**
   * Switch to a different chain. Accepts a name, chain ID, or viem Chain object.
   * @example
   * await switchChain("bsc")
   * await switchChain(56)
   */
  switchChain: (chain: Chain | string | number) => Promise<void>;

  /** Create and persist a new wallet */
  create: () => Promise<CreatedWallet>;
  /** Import from mnemonic and persist */
  importMnemonic: (mnemonic: string) => Promise<void>;
  /** Import from private key and persist */
  importPrivateKey: (privateKey: `0x${string}`) => Promise<void>;
  /** Delete stored wallet and disconnect */
  deleteWallet: () => Promise<void>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * React Native-aware wallet hook that:
 *  - integrates with `SecureStorageAdapter` (expo-secure-store or keychain)
 *  - auto-restores persisted wallets on mount
 *  - persists new wallets securely on creation / import
 *  - tracks chain state with auto-follow when user switches networks externally
 *
 * Works in both Expo and bare React Native projects.
 *
 * @example
 * ```tsx
 * import * as ExpoSecureStore from "expo-secure-store"
 * import { createSecureStorage } from "@awarizon/react-native"
 *
 * const storage = createSecureStorage(ExpoSecureStore)
 * const { address, create, chain, switchChain } = useRNWallet({ awarizon, storage })
 * ```
 */
export function useRNWallet({
  awarizon,
  storage,
  walletId = 'default',
  autoRestore = true,
}: UseRNWalletOptions): UseRNWalletReturn {
  const [address,     setAddress]     = useState<Address | null>(null);
  const [isLoading,   setIsLoading]   = useState(autoRestore && !!storage);
  const [error,       setError]       = useState<Error | null>(null);
  const [chain,       setChain]       = useState<Chain>(awarizon.chain);
  const [isSwitching, setIsSwitching] = useState(false);
  const isMounted = useRef(true);

  // ── Sync chain when SDK's chain changes ───────────────────────────────────
  useEffect(() => {
    return awarizon.onSdkChainChange(() => setChain(awarizon.chain));
  }, [awarizon]);

  // ── Auto-follow when external wallet switches networks ─────────────────────
  useEffect(() => {
    return awarizon.wallet.onChainChange(() => {
      awarizon.wallet.getChainId()
        .then(walletChainId => {
          if (walletChainId !== awarizon.chain.id) {
            awarizon.switchChain(walletChainId).catch(() => {});
          }
        })
        .catch(() => {});
    });
  }, [awarizon]);

  // ── Auto-restore from secure storage ───────────────────────────────────────
  useEffect(() => {
    if (!autoRestore || !storage) return;

    isMounted.current = true;
    setIsLoading(true);

    (async () => {
      try {
        const pk = await walletStorage.loadPrivateKey(storage, walletId);
        if (pk) {
          const imported = await awarizon.wallet.importPrivateKey(pk as `0x${string}`);
          if (isMounted.current) setAddress(imported.address);
          return;
        }

        const mn = await walletStorage.loadMnemonic(storage, walletId);
        if (mn) {
          const imported = await awarizon.wallet.importMnemonic(mn);
          if (isMounted.current) setAddress(imported.address);
        }
      } catch (err) {
        if (isMounted.current) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (isMounted.current) setIsLoading(false);
      }
    })();

    return () => { isMounted.current = false; };
  }, []); // run once on mount

  // ── Chain switch ───────────────────────────────────────────────────────────
  const switchChain = useCallback(
    async (target: Chain | string | number): Promise<void> => {
      setIsSwitching(true);
      try {
        await awarizon.switchChain(target);
        setChain(awarizon.chain);
      } finally {
        setIsSwitching(false);
      }
    },
    [awarizon],
  );

  // ── Create ─────────────────────────────────────────────────────────────────
  const create = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const wallet = await awarizon.wallet.create();
      if (storage) {
        await walletStorage.saveMnemonic(storage, walletId, wallet.mnemonic);
      }
      setAddress(wallet.address);
      return wallet;
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      throw e;
    } finally {
      setIsLoading(false);
    }
  }, [awarizon, storage, walletId]);

  // ── Import mnemonic ────────────────────────────────────────────────────────
  const importMnemonic = useCallback(
    async (mnemonic: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const imported = await awarizon.wallet.importMnemonic(mnemonic);
        if (storage) {
          await walletStorage.saveMnemonic(storage, walletId, mnemonic);
        }
        setAddress(imported.address);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
      }
    },
    [awarizon, storage, walletId],
  );

  // ── Import private key ─────────────────────────────────────────────────────
  const importPrivateKey = useCallback(
    async (privateKey: `0x${string}`) => {
      setIsLoading(true);
      setError(null);
      try {
        const imported = await awarizon.wallet.importPrivateKey(privateKey);
        if (storage) {
          await walletStorage.savePrivateKey(storage, walletId, privateKey);
        }
        setAddress(imported.address);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
      }
    },
    [awarizon, storage, walletId],
  );

  // ── Delete wallet ──────────────────────────────────────────────────────────
  const deleteWallet = useCallback(async () => {
    if (storage) {
      try {
        await Promise.all([
          walletStorage.deletePrivateKey(storage, walletId),
          walletStorage.deleteMnemonic(storage, walletId),
        ]);
      } catch (err) {
        setError(err instanceof Error ? err : new Error(String(err)));
      }
    }
    awarizon.wallet.disconnect();
    setAddress(null);
  }, [awarizon, storage, walletId]);

  return {
    address,
    isConnected: address !== null,
    isLoading,
    error,
    chain,
    chainId:    chain.id,
    isSwitching,
    switchChain,
    create,
    importMnemonic,
    importPrivateKey,
    deleteWallet,
  };
}
