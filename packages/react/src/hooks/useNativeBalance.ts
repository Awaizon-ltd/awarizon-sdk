import { useState, useEffect, useCallback, useRef } from 'react';
import { formatEther, type Address } from 'viem';
import { useSDK } from '../context';

// ─── useNativeBalance ─────────────────────────────────────────────────────────

export interface UseNativeBalanceReturn {
  /** Raw balance in wei */
  balance: bigint | null;
  /** Human-readable ETH string (e.g. "1.5") — formatted via formatEther */
  formatted: string | null;
  /** True while the balance is being fetched */
  isLoading: boolean;
  /** Fetch error, if any */
  error: Error | null;
  /** Manually trigger a balance refresh */
  refetch(): Promise<void>;
}

/**
 * Fetch the native currency balance (ETH, MATIC, BNB, etc.) for any address.
 * Optionally polls on an interval to stay live.
 *
 * @param address          - The wallet or contract address to query. Pass
 *                           `undefined` to skip fetching until an address is available.
 * @param pollingInterval  - Re-fetch interval in ms. 0 = no polling (default).
 *
 * @example
 * ```tsx
 * const { formatted, refetch } = useNativeBalance(userAddress, 12_000)
 * // formatted === "1.23456789" (ETH)
 * ```
 */
export function useNativeBalance(
  address: Address | undefined,
  pollingInterval = 0,
): UseNativeBalanceReturn {
  const awarizon = useSDK();
  const [balance, setBalance]     = useState<bigint | null>(null);
  const [formatted, setFormatted] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError]         = useState<Error | null>(null);
  const isMounted = useRef(true);

  const refetch = useCallback(async () => {
    if (!address || !isMounted.current) return;
    try {
      const bal = await awarizon.publicClient.getBalance({ address });
      if (!isMounted.current) return;
      setBalance(bal);
      setFormatted(formatEther(bal));
      setError(null);
    } catch (err: unknown) {
      if (!isMounted.current) return;
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      if (isMounted.current) setIsLoading(false);
    }
  }, [awarizon, address]);

  useEffect(() => {
    isMounted.current = true;
    setIsLoading(!!address); // no loading state when address is undefined
    refetch();

    const interval = pollingInterval > 0 ? setInterval(refetch, pollingInterval) : null;

    return () => {
      isMounted.current = false;
      if (interval) clearInterval(interval);
    };
  }, [refetch, pollingInterval, address]);

  return { balance, formatted, isLoading, error, refetch };
}
