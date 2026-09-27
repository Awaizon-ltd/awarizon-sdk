import { useState, useEffect } from 'react';
import type { Hex, TransactionReceipt } from 'viem';
import { useSDK } from '../context';

export type TxStatus = 'idle' | 'pending' | 'confirmed' | 'failed';

export interface UseTransactionStatusReturn {
  status: TxStatus;
  confirmations: number;
  receipt: TransactionReceipt | null;
  isLoading: boolean;
}

/**
 * Watch a submitted transaction hash and expose its confirmation status.
 * Pass `null` or `undefined` to stay in idle state.
 *
 * @example
 * ```tsx
 * const { write, result } = useWrite(WSYN.transfer)
 * const { status, confirmations } = useTransactionStatus(result?.hash ?? null)
 *
 * // status: 'idle' | 'pending' | 'confirmed' | 'failed'
 * ```
 */
export function useTransactionStatus(hash: Hex | null | undefined): UseTransactionStatusReturn {
  const awarizon = useSDK();
  const [status,        setStatus]        = useState<TxStatus>('idle');
  const [confirmations, setConfirmations] = useState(0);
  const [receipt,       setReceipt]       = useState<TransactionReceipt | null>(null);

  useEffect(() => {
    if (!hash) {
      setStatus('idle');
      setConfirmations(0);
      setReceipt(null);
      return;
    }

    let cancelled = false;
    setStatus('pending');
    setConfirmations(0);
    setReceipt(null);

    awarizon.publicClient.waitForTransactionReceipt({ hash })
      .then(async (rec) => {
        if (cancelled) return;
        setReceipt(rec);
        setStatus(rec.status === 'success' ? 'confirmed' : 'failed');

        // Count confirmations after receipt
        const latest = await awarizon.publicClient.getBlockNumber();
        if (!cancelled) setConfirmations(Number(latest - rec.blockNumber) + 1);
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });

    return () => { cancelled = true; };
  }, [awarizon, hash]);

  return {
    status,
    confirmations,
    receipt,
    isLoading: status === 'pending',
  };
}
