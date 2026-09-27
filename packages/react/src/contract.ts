import { useMemo } from 'react';
import type { Abi, Address } from 'viem';
import { useSDK } from './context';

// ─── Descriptors ──────────────────────────────────────────────────────────────

/** Fully-resolved read call — produced by calling a bound method with args. */
export interface CallDescriptor {
  readonly address: Address;
  readonly abi: Abi;
  readonly method: string;
  readonly args: unknown[];
}

/**
 * A bound contract method.
 * - Call it with args → produces a `CallDescriptor` for `useRead()`.
 * - Pass it directly (un-called) → `useWrite()` reads the attached metadata.
 */
export type BoundMethod = {
  (...args: unknown[]): CallDescriptor;
  readonly address: Address;
  readonly abi: Abi;
  readonly method: string;
};

// Extract every function name from an ABI type (gives autocomplete on the ref object).
type AbiFunctionName<TAbi extends Abi> =
  Extract<TAbi[number], { type: 'function'; name: string }>['name'];

export type ContractRef<TAbi extends Abi = Abi> = {
  readonly [K in AbiFunctionName<TAbi>]: BoundMethod;
};

// ─── contract() ───────────────────────────────────────────────────────────────

/**
 * Create a contract reference — a lightweight, synchronous binding of an address
 * and ABI. Use it with `useRead()` and `useWrite()` so you never repeat
 * address / abi / method strings across hook calls.
 *
 * Define it once at module level (outside any component), then use it anywhere.
 *
 * @example
 * ```ts
 * // contracts/token.ts
 * import { contract } from '@awarizon/react'
 * import { ERC20_ABI } from '@awarizon/web3'
 *
 * export const USDC = contract('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', ERC20_ABI)
 *
 * // In a component:
 * const { data: name,    isLoading }        = useRead(USDC.name())
 * const { data: balance }                   = useRead(USDC.balanceOf(userAddress), { pollingInterval: 10_000 })
 * const { write: transfer, isLoading: busy } = useWrite(USDC.transfer)
 *
 * <button onClick={() => transfer(recipient, 100n)} disabled={busy}>Send</button>
 * ```
 */
export function contract<TAbi extends Abi>(address: Address, abi: TAbi): ContractRef<TAbi> {
  const ref: Record<string, BoundMethod> = {};

  for (const item of abi as Abi) {
    if (item.type !== 'function') continue;
    const name = (item as { type: 'function'; name: string }).name;
    if (name in ref) continue; // skip overloads — first signature wins

    const fn = Object.assign(
      (...args: unknown[]): CallDescriptor => ({ address, abi: abi as Abi, method: name, args }),
      { address, abi: abi as Abi, method: name } satisfies Omit<BoundMethod, keyof CallableFunction>,
    );
    ref[name] = fn as BoundMethod;
  }

  return ref as ContractRef<TAbi>;
}

// ─── useChainContract() ───────────────────────────────────────────────────────

/**
 * Resolve a multi-chain address map to the ContractRef for the current chain.
 * Returns `null` if the current chain has no address in the map.
 *
 * Use this when your contract is deployed at different addresses on different chains.
 *
 * @example
 * ```ts
 * const WSYN_ADDRESSES = {
 *   8453: '0xBa9B08...',  // Base
 *   97:   '0xOther...',   // BSC Testnet
 * }
 *
 * function Component() {
 *   const wsyn = useChainContract(WSYN_ADDRESSES, WSYN_ABI)
 *   const { data: supply } = useRead(wsyn?.totalSupply(), { enabled: !!wsyn })
 * }
 * ```
 */
export function useChainContract<TAbi extends Abi>(
  addresses: Record<number, Address>,
  abi: TAbi,
): ContractRef<TAbi> | null {
  const awarizon = useSDK();
  const chainId  = awarizon.chain.id;

  return useMemo(() => {
    const address = addresses[chainId];
    if (!address) return null;
    return contract(address, abi);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainId]);
}
