import { useState, useEffect } from 'react';
import { useSDK } from '../context';

export interface UseBlockNumberReturn {
  blockNumber: bigint | null;
  isLoading: boolean;
}

/**
 * Subscribe to the latest block number. With `watch: true`, updates on every new block.
 *
 * @example
 * ```tsx
 * const { blockNumber } = useBlockNumber({ watch: true })
 * // "last updated 3 blocks ago"
 * ```
 */
export function useBlockNumber(options?: { watch?: boolean }): UseBlockNumberReturn {
  const awarizon = useSDK();
  const [blockNumber, setBlockNumber] = useState<bigint | null>(null);
  const [isLoading,   setIsLoading]   = useState(true);

  // Fetch once on mount
  useEffect(() => {
    awarizon.publicClient.getBlockNumber()
      .then(n => { setBlockNumber(n); setIsLoading(false); })
      .catch(() => setIsLoading(false));
  }, [awarizon]);

  // Watch for new blocks if requested
  useEffect(() => {
    if (!options?.watch) return;
    const unwatch = awarizon.publicClient.watchBlockNumber({
      onBlockNumber: (n) => setBlockNumber(n),
    });
    return () => unwatch();
  }, [awarizon, options?.watch]);

  return { blockNumber, isLoading };
}
