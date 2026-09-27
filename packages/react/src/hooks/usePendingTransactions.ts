import { useState, useEffect, useCallback } from 'react';
import type { Hex } from 'viem';
import { useSDK } from '../context';

const STORAGE_KEY = 'awarizon:pending';

export interface PendingTransaction {
  hash: Hex;
  method: string;
  address: string;
  submittedAt: number;
  chainId: number;
}

export interface UsePendingTransactionsReturn {
  pending: PendingTransaction[];
  addPending: (tx: Omit<PendingTransaction, 'submittedAt'>) => void;
  clearPending: (hash: Hex) => void;
}

function load(): PendingTransaction[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return raw ? (JSON.parse(raw) as PendingTransaction[]) : [];
  } catch { return []; }
}

function save(txs: PendingTransaction[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(txs));
    }
  } catch { /* storage unavailable */ }
}

/**
 * Track submitted transactions across page reloads.
 * Pending hashes are persisted to localStorage and polled until confirmed.
 *
 * @example
 * ```tsx
 * const { pending, addPending } = usePendingTransactions()
 * // After write():
 * addPending({ hash: tx.hash, method: 'transfer', address: TOKEN_ADDR, chainId: 8453 })
 * ```
 */
export function usePendingTransactions(): UsePendingTransactionsReturn {
  const awarizon = useSDK();
  const [pending, setPending] = useState<PendingTransaction[]>(load);

  const addPending = useCallback((tx: Omit<PendingTransaction, 'submittedAt'>) => {
    setPending(prev => {
      if (prev.some(p => p.hash === tx.hash)) return prev;
      const next = [...prev, { ...tx, submittedAt: Date.now() }];
      save(next);
      return next;
    });
  }, []);

  const clearPending = useCallback((hash: Hex) => {
    setPending(prev => {
      const next = prev.filter(p => p.hash !== hash);
      save(next);
      return next;
    });
  }, []);

  // Poll all pending txs for confirmation, clear when mined
  useEffect(() => {
    if (!pending.length) return;

    const controllers = pending.map(tx => {
      const controller = new AbortController();

      awarizon.publicClient
        .waitForTransactionReceipt({ hash: tx.hash })
        .then(() => {
          if (!controller.signal.aborted) clearPending(tx.hash);
        })
        .catch(() => { /* receipt unavailable / wrong chain — leave pending */ });

      return controller;
    });

    return () => controllers.forEach(c => c.abort());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.length, awarizon]);

  // Prune transactions older than 24h on mount
  useEffect(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    setPending(prev => {
      const next = prev.filter(p => p.submittedAt > cutoff);
      if (next.length !== prev.length) save(next);
      return next;
    });
  }, []);

  return { pending, addPending, clearPending };
}
