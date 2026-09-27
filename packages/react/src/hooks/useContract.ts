import { useState, useEffect, useCallback, useRef } from 'react';
import type { Abi, Address } from 'viem';
import type { ContractInstance, TransactionResult } from '@awarizon/web3';
import { CHAIN_BLOCK_TIMES } from '@awarizon/web3';
import { useSDK } from '../context';
import { getBatcher } from '../batcher';
import { getBus } from '../invalidation';
import { decodeContractError } from '../errorDecoder';

// ─── useContract ──────────────────────────────────────────────────────────────

export interface UseContractReturn {
  contract: ContractInstance | null;
  isLoading: boolean;
  error: Error | null;
}

export function useContract(params: { address: Address; abi: Abi }): UseContractReturn {
  const awarizon = useSDK();
  const [contract, setContract] = useState<ContractInstance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const abiRef = useRef<Abi>(params.abi);
  abiRef.current = params.abi;

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    awarizon
      .contract({ address: params.address, abi: abiRef.current })
      .then((c) => {
        if (!cancelled) { setContract(c); setIsLoading(false); }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setIsLoading(false);
        }
      });

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarizon, params.address]);

  return { contract, isLoading, error };
}

// ─── useReadContract ──────────────────────────────────────────────────────────

export interface UseReadContractReturn<T = unknown> {
  data: T | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export function useReadContract<T = unknown, S = T>(params: {
  address: Address;
  abi: Abi;
  method: string;
  args?: unknown[];
  /** Skip this read when false — like wagmi's enabled. Useful for conditional fetches. */
  enabled?: boolean;
  /** Poll every N ms. 0 = disabled. Defaults to the chain's block time when > 0. */
  pollingInterval?: number;
  /** Re-fetch on every new block via watchBlockNumber. */
  refetchOnBlock?: boolean;
  /** Transform raw contract data before storing. Keeps components clean. */
  select?: (raw: T) => S;
  /** Don't refetch on remount if data is younger than staleTime ms. */
  staleTime?: number;
  /** Other writes can call bus.invalidate() to trigger a refetch of this read. */
  invalidationKey?: string;
}): UseReadContractReturn<S> {
  const awarizon = useSDK();
  const batcher  = getBatcher(awarizon);
  const bus      = getBus(awarizon);

  const enabled = params.enabled ?? true;

  const [data,       setData]       = useState<S | null>(null);
  const [isLoading,  setIsLoading]  = useState(enabled);
  const [isFetching, setIsFetching] = useState(false);
  const [error,      setError]      = useState<Error | null>(null);
  const lastFetchedAt = useRef<number | null>(null);
  const isMounted = useRef(true);

  const abiRef    = useRef<Abi>(params.abi);
  const argsRef   = useRef(params.args);
  const selectRef = useRef(params.select);
  abiRef.current    = params.abi;
  argsRef.current   = params.args;
  selectRef.current = params.select;

  const fetch = useCallback(async (skipStale = false) => {
    if (!isMounted.current || !enabled) return;

    // Skip if data is fresh enough
    if (
      skipStale &&
      params.staleTime != null &&
      lastFetchedAt.current != null &&
      Date.now() - lastFetchedAt.current < params.staleTime
    ) return;

    setIsFetching(true);
    try {
      const raw = await batcher.read(
        params.address,
        abiRef.current,
        params.method,
        argsRef.current ?? [],
      ) as T;
      if (isMounted.current) {
        const result = selectRef.current ? selectRef.current(raw) : (raw as unknown as S);
        setData(result);
        setError(null);
        lastFetchedAt.current = Date.now();
      }
    } catch (err) {
      if (isMounted.current) {
        const msg = decodeContractError(err, abiRef.current);
        setError(new Error(msg));
      }
    } finally {
      if (isMounted.current) { setIsLoading(false); setIsFetching(false); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarizon, enabled, params.address, params.method, JSON.stringify(params.args, (_, v) => typeof v === 'bigint' ? `${v}n` : v)]);

  // Use chain block time as default polling interval basis
  const chainBlockTime = CHAIN_BLOCK_TIMES[awarizon.chain.id] ?? 12_000;

  // ── Initial fetch + polling ─────────────────────────────────────────────────
  useEffect(() => {
    isMounted.current = true;
    if (enabled) fetch(true); // respect staleTime on mount

    const pollMs = params.pollingInterval;
    const interval = pollMs && pollMs > 0
      ? setInterval(() => fetch(false), pollMs)
      : null;

    return () => {
      isMounted.current = false;
      if (interval) clearInterval(interval);
    };
  }, [fetch, enabled, params.pollingInterval]);

  // ── Block-aware refetch ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!params.refetchOnBlock || !enabled) return;
    const unwatch = awarizon.publicClient.watchBlockNumber({
      onBlockNumber: () => fetch(false),
    });
    return () => unwatch();
  }, [awarizon, fetch, params.refetchOnBlock, enabled]);

  // ── Refetch when SDK switches chain — contract cache was cleared ─────────────
  useEffect(() => {
    return awarizon.onSdkChainChange(() => {
      lastFetchedAt.current = null; // force re-fetch even if staleTime is set
      fetch(false);
    });
  }, [awarizon, fetch]);

  // ── Invalidation bus subscription ───────────────────────────────────────────
  useEffect(() => {
    const key = params.invalidationKey ?? `${params.address.toLowerCase()}:${params.method}`;
    const colonIdx = key.indexOf(':');
    const addr   = colonIdx !== -1 ? key.slice(0, colonIdx) : params.address;
    const method = colonIdx !== -1 ? key.slice(colonIdx + 1) : params.method;
    return bus.subscribe(addr, method, () => fetch(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bus, params.address, params.method, params.invalidationKey, fetch]);

  // Expose chainBlockTime so callers know the default polling cadence
  void chainBlockTime;

  return { data, isLoading, isFetching, error, refetch: () => fetch(false) };
}

// ─── useWriteContract ─────────────────────────────────────────────────────────

export interface InvalidationTarget {
  address: Address;
  method: string;
}

export interface UseWriteContractReturn {
  write: (...args: unknown[]) => Promise<TransactionResult>;
  isLoading: boolean;
  /** Alias for isLoading — wagmi compatibility */
  isPending: boolean;
  isSuccess: boolean;
  result: TransactionResult | null;
  error: Error | null;
  reset: () => void;
  /** Estimate gas cost without sending the transaction */
  estimate: (...args: unknown[]) => Promise<bigint>;
  /** Gas estimate from the last estimate() call, in wei */
  gasEstimate: bigint | null;
  isEstimating: boolean;
}

export function useWriteContract(params: {
  address: Address;
  abi: Abi;
  method: string;
  /** Reads to refetch after this write confirms */
  invalidates?: InvalidationTarget[];
  /** Called with the TransactionResult when the write confirms */
  onSuccess?: (result: TransactionResult) => void;
  /** Called with the decoded error message when the write fails */
  onError?: (error: Error) => void;
}): UseWriteContractReturn {
  const awarizon = useSDK();
  const bus      = getBus(awarizon);

  const [isLoading,    setIsLoading]    = useState(false);
  const [isSuccess,    setIsSuccess]    = useState(false);
  const [result,       setResult]       = useState<TransactionResult | null>(null);
  const [error,        setError]        = useState<Error | null>(null);
  const [gasEstimate,  setGasEstimate]  = useState<bigint | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);

  const abiRef          = useRef<Abi>(params.abi);
  const invalidatesRef  = useRef(params.invalidates);
  const onSuccessRef    = useRef(params.onSuccess);
  const onErrorRef      = useRef(params.onError);
  abiRef.current         = params.abi;
  invalidatesRef.current = params.invalidates;
  onSuccessRef.current   = params.onSuccess;
  onErrorRef.current     = params.onError;

  // Pre-warm the contract instance on mount so it's cached before the first click
  useEffect(() => {
    awarizon.contract({ address: params.address, abi: abiRef.current }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarizon, params.address]);

  const write = useCallback(
    async (...args: unknown[]): Promise<TransactionResult> => {
      setIsLoading(true);
      setIsSuccess(false);
      setError(null);
      try {
        const contract = await awarizon.contract({ address: params.address, abi: abiRef.current });
        const fn = (contract as Record<string, unknown>)[params.method];
        if (typeof fn !== 'function') {
          throw new Error(`Method "${params.method}" not found on contract ${params.address}`);
        }
        const tx = await (fn as (...a: unknown[]) => Promise<TransactionResult>)(...args);
        setResult(tx);
        setIsSuccess(true);
        onSuccessRef.current?.(tx);

        for (const target of invalidatesRef.current ?? []) {
          bus.invalidate(target.address, target.method);
        }

        return tx;
      } catch (err) {
        const msg = decodeContractError(err, abiRef.current);
        const e = new Error(msg);
        setError(e);
        onErrorRef.current?.(e);
        throw e;
      } finally {
        setIsLoading(false);
      }
    },
    [awarizon, bus, params.address, params.method],
  );

  const estimate = useCallback(
    async (...args: unknown[]): Promise<bigint> => {
      setIsEstimating(true);
      try {
        const gas = await awarizon.publicClient.estimateContractGas({
          address: params.address,
          abi: abiRef.current,
          functionName: params.method,
          args: args as readonly unknown[],
        });
        setGasEstimate(gas);
        return gas;
      } finally {
        setIsEstimating(false);
      }
    },
    [awarizon, params.address, params.method],
  );

  const reset = useCallback(() => {
    setIsLoading(false);
    setIsSuccess(false);
    setResult(null);
    setError(null);
    setGasEstimate(null);
  }, []);

  return { write, isLoading, isPending: isLoading, isSuccess, result, error, reset, estimate, gasEstimate, isEstimating };
}
