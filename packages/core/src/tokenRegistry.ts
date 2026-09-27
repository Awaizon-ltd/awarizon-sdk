import type { Address } from 'viem';

// ─── Registry types ───────────────────────────────────────────────────────────

export interface RegistryChainEntry {
  address: string;
  decimals: number;
  sources?: string[];
}

export interface RegistryToken {
  id: string;
  symbol: string;
  name: string;
  logoURI: string;
  chains: Record<string, RegistryChainEntry>;
  confidence?: { uniswap: number; coingecko: number; final: number };
  canonical?: { preferredSource: string; reasoning: string };
  marketCapRank?: number;
}

export type TokenRegistryData = Record<string, RegistryToken>;

// What developers pass to registerToken()
export interface DevTokenEntry {
  symbol: string;
  name: string;
  logoURI?: string;
  chains: Record<string, { address: string; decimals: number }>;
}

// Fully resolved token info for a specific chain — returned by TokenRef methods
export interface ResolvedTokenInfo {
  address: Address;
  decimals: number;
  symbol: string;
  name: string;
  logoURI: string;
  chain: string;
  marketCapRank?: number;
  confidence?: number;
}

// ─── Chain ID → registry chain name ──────────────────────────────────────────
// The registry uses short lowercase names; viem chains have arbitrary names/IDs.

const CHAIN_REGISTRY_NAMES: Record<number, string> = {
  // Mainnet chains — must match the registry chain name keys exactly
  1:        'ethereum',
  10:       'optimism',
  56:       'bsc',
  100:      'gnosis',
  137:      'polygon',
  250:      'fantom',
  324:      'zksync',
  480:      'worldchain',
  1101:     'polygon-zkevm',
  8453:     'base',
  42161:    'arbitrum',
  42220:    'celo',
  43114:    'avalanche',
  59144:    'linea',
  81457:    'blast',
  534352:   'scroll',
  7777777:  'zora',
};

export function chainToRegistryName(chainIdOrName: number | string): string {
  if (typeof chainIdOrName === 'string') return chainIdOrName.toLowerCase();
  return CHAIN_REGISTRY_NAMES[chainIdOrName] ?? String(chainIdOrName);
}

// ─── TokenRegistry class ──────────────────────────────────────────────────────

export class TokenRegistry {
  private _main: TokenRegistryData = {};
  private _dev: Record<string, RegistryToken> = {};
  // "chain:0xaddr" → token id
  private _addrIdx = new Map<string, string>();
  // symbol.toLowerCase() → token id (handles 1INCH → "1inch" key)
  private _symIdx  = new Map<string, string>();

  get hasData(): boolean {
    return Object.keys(this._main).length > 0;
  }

  // Load the full built-in registry (called once lazily from SDK)
  load(data: TokenRegistryData): this {
    this._main = data;
    this._rebuildIndexes();
    return this;
  }

  // Developer shortcut: register a custom token not in the built-in list.
  // Dev tokens have higher lookup priority than built-in entries.
  register(rawId: string, entry: DevTokenEntry): this {
    const id = rawId.toLowerCase();
    this._dev[id] = {
      id,
      symbol:  entry.symbol,
      name:    entry.name,
      logoURI: entry.logoURI ?? '',
      chains:  Object.fromEntries(
        Object.entries(entry.chains).map(([c, d]) => [
          c.toLowerCase(),
          { address: d.address.toLowerCase(), decimals: d.decimals },
        ]),
      ),
    };
    this._rebuildIndexes();
    return this;
  }

  // Resolve by symbol/id for a specific chain.
  // Checks dev registry first (higher trust), then built-in.
  resolve(symbolOrId: string, chainName: string): ResolvedTokenInfo | null {
    const key = symbolOrId.toLowerCase();
    const chain = chainName.toLowerCase();

    for (const src of [this._dev, this._main]) {
      // Direct id hit
      const direct = src[key];
      if (direct) {
        const cd = direct.chains[chain];
        if (cd) return this._toResolved(direct, cd, chain);
      }
      // Symbol index hit (e.g. user typed "1INCH" but key is "1inch")
      const bySymbol = src[this._symIdx.get(key) ?? ''];
      if (bySymbol) {
        const cd = bySymbol.chains[chain];
        if (cd) return this._toResolved(bySymbol, cd, chain);
      }
    }

    return null;
  }

  // Resolve by a known on-chain address for address-passed tokens.
  resolveByAddress(chainName: string, address: string): ResolvedTokenInfo | null {
    const idxKey = `${chainName.toLowerCase()}:${address.toLowerCase()}`;
    const id = this._addrIdx.get(idxKey);
    if (!id) return null;

    const entry = this._dev[id] ?? this._main[id];
    if (!entry) return null;

    const cd = entry.chains[chainName.toLowerCase()];
    if (!cd) return null;

    return this._toResolved(entry, cd, chainName.toLowerCase());
  }

  // All tokens sorted by market cap rank (dev tokens first, unranked last)
  all(): RegistryToken[] {
    const devEntries = Object.values(this._dev);
    const mainEntries = Object.values(this._main).filter(
      t => !this._dev[t.id],
    );
    return [...devEntries, ...mainEntries];
  }

  private _toResolved(
    entry: RegistryToken,
    cd: RegistryChainEntry,
    chain: string,
  ): ResolvedTokenInfo {
    return {
      address:       cd.address as Address,
      decimals:      cd.decimals,
      symbol:        entry.symbol,
      name:          entry.name,
      logoURI:       entry.logoURI,
      chain,
      marketCapRank: entry.marketCapRank,
      confidence:    entry.confidence?.final,
    };
  }

  private _rebuildIndexes(): void {
    this._addrIdx.clear();
    this._symIdx.clear();

    // Process dev tokens first so they win on symbol conflicts
    for (const [id, token] of [
      ...Object.entries(this._dev),
      ...Object.entries(this._main),
    ]) {
      const symKey = token.symbol.toLowerCase();
      if (!this._symIdx.has(symKey)) this._symIdx.set(symKey, id);

      for (const [chain, cd] of Object.entries(token.chains)) {
        if (cd.address) {
          this._addrIdx.set(`${chain}:${cd.address.toLowerCase()}`, id);
        }
      }
    }
  }
}
