import { useState, useEffect, useCallback, useRef } from 'react';
import type { Address } from 'viem';
import type { TransactionResult } from '@awarizon/web3';
import { useSDK } from '../context';

// ─── useNFT ───────────────────────────────────────────────────────────────────

export interface UseNFTReturn {
  /** Collection name (e.g. "Bored Ape Yacht Club") */
  name: string | null;
  /** Collection symbol (e.g. "BAYC") */
  symbol: string | null;
  /** True while the initial metadata fetch is in flight */
  isLoading: boolean;
  /** Error from the metadata fetch, if any */
  error: Error | null;
  /** Returns the owner address for a given token ID */
  ownerOf(tokenId: bigint): Promise<Address>;
  /** Returns the metadata URI for a given token ID */
  tokenURI(tokenId: bigint): Promise<string>;
  /** Returns the number of NFTs owned by an address */
  balanceOf(owner: Address): Promise<bigint>;
  /** Returns the approved address for a single token */
  getApproved(tokenId: bigint): Promise<Address>;
  /** Returns whether an operator is approved to manage all tokens of an owner */
  isApprovedForAll(owner: Address, operator: Address): Promise<boolean>;
  /** Transfer a token */
  transferFrom(from: Address, to: Address, tokenId: bigint): Promise<TransactionResult>;
  /** Safe-transfer a token (checks recipient can receive ERC-721) */
  safeTransferFrom(from: Address, to: Address, tokenId: bigint): Promise<TransactionResult>;
  /** Approve an address to transfer a specific token */
  approve(to: Address, tokenId: bigint): Promise<TransactionResult>;
  /** Approve or revoke an operator for all tokens */
  setApprovalForAll(operator: Address, approved: boolean): Promise<TransactionResult>;
}

/**
 * Zero-ABI hook for ERC-721 NFT collections. Loads collection metadata on mount
 * and exposes fully typed read/write helpers — no ABI import required.
 *
 * @example
 * ```tsx
 * const { name, symbol, ownerOf, tokenURI, transferFrom } = useNFT("0x...")
 *
 * const owner = await ownerOf(1n)
 * const uri   = await tokenURI(1n)
 * await transferFrom(currentOwner, newOwner, 1n)
 * ```
 */
export function useNFT(address: Address): UseNFTReturn {
  const awarizon = useSDK();
  const [name, setName]           = useState<string | null>(null);
  const [symbol, setSymbol]       = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError]         = useState<Error | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    setIsLoading(true);
    setError(null);

    awarizon.erc721(address)
      .then(async (nft) => {
        // name/symbol are optional in ERC721Metadata — settle individually so
        // one missing implementation doesn't block the other
        const [n, s] = await Promise.allSettled([nft.name(), nft.symbol()]);
        if (!isMounted.current) return;
        setName(n.status === 'fulfilled' ? n.value : null);
        setSymbol(s.status === 'fulfilled' ? s.value : null);
      })
      .catch((err: unknown) => {
        if (!isMounted.current) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (isMounted.current) setIsLoading(false);
      });

    return () => { isMounted.current = false; };
  }, [awarizon, address]);

  const getNFT = useCallback(() => awarizon.erc721(address), [awarizon, address]);

  const ownerOf          = useCallback(async (tokenId: bigint) => (await getNFT()).ownerOf(tokenId), [getNFT]);
  const tokenURI         = useCallback(async (tokenId: bigint) => (await getNFT()).tokenURI(tokenId), [getNFT]);
  const balanceOf        = useCallback(async (owner: Address) => (await getNFT()).balanceOf(owner), [getNFT]);
  const getApproved      = useCallback(async (tokenId: bigint) => (await getNFT()).getApproved(tokenId), [getNFT]);
  const isApprovedForAll = useCallback(async (owner: Address, operator: Address) => (await getNFT()).isApprovedForAll(owner, operator), [getNFT]);
  const transferFrom     = useCallback(async (from: Address, to: Address, tokenId: bigint) => (await getNFT()).transferFrom(from, to, tokenId), [getNFT]);
  const safeTransferFrom = useCallback(async (from: Address, to: Address, tokenId: bigint) => (await getNFT()).safeTransferFrom(from, to, tokenId), [getNFT]);
  const approve          = useCallback(async (to: Address, tokenId: bigint) => (await getNFT()).approve(to, tokenId), [getNFT]);
  const setApprovalForAll = useCallback(async (operator: Address, approved: boolean) => (await getNFT()).setApprovalForAll(operator, approved), [getNFT]);

  return {
    name, symbol, isLoading, error,
    ownerOf, tokenURI, balanceOf,
    getApproved, isApprovedForAll,
    transferFrom, safeTransferFrom,
    approve, setApprovalForAll,
  };
}
