import { useState, useEffect, useCallback, useRef } from 'react';
import type { PriceResult } from '@awarizon/web3';
import { useSDK } from '../context';

// ─── usePrice ─────────────────────────────────────────────────────────────────

export interface UsePriceReturn {
  /** Current USD price, or null while loading */
  price: number | null;
  /** Full result object including source and staleness */
  data: PriceResult | null;
  isLoading: boolean;
  error: Error | null;
  /** Manually re-fetch the price */
  refresh(): void;
}

/**
 * Hook for fetching the USD price of a single token.
 * Uses Chainlink on-chain feeds as the primary source with automatic fallback
 * to CoinGecko's free API when no feed exists for the current chain.
 *
 * @param symbol - Token symbol: 'ETH', 'BTC', 'USDC', 'LINK', 'ARB', etc.
 * @param options.refreshInterval - Auto-refresh interval in ms. Default: 60 000 (1 min).
 *                                  Pass 0 to disable auto-refresh.
 *
 * @example
 * ```tsx
 * const { price, data, isLoading } = usePrice('ETH')
 *
 * if (isLoading) return <Spinner />
 * return <span>${price?.toFixed(2)} ({data?.source})</span>
 * ```
 */
export function usePrice(
  symbol: string,
  options?: { refreshInterval?: number },
): UsePriceReturn {
  const awarizon        = useSDK();
  const refreshInterval = options?.refreshInterval ?? 60_000;

  const [data, setData]         = useState<PriceResult | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError]       = useState<Error | null>(null);
  const isMounted               = useRef(true);
  const [tick, setTick]         = useState(0);

  useEffect(() => {
    isMounted.current = true;
    setLoading(true);
    setError(null);

    awarizon.price.get(symbol)
      .then((result) => {
        if (!isMounted.current) return;
        setData(result);
      })
      .catch((err: unknown) => {
        if (!isMounted.current) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (isMounted.current) setLoading(false);
      });

    return () => { isMounted.current = false; };
  }, [awarizon, symbol, tick]);

  // Auto-refresh timer
  useEffect(() => {
    if (!refreshInterval) return;
    const id = setInterval(() => setTick(t => t + 1), refreshInterval);
    return () => clearInterval(id);
  }, [refreshInterval]);

  const refresh = useCallback(() => setTick(t => t + 1), []);

  return { price: data?.price ?? null, data, isLoading, error, refresh };
}

// ─── usePrices ────────────────────────────────────────────────────────────────

export interface UsePricesReturn {
  /** Map of uppercase symbol → PriceResult */
  prices: Record<string, PriceResult>;
  isLoading: boolean;
  error: Error | null;
  /** Manually re-fetch all prices */
  refresh(): void;
}

/**
 * Hook for fetching USD prices of multiple tokens in a single call.
 * Chainlink feeds are batched in parallel; remaining symbols are resolved
 * via a single CoinGecko request — efficient even for large lists.
 *
 * @param symbols - Array of token symbols: ['ETH', 'BTC', 'USDC', 'ARB']
 * @param options.refreshInterval - Auto-refresh interval in ms. Default: 60 000 (1 min).
 *                                  Pass 0 to disable auto-refresh.
 *
 * @example
 * ```tsx
 * const { prices, isLoading } = usePrices(['ETH', 'BTC', 'USDC', 'LINK'])
 *
 * if (isLoading) return <Spinner />
 * return (
 *   <ul>
 *     {Object.entries(prices).map(([sym, { price }]) => (
 *       <li key={sym}>{sym}: ${price.toFixed(2)}</li>
 *     ))}
 *   </ul>
 * )
 * ```
 */
export function usePrices(
  symbols: string[],
  options?: { refreshInterval?: number },
): UsePricesReturn {
  const awarizon        = useSDK();
  const refreshInterval = options?.refreshInterval ?? 60_000;

  // Stable key so the effect only re-runs when the list actually changes
  const symbolsKey = symbols.map(s => s.toUpperCase()).sort().join(',');

  const [prices, setPrices]     = useState<Record<string, PriceResult>>({});
  const [isLoading, setLoading] = useState(true);
  const [error, setError]       = useState<Error | null>(null);
  const isMounted               = useRef(true);
  const [tick, setTick]         = useState(0);

  useEffect(() => {
    if (symbols.length === 0) {
      setLoading(false);
      return;
    }

    isMounted.current = true;
    setLoading(true);
    setError(null);

    awarizon.price.getMany(symbols)
      .then((result) => {
        if (!isMounted.current) return;
        setPrices(result);
      })
      .catch((err: unknown) => {
        if (!isMounted.current) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (isMounted.current) setLoading(false);
      });

    return () => { isMounted.current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarizon, symbolsKey, tick]);

  useEffect(() => {
    if (!refreshInterval) return;
    const id = setInterval(() => setTick(t => t + 1), refreshInterval);
    return () => clearInterval(id);
  }, [refreshInterval]);

  const refresh = useCallback(() => setTick(t => t + 1), []);

  return { prices, isLoading, error, refresh };
}
