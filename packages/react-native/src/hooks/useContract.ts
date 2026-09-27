import { useState, useEffect, useCallback, useRef } from 'react';
import type { Abi, Address } from 'viem';

const _bigintReplacer = (_: unknown, v: unknown) => typeof v === 'bigint' ? `${v}n` : v;
import type { ContractInstance, TransactionResult } from '@awarizon/web3';
import { useSDK } from '../context';

// ─── useContract ──────────────────────────────────────────────────────────────

export interface UseContractReturn {
  contract: ContractInstance | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Load a deployed contract and expose it reactively.
 * Regenerates whenever `address` or `abi` changes.
 */
export function useContract(params: { address: Address; abi: Abi }): UseContractReturn {
  const awarizon = useSDK();
  const [contract, setContract] = useState<ContractInstance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    awarizon
      .contract({ address: params.address, abi: params.abi })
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
  }, [params.address, JSON.stringify(params.abi)]);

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

/**
 * Call a read-only contract function reactively.
 * Re-fetches when `args` or `abi` changes.
 */
export function useReadContract<T = unknown>(params: {
  address: Address;
  abi: Abi;
  method: string;
  args?: unknown[];
  /** Poll interval in ms. 0 = no polling. Default: 0 */
  pollingInterval?: number;
}): UseReadContractReturn<T> {
  const awarizon = useSDK();
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const isMounted = useRef(true);

  const fetch = useCallback(async () => {
    if (!isMounted.current) return;
    setIsFetching(true);
    try {
      const contract = await awarizon.contract({ address: params.address, abi: params.abi });
      const fn = (contract as any)[params.method];
      if (typeof fn !== 'function') {
        throw new Error(`Method "${params.method}" not found on contract ${params.address}`);
      }
      const result = await fn(...(params.args ?? []));
      if (isMounted.current) { setData(result as T); setError(null); }
    } catch (err) {
      if (isMounted.current) {
        setError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      if (isMounted.current) { setIsLoading(false); setIsFetching(false); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awarizon, params.address, params.method, JSON.stringify(params.args, _bigintReplacer), JSON.stringify(params.abi)]);

  useEffect(() => {
    isMounted.current = true;
    fetch();
    const interval = params.pollingInterval && params.pollingInterval > 0
      ? setInterval(fetch, params.pollingInterval)
      : null;
    return () => {
      isMounted.current = false;
      if (interval) clearInterval(interval);
    };
  }, [fetch, params.pollingInterval]);

  return { data, isLoading, isFetching, error, refetch: fetch };
}

// ─── useWriteContract ─────────────────────────────────────────────────────────

export interface UseWriteContractReturn {
  write: (...args: unknown[]) => Promise<TransactionResult>;
  isLoading: boolean;
  isSuccess: boolean;
  result: TransactionResult | null;
  error: Error | null;
  reset: () => void;
}

/**
 * Execute a state-mutating contract function from React Native.
 */
export function useWriteContract(params: {
  address: Address;
  abi: Abi;
  method: string;
}): UseWriteContractReturn {
  const awarizon = useSDK();
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [result, setResult] = useState<TransactionResult | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const abiRef = useRef<Abi>(params.abi);
  abiRef.current = params.abi;

  const write = useCallback(
    async (...args: unknown[]): Promise<TransactionResult> => {
      setIsLoading(true);
      setIsSuccess(false);
      setError(null);
      try {
        const contract = await awarizon.contract({ address: params.address, abi: abiRef.current });
        const fn = (contract as any)[params.method];
        if (typeof fn !== 'function') {
          throw new Error(`Method "${params.method}" not found on contract ${params.address}`);
        }
        const tx = await fn(...args);
        setResult(tx);
        setIsSuccess(true);
        return tx;
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        throw e;
      } finally {
        setIsLoading(false);
      }
    },
    [awarizon, params.address, params.method],
  );

  const reset = useCallback(() => {
    setIsLoading(false);
    setIsSuccess(false);
    setResult(null);
    setError(null);
  }, []);

  return { write, isLoading, isSuccess, result, error, reset };
}
