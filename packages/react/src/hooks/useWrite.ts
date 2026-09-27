import type { TransactionResult } from '@awarizon/web3';
import type { BoundMethod } from '../contract';
import { useWriteContract } from './useContract';
import type { UseWriteContractReturn, InvalidationTarget } from './useContract';

export type { UseWriteContractReturn };

/**
 * Write hook bound to a contract method descriptor created by `contract()`.
 * Pass the un-called bound method — args are supplied when you call `write()`.
 *
 * @example
 * ```ts
 * const { write, estimate, gasEstimate, isPending } = useWrite(WSYN.transfer, {
 *   invalidates: [{ address: WSYN_ADDR, method: 'balanceOf' }],
 *   onSuccess: (tx) => toast('Confirmed!'),
 *   onError:   (err) => toast.error(err.message),
 * })
 * ```
 */
export function useWrite(
  method: BoundMethod,
  options?: {
    invalidates?: InvalidationTarget[];
    onSuccess?: (result: TransactionResult) => void;
    onError?: (error: Error) => void;
  },
): UseWriteContractReturn {
  return useWriteContract({
    address: method.address,
    abi: method.abi,
    method: method.method,
    invalidates: options?.invalidates,
    onSuccess: options?.onSuccess,
    onError: options?.onError,
  });
}
