import { useEffect, useState } from 'react';
import { createPublicClient, erc20Abi, http, type Address } from 'viem';
import { isNativeToken, type ChainInfo, type Token } from '@awarizon/swap';

/** Balance of one token for one owner, in base units. Re-fetches when `nonce` changes. */
export function useBalance(chain: ChainInfo | undefined, token: Token | null, owner: string | undefined, rpcOverride?: string, nonce = 0) {
  const [balance, setBalance] = useState<string | null>(null);

  useEffect(() => {
    setBalance(null);
    if (!chain || !token || !owner) return;
    const rpc = rpcOverride ?? chain.rpcUrls[0];
    if (!rpc) return;
    let cancelled = false;

    const load = chain.type === 'evm' ? evmBalance(rpc, chain, token, owner) : solanaBalance(rpc, chain, token, owner);
    load.then((b) => { if (!cancelled) setBalance(b); }).catch(() => { if (!cancelled) setBalance(null); });
    return () => { cancelled = true; };
  }, [chain?.chainId, token?.address, owner, rpcOverride, nonce]);

  return balance;
}

async function evmBalance(rpc: string, chain: ChainInfo, token: Token, owner: string): Promise<string> {
  const client = createPublicClient({ transport: http(rpc) });
  if (isNativeToken(token, chain) && !chain.nativeCurrency.address) {
    return (await client.getBalance({ address: owner as Address })).toString();
  }
  const b = await client.readContract({ address: token.address as Address, abi: erc20Abi, functionName: 'balanceOf', args: [owner as Address] });
  return b.toString();
}

async function rpcCall(rpc: string, method: string, params: unknown[]) {
  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message);
  return json.result;
}

async function solanaBalance(rpc: string, chain: ChainInfo, token: Token, owner: string): Promise<string> {
  if (isNativeToken(token, chain)) {
    const r = await rpcCall(rpc, 'getBalance', [owner, { commitment: 'confirmed' }]);
    return String(r.value);
  }
  // Sum across all token accounts for this mint (covers Token-2022 as well)
  const r = await rpcCall(rpc, 'getTokenAccountsByOwner', [owner, { mint: token.address }, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  let total = 0n;
  for (const acc of r.value ?? []) total += BigInt(acc.account.data.parsed.info.tokenAmount.amount);
  return total.toString();
}
