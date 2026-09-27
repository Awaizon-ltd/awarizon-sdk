import type { CallDescriptor } from '../contract';
import { useReadContract } from './useContract';
import type { UseReadContractReturn } from './useContract';

/**
 * Reactive read hook bound to a contract descriptor created by `contract()`.
 * Eliminates the need to repeat `address`, `abi`, and `method` on every call.
 *
 * @example
 * ```ts
 * import { contract, useRead } from '@awarizon/react-native'
 * import { ERC20_ABI } from '@awarizon/web3'
 *
 * const USDC = contract('0x833589...', ERC20_ABI)
 *
 * function TokenCard({ user }: { user: Address }) {
 *   const { data: name }    = useRead(USDC.name())
 *   const { data: balance } = useRead(USDC.balanceOf(user), { pollingInterval: 10_000 })
 * }
 * ```
 */
export function useRead<T = unknown>(
  call: CallDescriptor,
  options?: { pollingInterval?: number },
): UseReadContractReturn<T> {
  return useReadContract<T>({
    address: call.address,
    abi: call.abi,
    method: call.method,
    args: call.args,
    pollingInterval: options?.pollingInterval,
  });
}
