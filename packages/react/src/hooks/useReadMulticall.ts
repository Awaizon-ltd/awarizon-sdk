import { useState, useEffect, useCallback, useRef } from 'react';
import type { Abi, Address } from 'viem';
import { useSDK } from '../context';
import type { CallDescriptor } from '../contract';

export interface UseReadMulticallReturn<T extends unknown[] = unknown[]> {
  data: T | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

/**
 * Batch multiple read calls into a single multicall RPC round-trip.
 * Results are returned in the same order as the input descriptors.
 *
 * @example
 * ```tsx
 * const USDC = contract('0x833589...', ERC20_ABI)
 *
 * const { data: [name, symbol, decimals] } = useReadMulticall([
 *   USDC.name(),
 *   USDC.symbol(),
 *   USDC.decimals(),
 * ])
 * ```
 */
export function useReadMulticall<T extends unknown[] = unknown[]>(
  calls: CallDescriptor[],
  options?: { pollingInterval?: number },
): UseReadMulticallReturn<T> {
  const awarizon = useSDK();
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMounted = useRef(true);

  const callsRef = useRef(calls);
  callsRef.current = calls;

  const fetch = useCallback(async () => {
    if (!isMounted.current) return;
    setIsFetching(true);

    try {
      const results = await awarizon.multicall(
        callsRef.current.map(c => ({
          address: c.address as Address,
          abi: c.abi as Abi,
          method: c.method,
          args: c.args,
        })),
      );
      if (isMounted.current) {
        setData(results as T);
        setError(null);
      }
    } catch (err) {
      if (isMounted.current) {
        setError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
        setIsFetching(false);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarizon, calls.length]);

  useEffect(() => {
    isMounted.current = true;
    fetch();

    const interval = options?.pollingInterval && options.pollingInterval > 0
      ? setInterval(fetch, options.pollingInterval)
      : null;

    return () => {
      isMounted.current = false;
      if (interval) clearInterval(interval);
    };
  }, [fetch, options?.pollingInterval]);

  return { data, isLoading, isFetching, error, refetch: fetch };
}
