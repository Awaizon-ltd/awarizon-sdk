export interface UseMintProgressReturn {
  /** 0–100 percentage of max filled */
  percentage: number;
  /** Remaining mint slots */
  remaining: bigint;
  /** True when minted >= max */
  isFull: boolean;
}

/**
 * Calculate mint progress from `minted` and `max` values.
 * Pure computation — pass any on-chain values directly.
 *
 * @example
 * ```tsx
 * const { data: minted } = useRead(WSYN.mintedPerUser(address))
 * const { data: max    } = useRead(WSYN.MAX_PER_USER())
 *
 * const { percentage, remaining, isFull } = useMintProgress({
 *   minted: minted ?? 0n,
 *   max:    max    ?? 0n,
 * })
 * ```
 */
export function useMintProgress(params: {
  minted: bigint | number;
  max:    bigint | number;
}): UseMintProgressReturn {
  const minted = BigInt(params.minted);
  const max    = BigInt(params.max);

  if (max === 0n) return { percentage: 0, remaining: 0n, isFull: false };

  const capped     = minted > max ? max : minted;
  const remaining  = max - capped;
  const percentage = Number((capped * 10000n) / max) / 100;

  return { percentage, remaining, isFull: capped >= max };
}
