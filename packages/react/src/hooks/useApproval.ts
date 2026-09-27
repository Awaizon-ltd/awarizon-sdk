import { useMemo } from 'react';
import type { Address } from 'viem';
import { ERC20_ABI } from '@awarizon/web3';
import type { Abi } from 'viem';
import { contract as makeRef } from '../contract';
import { useReadContract } from './useContract';
import { useWriteContract } from './useContract';

export interface UseApprovalReturn {
  /** True when allowance >= amount */
  isApproved: boolean;
  /** True while checking allowance */
  isCheckingAllowance: boolean;
  /** Current raw allowance value */
  allowance: bigint | null;
  /** True while the approve() transaction is pending */
  isApproving: boolean;
  /** Trigger the ERC-20 approve transaction */
  approve: () => Promise<void>;
  error: Error | null;
}

/**
 * Unified approve + allowance hook for ERC-20 gating patterns.
 * Checks current allowance, exposes `isApproved`, and provides one-click `approve()`.
 *
 * @example
 * ```tsx
 * const { isApproved, isApproving, approve } = useApproval({
 *   token:   USDC_ADDRESS,
 *   owner:   userAddress,
 *   spender: WSYN_ADDRESS,
 *   amount:  mintAmount,
 * })
 *
 * <button onClick={approve} disabled={isApproved || isApproving}>
 *   {isApproved ? 'Approved' : isApproving ? 'Approving…' : 'Approve'}
 * </button>
 * ```
 */
export function useApproval(params: {
  token:   Address;
  owner:   Address | null;
  spender: Address;
  amount:  bigint;
  enabled?: boolean;
}): UseApprovalReturn {
  const enabled = (params.enabled ?? true) && !!params.owner;

  const allowanceRead = useReadContract<bigint>({
    address: params.token,
    abi: ERC20_ABI as unknown as Abi,
    method: 'allowance',
    args: [params.owner ?? '0x0000000000000000000000000000000000000000', params.spender],
    enabled,
    staleTime: 5_000,
  });

  const approveWrite = useWriteContract({
    address: params.token,
    abi: ERC20_ABI as unknown as Abi,
    method: 'approve',
    invalidates: [{ address: params.token, method: 'allowance' }],
  });

  const allowance   = allowanceRead.data ?? null;
  const isApproved  = allowance !== null && allowance >= params.amount;

  const approve = async () => {
    await approveWrite.write(params.spender, params.amount);
  };

  return {
    isApproved,
    isCheckingAllowance: allowanceRead.isLoading,
    allowance,
    isApproving: approveWrite.isLoading,
    approve,
    error: allowanceRead.error ?? approveWrite.error,
  };
}
