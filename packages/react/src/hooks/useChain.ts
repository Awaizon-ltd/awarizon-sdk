import { useState, useCallback, useEffect } from 'react';
import type { Chain } from 'viem';
import { useSDK } from '../context';

// ─── useChain ─────────────────────────────────────────────────────────────────

export interface UseChainReturn {
  /** The currently active chain — always in sync with the connected wallet */
  chain: Chain;
  /** Shorthand for chain.id */
  chainId: number;
  /** Human-readable chain name (e.g. "Base", "Ethereum") */
  chainName: string;
  /** True while a chain switch is in progress */
  isSwitching: boolean;
  /** Error from the last failed switch attempt */
  error: Error | null;
  /**
   * Switch to a different chain. Accepts a name, chain ID, or viem Chain object.
   * Switches both the SDK and the connected wallet.
   *
   * @example
   * await switchChain("arbitrum")
   * await switchChain(8453)   // Base by ID
   */
  switchChain: (chain: Chain | string | number) => Promise<void>;
}

/**
 * Chain state and switching — a focused subset of useWallet() for chain-selector UIs.
 * Chain auto-follows the connected wallet when the user switches networks externally.
 *
 * @example
 * ```tsx
 * const { chain, chainId, switchChain, isSwitching } = useChain()
 *
 * // Accepts name, ID, or Chain object
 * await switchChain("polygon")
 * await switchChain(42161)
 * ```
 */
export function useChain(): UseChainReturn {
  const awarizon = useSDK();
  const [chain,       setChain]       = useState<Chain>(awarizon.chain);
  const [isSwitching, setIsSwitching] = useState(false);
  const [error,       setError]       = useState<Error | null>(null);

  // Sync when SDK's chain changes from any source (programmatic or auto-follow)
  useEffect(() => {
    return awarizon.onSdkChainChange(() => setChain(awarizon.chain));
  }, [awarizon]);

  // Auto-follow when external wallet switches networks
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

  const switchChain = useCallback(
    async (target: Chain | string | number): Promise<void> => {
      setIsSwitching(true);
      setError(null);
      try {
        await awarizon.switchChain(target);
        setChain(awarizon.chain);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsSwitching(false);
      }
    },
    [awarizon],
  );

  return {
    chain,
    chainId:   chain.id,
    chainName: chain.name,
    switchChain,
    isSwitching,
    error,
  };
}
