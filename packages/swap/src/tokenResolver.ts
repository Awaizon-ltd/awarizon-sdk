import { createPublicClient, http, erc20Abi, type Address } from 'viem';
import { JUPITER_LITE_BASE_URL, LIFI_BASE_URL } from './constants';
import type { ChainInfo, SwapClientConfig, Token } from './types';

/**
 * Resolves metadata for a token that isn't in the hosted list, straight from
 * the chain (EVM) or from Jupiter / RPC (Solana). Used when users paste an
 * address into the token picker.
 */
export async function resolveTokenMetadata(
  chain: ChainInfo,
  address: string,
  config: SwapClientConfig,
): Promise<Token | null> {
  const fetchImpl = config.fetch ?? fetch;
  const rpc = config.rpcUrls?.[chain.chainId] ?? chain.rpcUrls[0];
  return chain.type === 'evm'
    ? (await resolveEvm(chain, address as Address, rpc)) ?? (await resolveViaLifi(chain, address, config, fetchImpl))
    : (await resolveViaJupiter(chain, address, config, fetchImpl))
        ?? (await resolveViaLifi(chain, address, config, fetchImpl))
        ?? (await resolveSplViaRpc(chain, address, rpc, fetchImpl));
}

async function resolveEvm(chain: ChainInfo, address: Address, rpc?: string): Promise<Token | null> {
  if (!rpc) return null;
  try {
    const client = createPublicClient({ transport: http(rpc, { timeout: 10_000 }) });
    const [symbol, name, decimals] = await Promise.all([
      client.readContract({ address, abi: erc20Abi, functionName: 'symbol' }),
      client.readContract({ address, abi: erc20Abi, functionName: 'name' }),
      client.readContract({ address, abi: erc20Abi, functionName: 'decimals' }),
    ]);
    return { chainId: chain.chainId, address, symbol, name, decimals: Number(decimals), tags: ['imported'] };
  } catch {
    return null;
  }
}

async function resolveViaLifi(chain: ChainInfo, address: string, config: SwapClientConfig, fetchImpl: typeof fetch): Promise<Token | null> {
  const lifiChain = chain.providers.lifi?.chainId ?? chain.chainId;
  if (!chain.providers.lifi) return null;
  try {
    const base = config.lifi?.baseUrl ?? LIFI_BASE_URL;
    const res = await fetchImpl(`${base}/token?chain=${lifiChain}&token=${address}`, {
      headers: config.lifi?.apiKey ? { 'x-lifi-api-key': config.lifi.apiKey } : undefined,
    });
    if (!res.ok) return null;
    const t = await res.json();
    if (!t?.symbol || t.decimals == null) return null;
    return { chainId: chain.chainId, address, symbol: t.symbol, name: t.name ?? t.symbol, decimals: t.decimals, logoURI: t.logoURI, tags: ['imported'] };
  } catch {
    return null;
  }
}

async function resolveViaJupiter(chain: ChainInfo, mint: string, config: SwapClientConfig, fetchImpl: typeof fetch): Promise<Token | null> {
  try {
    const swapBase = config.jupiter?.baseUrl ?? (config.jupiter?.apiKey ? 'https://api.jup.ag/swap/v1' : JUPITER_LITE_BASE_URL);
    const base = swapBase.replace(/\/swap\/v1\/?$/, '');
    const res = await fetchImpl(`${base}/tokens/v2/search?query=${mint}`, {
      headers: config.jupiter?.apiKey ? { 'x-api-key': config.jupiter.apiKey } : undefined,
    });
    if (!res.ok) return null;
    const list = await res.json();
    const t = Array.isArray(list) ? list.find((x: any) => x.id === mint) : null;
    if (!t) return null;
    const tags = ['imported'];
    if (t.isVerified) tags.push('verified');
    return { chainId: chain.chainId, address: mint, symbol: t.symbol, name: t.name, decimals: t.decimals, logoURI: t.icon, tags };
  } catch {
    return null;
  }
}

/** Last resort: read the mint account for decimals. Symbol falls back to a shortened mint. */
async function resolveSplViaRpc(chain: ChainInfo, mint: string, rpc: string | undefined, fetchImpl: typeof fetch): Promise<Token | null> {
  if (!rpc) return null;
  try {
    const res = await fetchImpl(rpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [mint, { encoding: 'jsonParsed' }] }),
    });
    const json = await res.json();
    const info = json?.result?.value?.data?.parsed;
    if (info?.type !== 'mint') return null;
    const short = `${mint.slice(0, 4)}…${mint.slice(-4)}`;
    return { chainId: chain.chainId, address: mint, symbol: short, name: `Unknown token ${short}`, decimals: info.info.decimals, tags: ['imported'] };
  } catch {
    return null;
  }
}
