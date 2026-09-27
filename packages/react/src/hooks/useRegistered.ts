import { useMemo } from 'react';
import { useSDK } from '../context';
import { contract as makeContractRef } from '../contract';
import type { ContractRef } from '../contract';
import type { Address, Abi } from 'viem';

/**
 * Return a ContractRef for a named contract registered with `awarizon.register()`.
 * Combine with `useRead` / `useWrite` for a fully reactive experience.
 *
 * @example
 * ```ts
 * // Once at app startup:
 * awarizon.register('WSYN', { address: '0xBa9B08...', abi: WSYN_ABI })
 *
 * // In any component:
 * const WSYN = useRegistered('WSYN')
 * const { data: supply } = useRead(WSYN?.totalSupply())
 * ```
 */
export function useRegistered(name: string): ContractRef | null {
  const awarizon = useSDK();

  return useMemo(() => {
    const entry = awarizon.getRegistryEntry(name);
    if (!entry) return null;
    return makeContractRef(entry.address as Address, entry.abi as Abi);
  }, [awarizon, name]);
}
