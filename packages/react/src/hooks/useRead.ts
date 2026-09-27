import type { CallDescriptor } from '../contract';
import { useReadContract } from './useContract';
import type { UseReadContractReturn } from './useContract';

/**
 * Reactive read hook bound to a contract descriptor created by `contract()`.
 * Automatically batched with other useRead() calls in the same render tick.
 *
 * @example
 * ```ts
 * const { data: balance } = useRead(USDC.balanceOf(user), {
 *   enabled: !!user,
 *   staleTime: 30_000,
 *   select: (raw) => formatUnits(raw as bigint, 6),
 *   refetchOnBlock: true,
 * })
 * ```
 */
export function useRead<T = unknown, S = T>(
  call: CallDescriptor,
  options?: {
    enabled?: boolean;
    pollingInterval?: number;
    refetchOnBlock?: boolean;
    staleTime?: number;
    select?: (raw: T) => S;
    invalidationKey?: string;
  },
): UseReadContractReturn<S> {
  return useReadContract<T, S>({
    address: call.address,
    abi: call.abi,
    method: call.method,
    args: call.args,
    enabled: options?.enabled,
    pollingInterval: options?.pollingInterval,
    refetchOnBlock: options?.refetchOnBlock,
    staleTime: options?.staleTime,
    select: options?.select,
    invalidationKey: options?.invalidationKey,
  });
}
