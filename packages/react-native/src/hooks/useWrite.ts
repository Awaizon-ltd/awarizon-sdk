import type { BoundMethod } from '../contract';
import { useWriteContract } from './useContract';
import type { UseWriteContractReturn } from './useContract';

/**
 * Write hook bound to a contract method descriptor created by `contract()`.
 * Pass the un-called bound method — args are supplied when you actually call `write()`.
 *
 * @example
 * ```ts
 * import { contract, useWrite } from '@awarizon/react-native'
 * import { ERC20_ABI } from '@awarizon/web3'
 *
 * const USDC = contract('0x833589...', ERC20_ABI)
 *
 * function TransferButton() {
 *   const { write: transfer, isLoading } = useWrite(USDC.transfer)
 *   return <Pressable onPress={() => transfer(recipient, 100n)} disabled={isLoading}>Send</Pressable>
 * }
 * ```
 */
export function useWrite(method: BoundMethod): UseWriteContractReturn {
  return useWriteContract({
    address: method.address,
    abi: method.abi,
    method: method.method,
  });
}
