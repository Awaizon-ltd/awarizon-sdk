import type { Abi, Address } from 'viem';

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
 * import { contract } from '@awarizon/react-native'
 * import { ERC20_ABI } from '@awarizon/web3'
 *
 * export const USDC = contract('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', ERC20_ABI)
 *
 * // In a component:
 * const { data: balance } = useRead(USDC.balanceOf(userAddress), { pollingInterval: 10_000 })
 * const { write: transfer } = useWrite(USDC.transfer)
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
