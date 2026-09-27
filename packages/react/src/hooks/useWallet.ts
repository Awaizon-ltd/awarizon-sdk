import { useState, useCallback, useEffect } from 'react';
import type { Address, WalletClient, Hex, Chain } from 'viem';
import type {
  CreatedWallet,
  ConnectorInfo,
  SignTypedDataParams,
} from '@awarizon/wallet-engine';
import { useSDK } from '../context';
import { saveSession, clearSession } from '../sessionRestore';

// ─── Return type ──────────────────────────────────────────────────────────────

export interface UseWalletReturn {
  // ── Identity ──────────────────────────────────────────────────────────────────
  /** The currently connected wallet address, or null if no wallet is connected */
  address: Address | null;
  /** True when any wallet (internal or external) is active */
  isConnected: boolean;
  /** True during any async wallet operation (create, import, sign) */
  isLoading: boolean;
  /** True specifically while create() is running */
  isCreating: boolean;
  /** True specifically while importMnemonic() or importPrivateKey() is running */
  isImporting: boolean;
  /** Last error from a wallet operation. Cleared on the next success. */
  error: Error | null;
  /** Metadata about the active connector — type, name (e.g. "MetaMask"), icon. */
  connectorInfo: ConnectorInfo;

  // ── Chain ─────────────────────────────────────────────────────────────────────
  /** The active chain — always in sync with the connected wallet. */
  chain: Chain;
  /** Shorthand for chain.id */
  chainId: number;
  /**
   * Switch to a different chain. Accepts a chain name ("base"), chain ID (8453),
   * or a viem Chain object. Switches both the SDK and the connected wallet.
   *
   * @example
   * await switchChain("base")
   * await switchChain(42161)   // Arbitrum by ID
   */
  switchChain: (chain: Chain | string | number) => Promise<void>;
  /** True while a chain switch is in progress. */
  isSwitching: boolean;

  // ── Wallet actions ────────────────────────────────────────────────────────────
  /** Generate a fresh random wallet. Returns address and mnemonic. */
  create: () => Promise<CreatedWallet>;
  /** Import from a 12 or 24-word BIP-39 mnemonic phrase */
  importMnemonic: (mnemonic: string, accountIndex?: number) => Promise<void>;
  /** Import from a 0x-prefixed hex private key */
  importPrivateKey: (privateKey: `0x${string}`) => Promise<void>;
  /**
   * Inject an external WalletClient (wagmi, RainbowKit, etc.).
   * Prefer useWagmiSync() for automatic sync with wagmi.
   */
  connect: (walletClient: WalletClient, info?: { name?: string; icon?: string }) => void;
  /** Disconnect the wallet. Falls back to internal wallet if one is loaded. */
  disconnect: () => void;

  // ── Signing ───────────────────────────────────────────────────────────────────
  /** Sign a plain text or raw-bytes message (SIWE, off-chain auth). */
  signMessage: (message: string | { raw: Hex | Uint8Array }) => Promise<Hex>;
  /** Sign EIP-712 typed structured data. */
  signTypedData: (params: SignTypedDataParams) => Promise<Hex>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Single hook for wallet identity and chain state.
 * Chain is always in sync with the connected wallet — no mismatch to handle.
 *
 * @example
 * ```tsx
 * const { address, isConnected, chain, chainId, switchChain } = useWallet()
 *
 * // Switch chain by name, ID, or object
 * await switchChain("base")
 * await switchChain(42161)
 *
 * // Chain auto-follows when user switches network in MetaMask
 * // — no isChainMismatch, no polling, no manual checks needed
 * ```
 */
export function useWallet(): UseWalletReturn {
  const awarizon = useSDK();

  const _resolveAddress = () => {
    try { return awarizon.wallet.isConnected() ? awarizon.wallet.address() : null; }
    catch { return null; }
  };

  // ── Identity state ──────────────────────────────────────────────────────────

  const [address,     setAddress]     = useState<Address | null>(_resolveAddress);
  const [isLoading,   setIsLoading]   = useState(false);
  const [isCreating,  setIsCreating]  = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error,       setError]       = useState<Error | null>(null);
  const [connectorInfo, setConnectorInfo] = useState<ConnectorInfo>(() => {
    try { return awarizon.wallet.getConnectorInfo(); }
    catch { return { type: 'none' } as unknown as ConnectorInfo; }
  });

