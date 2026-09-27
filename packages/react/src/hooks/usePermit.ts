import { useState, useCallback } from 'react';
import type { Address, Hex } from 'viem';
import { useSDK } from '../context';

export interface PermitSignature {
  v: number;
  r: Hex;
  s: Hex;
  deadline: bigint;
  owner: Address;
  spender: Address;
  value: bigint;
}

export interface UsePermitReturn {
  /** Call to sign the permit off-chain (no gas) */
  permit: () => Promise<PermitSignature>;
  /** Signed permit result — pass directly to your contract's permit() call */
  signature: PermitSignature | null;
  isLoading: boolean;
  error: Error | null;
}

const PERMIT_ABI = [
  { name: 'nonces',           type: 'function', stateMutability: 'view',     inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { name: 'name',             type: 'function', stateMutability: 'view',     inputs: [],                                   outputs: [{ type: 'string' }]  },
  { name: 'version',          type: 'function', stateMutability: 'view',     inputs: [],                                   outputs: [{ type: 'string' }]  },
  { name: 'DOMAIN_SEPARATOR', type: 'function', stateMutability: 'view',     inputs: [],                                   outputs: [{ type: 'bytes32' }] },
] as const;

/**
 * Sign an EIP-2612 permit off-chain. No gas required — approval is encoded
 * in the returned signature and passed to the contract's `permit()` function.
 *
 * Works with any ERC-20 that implements EIP-2612 (WSYN uses this via permit()).
 *
 * @example
 * ```tsx
 * const { permit, signature, isLoading } = usePermit({
 *   token:    WSYN_ADDRESS,
 *   owner:    userAddress,
 *   spender:  VAULT_ADDRESS,
 *   value:    100n * 10n ** 18n,
 *   deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
 * })
 *
 * // After signing, pass sig to your contract:
 * await write(signature.owner, signature.value, signature.deadline, signature.v, signature.r, signature.s)
 * ```
 */
export function usePermit(params: {
  token:    Address;
  owner:    Address | null;
  spender:  Address;
  value:    bigint;
  deadline: bigint;
}): UsePermitReturn {
  const awarizon = useSDK();
  const [signature,  setSignature]  = useState<PermitSignature | null>(null);
  const [isLoading,  setIsLoading]  = useState(false);
  const [error,      setError]      = useState<Error | null>(null);

  const permit = useCallback(async (): Promise<PermitSignature> => {
    if (!params.owner) throw new Error('[awarizon] usePermit: owner address is required');

    setIsLoading(true);
    setError(null);

    try {
      // Read token name and nonce
      const [name, nonce] = await Promise.all([
        awarizon.publicClient.readContract({
          address: params.token,
          abi: PERMIT_ABI,
          functionName: 'name',
        }) as Promise<string>,
        awarizon.publicClient.readContract({
          address: params.token,
          abi: PERMIT_ABI,
          functionName: 'nonces',
          args: [params.owner],
        }) as Promise<bigint>,
      ]);

      const domain = {
        name,
        version: '1',
        chainId: awarizon.chain.id,
        verifyingContract: params.token,
      };

      const types = {
        Permit: [
          { name: 'owner',    type: 'address' },
          { name: 'spender',  type: 'address' },
          { name: 'value',    type: 'uint256' },
          { name: 'nonce',    type: 'uint256' },
          { name: 'deadline', type: 'uint256' },
        ],
      };

      const message = {
        owner:    params.owner,
        spender:  params.spender,
        value:    params.value,
        nonce,
        deadline: params.deadline,
      };

      const sig = await awarizon.signTypedData({
        domain,
        types,
        primaryType: 'Permit',
        message,
      });

      // Split 65-byte signature into v/r/s
      const r = `0x${sig.slice(2, 66)}` as Hex;
      const s = `0x${sig.slice(66, 130)}` as Hex;
      const v = parseInt(sig.slice(130, 132), 16);

      const result: PermitSignature = {
        v, r, s,
        deadline: params.deadline,
        owner:    params.owner,
        spender:  params.spender,
        value:    params.value,
      };

      setSignature(result);
      return result;
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      throw e;
    } finally {
      setIsLoading(false);
    }
  }, [awarizon, params.token, params.owner, params.spender, params.value, params.deadline]);

  return { permit, signature, isLoading, error };
}
