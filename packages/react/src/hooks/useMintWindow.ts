import { useState, useEffect } from 'react';

export type MintWindowStatus = 'upcoming' | 'open' | 'ended';

export interface UseMintWindowReturn {
  status: MintWindowStatus;
  isOpen: boolean;
  /** Seconds until mint opens (0 if already open or ended) */
  startsIn: number;
  /** Seconds until mint closes (0 if not open or ended) */
  endsIn: number;
}

/**
 * Track a timed mint window defined by on-chain `validFrom` / `validUntil` timestamps.
 * Automatically counts down and transitions status — no manual polling needed.
 *
 * @example
 * ```tsx
 * const { data: validFrom  } = useRead(WSYN.validFrom())
 * const { data: validUntil } = useRead(WSYN.validUntil())
 *
 * const { status, isOpen, startsIn, endsIn } = useMintWindow({
 *   validFrom:  validFrom  ?? 0n,
 *   validUntil: validUntil ?? 0n,
 * })
 * ```
 */
export function useMintWindow(params: {
  validFrom:  bigint | number;
  validUntil: bigint | number;
}): UseMintWindowReturn {
  const fromSec  = Number(params.validFrom);
  const untilSec = Number(params.validUntil);

  const compute = () => {
    const now = Math.floor(Date.now() / 1000);
    if (now < fromSec)   return { status: 'upcoming' as const, isOpen: false, startsIn: fromSec - now, endsIn: 0 };
    if (now <= untilSec) return { status: 'open'     as const, isOpen: true,  startsIn: 0,              endsIn: untilSec - now };
    return               { status: 'ended'    as const, isOpen: false, startsIn: 0,              endsIn: 0 };
  };

  const [state, setState] = useState(compute);

  useEffect(() => {
    setState(compute());
    const id = setInterval(() => setState(compute()), 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromSec, untilSec]);

  return state;
}