  // ── Chain state — single source of truth ───────────────────────────────────

  const [chain,      setChain]      = useState<Chain>(awarizon.chain);
  const [isSwitching, setIsSwitching] = useState(false);

  // Sync when SDK's chain changes (switchChain() calls from anywhere)
  useEffect(() => {
    return awarizon.onSdkChainChange(() => setChain(awarizon.chain));
  }, [awarizon]);

  // Auto-follow when external wallet switches networks (MetaMask, WalletConnect, etc.)
  // SDK chain is updated to match — no mismatch concept, no manual re-check needed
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

  // ── Wallet change subscription ──────────────────────────────────────────────

  useEffect(() => {
    const unsub = awarizon.wallet.onWalletChange(event => {
      setAddress(event.address);
      const info = awarizon.wallet.getConnectorInfo();
      setConnectorInfo(info);

      if (event.address) {
        const type = (info as { type?: string }).type;
        const connector = type === 'external' ? 'injected' : type === 'walletconnect' ? 'walletconnect' : null;
        if (connector) {
          awarizon.wallet.getChainId().then(cid => {
            saveSession(connector, event.address!, cid);
          }).catch(() => {});
        }
      } else {
        clearSession();
      }
    });
    return unsub;
  }, [awarizon]);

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

  // ── Wallet actions ─────────────────────────────────────────────────────────

  const create = useCallback(async (): Promise<CreatedWallet> => {
    setIsLoading(true);
    setIsCreating(true);
    setError(null);
    try {
      return await awarizon.wallet.create();
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      throw e;
    } finally {
      setIsLoading(false);
      setIsCreating(false);
    }
  }, [awarizon]);

  const importMnemonic = useCallback(
    async (mnemonic: string, accountIndex?: number): Promise<void> => {
      setIsLoading(true);
      setIsImporting(true);
      setError(null);
      try {
        await awarizon.wallet.importMnemonic(mnemonic, accountIndex);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
        setIsImporting(false);
      }
    },
    [awarizon],
  );

  const importPrivateKey = useCallback(
    async (privateKey: `0x${string}`): Promise<void> => {
      setIsLoading(true);
      setIsImporting(true);
      setError(null);
      try {
        await awarizon.wallet.importPrivateKey(privateKey);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
        setIsImporting(false);
      }
    },
    [awarizon],
  );

  const connect = useCallback(
    (walletClient: WalletClient, info?: { name?: string; icon?: string }): void => {
      awarizon.connectWallet(walletClient, info);
    },
    [awarizon],
  );

  const disconnect = useCallback((): void => {
    awarizon.disconnectWallet();
  }, [awarizon]);

  const signMessage = useCallback(
    async (message: string | { raw: Hex | Uint8Array }): Promise<Hex> => {
      setIsLoading(true);
      setError(null);
      try {
        return await awarizon.signMessage(message);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
      }
    },
    [awarizon],
  );

  const signTypedData = useCallback(
    async (params: SignTypedDataParams): Promise<Hex> => {
      setIsLoading(true);
      setError(null);
      try {
        return await awarizon.signTypedData(params);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
      }
    },
    [awarizon],
  );

  return {
    address,
    isConnected:   address !== null,
    isLoading,
    isCreating,
    isImporting,
    error,
    connectorInfo,
    chain,
    chainId:       chain.id,
    switchChain,
    isSwitching,
    create,
    importMnemonic,
    importPrivateKey,
    connect,
    disconnect,
    signMessage,
    signTypedData,
  };
}
