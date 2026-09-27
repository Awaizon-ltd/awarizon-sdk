import { useState, useEffect } from 'react';
import type { Address } from 'viem';
import { useSDK } from '../context';

export interface UseContractExistsReturn {
  /** True when bytecode is present at the address on the current chain */
  exists: boolean | null;
  isLoading: boolean;
}

/**
 * Check whether a deployed contract exists at the given address on the current chain.
 * Returns `false` when on the wrong network — prevents blank or broken UI.
 *
 * @example
 * ```tsx
 * const { exists, isLoading } = useContractExists('0xBa9B08...')
 * if (!exists && !isLoading) return <WrongNetworkBanner />
 * ```
 */
export function useContractExists(address: Address | null | undefined): UseContractExistsReturn {
  const awarizon = useSDK();
  const [exists,    setExists]    = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(!!address);

  useEffect(() => {
    if (!address) { setExists(null); setIsLoading(false); return; }

    let cancelled = false;
    setIsLoading(true);

    awarizon.publicClient.getBytecode({ address })
      .then(bytecode => {
        if (!cancelled) {
          setExists(!!(bytecode && bytecode !== '0x'));
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) { setExists(null); setIsLoading(false); }
      });

    return () => { cancelled = true; };
  }, [awarizon, address, awarizon.chain.id]);

  return { exists, isLoading };
}
