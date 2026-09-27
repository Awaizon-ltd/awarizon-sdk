import { useState, useEffect, useCallback, useRef } from 'react';
import type { Address } from 'viem';
import type { TransactionResult, EventUnsubscribe, ResolvedTokenInfo } from '@awarizon/web3';
import { useSDK } from '../context';

// ─── useToken ─────────────────────────────────────────────────────────────────

export interface UseTokenReturn {
  /** Resolved token metadata (address, decimals, symbol, name, logoURI, chain) */
  info:         ResolvedTokenInfo | null;
  /** True while the initial token info fetch is in flight */
  isLoading:    boolean;
  /** Error from the metadata fetch, if any */
  error:        Error | null;
  /** Read token balance — defaults to the connected wallet */
  balance(account?: Address): Promise<bigint>;
  /** Read total supply */
  totalSupply(): Promise<bigint>;
  /** Read allowance granted by `owner` to `spender` */
  allowance(owner: Address, spender: Address): Promise<bigint>;
  /** Send tokens — human-readable amount (100 USDC = pass 100, not 100_000_000n) */
  send(to: Address, amount: bigint | number | string): Promise<TransactionResult>;
  /** Approve a spender — pass `"max"` for unlimited */
  approve(spender: Address, amount: bigint | number | string | 'max'): Promise<TransactionResult>;
  /** transferFrom — requires prior approval from `from` */
  transferFrom(from: Address, to: Address, amount: bigint | number | string): Promise<TransactionResult>;
  /** Subscribe to Transfer or Approval events — returns an unsubscribe function */
  watch(event: 'Transfer' | 'Approval', cb: (log: unknown) => void): Promise<EventUnsubscribe>;
}

/**
 * Zero-ABI hook for ERC-20 and BEP-20 tokens.
 * Resolves by symbol, id, or address — no ABI imports or decimal math required.
 *
 * @example
 * // By symbol — registry-backed, decimals handled automatically
 * const { info, send } = useToken("usdc", "base")
 * await send(recipient, 100)   // sends exactly 100 USDC
 *
 * // By address — on-chain fallback when not in registry
 * const { info, balance } = useToken("0x...", "base")
 * const bal = await balance()  // connected wallet balance
 *
 * // BEP-20 on BSC works identically — same interface, different chain
 * const { send } = useToken("usdt", "bsc")
 * await send(recipient, 50)
 *
 * // Active chain (no explicit chain needed if SDK is configured for it)
 * const { info } = useToken("eth")
 */
export function useToken(symbolOrAddress: string, chain?: string): UseTokenReturn {
  const awarizon = useSDK();

  const [info, setInfo]         = useState<ResolvedTokenInfo | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError]       = useState<Error | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    setLoading(true);
    setError(null);

    const ref = chain
      ? awarizon.token(symbolOrAddress).on(chain)
      : awarizon.token(symbolOrAddress);

    ref.info()
      .then((i) => { if (isMounted.current) setInfo(i); })
      .catch((err: unknown) => {
        if (isMounted.current) setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => { if (isMounted.current) setLoading(false); });

    return () => { isMounted.current = false; };
  }, [awarizon, symbolOrAddress, chain]);

  const getRef = useCallback(() => {
    const ref = awarizon.token(symbolOrAddress);
    return chain ? ref.on(chain) : ref;
  }, [awarizon, symbolOrAddress, chain]);

  return {
    info,
    isLoading,
    error,
    balance:      useCallback((account?: Address) =>
      getRef().balance(account), [getRef]),
    totalSupply:  useCallback(() =>
      getRef().totalSupply(), [getRef]),
    allowance:    useCallback((owner: Address, spender: Address) =>
      getRef().allowance(owner, spender), [getRef]),
    send:         useCallback((to: Address, amount: bigint | number | string) =>
      getRef().send(to, amount), [getRef]),
    approve:      useCallback((spender: Address, amount: bigint | number | string | 'max') =>
      getRef().approve(spender, amount), [getRef]),
    transferFrom: useCallback((from: Address, to: Address, amount: bigint | number | string) =>
      getRef().transferFrom(from, to, amount), [getRef]),
    watch:        useCallback((event: 'Transfer' | 'Approval', cb: (log: unknown) => void) =>
      getRef().watch(event, cb), [getRef]),
  };
}
