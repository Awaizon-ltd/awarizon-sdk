import { useEffect, useRef } from 'react';
import type { ContractInstance } from '@awarizon/web3';

/**
 * Subscribe to a contract event. Stable across renders — the callback does not
 * need to be wrapped in useCallback; subscription never re-creates on render churn.
 *
 * @example
 * ```ts
 * useContractEvent(token, 'Transfer', (log) => console.log(log), { enabled: !!token })
 * ```
 */
export function useContractEvent(
  contract: ContractInstance | null,
  event: string,
  callback: (log: unknown) => void,
  options?: {
    enabled?: boolean;
    /** Replay events from this block number on subscribe (avoids missing early events). */
    fromBlock?: bigint;
  },
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const enabled = options?.enabled ?? true;

  useEffect(() => {
    if (!contract || !enabled) return;

    // Stable handler — same reference regardless of callback identity changes
    const handler = (log: unknown) => callbackRef.current(log);
    const unsubscribe = contract.on(event, handler, { fromBlock: options?.fromBlock });
    return unsubscribe;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract, event, enabled, options?.fromBlock]);
}
