/**
 * Awarizon Token Resolver — stateless, synchronous, zero dependencies.
 *
 * Indexes are built once at module load from the bundled registry JSON.
 * All lookups are O(1) via Map.
 *
 * @example
 * import { token, tryToken, allTokens } from "@awarizon/web3"
 *
 * // By symbol (case-insensitive)
 * token("usdc").address("base")           // → "0x833589fc..."
 * token("usdc").decimals("base")          // → 6
 * token("usdc").chains()                  // → ["ethereum", "base", "arbitrum", ...]
 * token("usdc").on("base").address()      // chain-bound — no need to re-pass chain
 * token("usdc").on("base").info()         // full metadata bundle
 *
 * // By address (reverse lookup)
 * token("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48").symbol()  // → "USDC"
 *
 * // Chain aliases — "eth", "arb", "op", "matic" all work
 * token("usdc").address("arb")            // → arbitrum address
 *
 * // Non-throwing variant
 * const tok = tryToken("unknown")         // → null instead of throw
 *
 * // Filter all tokens by chain
 * allTokens("base")                       // → TokenLookup[]
 */

import registryJson from './registry/awarizon.tokens.json';
import type { RegistryToken, RegistryChainEntry } from './tokenRegistry';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TokenChainInfo {
  address:  string;
  decimals: number;
  symbol:   string;
  name:     string;
  logoURI:  string;
  chain:    string;
  sources?: string[];
}

// ─── Chain alias normalization ────────────────────────────────────────────────
// Accepts common shorthand in addition to canonical registry names.

const CHAIN_ALIASES: Record<string, string> = {
  eth:        'ethereum',
  arb:        'arbitrum',
  op:         'optimism',
  matic:      'polygon',
  poly:       'polygon',
  avax:       'avalanche',
  bnb:        'bsc',
  'bnb-chain':'bsc',
  base:       'base',     // already canonical, explicit for clarity
  blast:      'blast',
  celo:       'celo',
  zk:         'zksync',
  'zksync-era':'zksync',
  world:      'worldchain',
};

function normalizeChain(chain: string): string {
  const lower = chain.toLowerCase();
  return CHAIN_ALIASES[lower] ?? lower;
}

// ─── Index construction (runs once at module load) ────────────────────────────

type Entry = RegistryToken;

// id / symbol.toLowerCase() → entry
const _bySymbol = new Map<string, Entry>();
// "chain:0xaddress" → entry  (chain-specific reverse lookup)
const _byChainAddress = new Map<string, Entry>();
// "0xaddress" → entry         (chain-agnostic reverse lookup — first chain wins)
const _byAddress = new Map<string, Entry>();

const _all = new Set<Entry>();

for (const [id, raw] of Object.entries(registryJson as Record<string, unknown>)) {
  const entry = raw as Entry;
  _all.add(entry);

  // index by id (already lowercase in the JSON)
  _bySymbol.set(id, entry);
  // index by symbol.toLowerCase() too (handles "1INCH" → id "1inch")
  _bySymbol.set(entry.symbol.toLowerCase(), entry);

  for (const [chain, cd] of Object.entries(entry.chains ?? {})) {
    const addr = (cd as { address: string }).address?.toLowerCase();
    if (!addr) continue;
    _byChainAddress.set(`${chain}:${addr}`, entry);
    if (!_byAddress.has(addr)) _byAddress.set(addr, entry);
  }
}

// ─── ChainBound ───────────────────────────────────────────────────────────────
// Returned by TokenLookup.on(chain) — chain already fixed, no need to repeat it.

export class ChainBound {
  readonly chain: string;

  constructor(
    private readonly _entry: Entry,
    chain: string,
  ) {
    this.chain = normalizeChain(chain);
  }

  /** Token contract address on this chain, or undefined if not deployed here */
  address(): string | undefined {
    return this._cd()?.address;
  }

  /** Token decimals on this chain, or undefined if not deployed here */
  decimals(): number | undefined {
    return this._cd()?.decimals;
  }

  symbol():  string { return this._entry.symbol; }
  name():    string { return this._entry.name;   }
  logo():    string { return this._entry.logoURI; }

  /** True if the token has an entry for this chain */
  exists(): boolean { return this.chain in (this._entry.chains ?? {}); }

  /** All metadata for this token on this chain, or null if not deployed here */
  info(): TokenChainInfo | null {
    const cd = this._cd();
    if (!cd) return null;
    return {
      address:  cd.address,
      decimals: cd.decimals,
      symbol:   this._entry.symbol,
      name:     this._entry.name,
      logoURI:  this._entry.logoURI,
      chain:    this.chain,
      sources:  cd.sources,
    };
  }

  private _cd(): RegistryChainEntry | undefined {
    return (this._entry.chains as Record<string, RegistryChainEntry> | undefined)?.[this.chain];
  }
}

// ─── TokenLookup ─────────────────────────────────────────────────────────────
// Chain-agnostic view. Chain must be passed to address(), decimals(), info().

export class TokenLookup {
  constructor(private readonly _entry: Entry) {}

  // ── Chain binding ─────────────────────────────────────────────────────────

  /** Bind to a specific chain — subsequent calls don't need to repeat it */
  on(chain: string): ChainBound {
    return new ChainBound(this._entry, chain);
  }

  // ── Chain-parameterised reads ─────────────────────────────────────────────

  /** Contract address on the given chain, or undefined */
  address(chain: string): string | undefined {
    return this.on(chain).address();
  }

  /** Token decimals on the given chain, or undefined */
  decimals(chain: string): number | undefined {
    return this.on(chain).decimals();
  }

  /** Full metadata for the given chain, or null if not deployed there */
  info(chain: string): TokenChainInfo | null {
    return this.on(chain).info();
  }

  // ── Chain-agnostic reads ──────────────────────────────────────────────────

  /** All registry chain names this token is deployed on */
  chains(): string[] {
    return Object.keys(this._entry.chains ?? {});
  }

  symbol():      string            { return this._entry.symbol;          }
  name():        string            { return this._entry.name;            }
  logo():        string            { return this._entry.logoURI;         }
  rank():        number | undefined { return this._entry.marketCapRank;  }
  confidence():  number | undefined { return this._entry.confidence?.final; }

  /** True if token is in the registry; pass a chain to check deployment */
  exists(chain?: string): boolean {
    if (!chain) return true;
    return normalizeChain(chain) in (this._entry.chains ?? {});
  }

  /** Raw registry entry — for advanced use cases */
  raw(): Entry { return this._entry; }
}

// ─── Error ────────────────────────────────────────────────────────────────────

export class TokenNotFoundError extends Error {
  readonly code = 'TOKEN_NOT_FOUND';
  constructor(query: string) {
    super(
      `[awarizon/web3] Token "${query}" not found in registry.\n` +
      `  • Symbol lookup is case-insensitive — check spelling\n` +
      `  • Chain aliases work: "arb", "op", "matic", "avax", "eth"\n` +
      `  • Pass a 0x address for reverse lookup: token("0x...")\n` +
      `  • Register a custom token: awarizon.registerToken(id, { chains: { ... } })`,
    );
    this.name = 'TokenNotFoundError';
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Resolve a token by symbol, id, or address. Throws if not found.
 * Use tryToken() for a null-returning variant.
 *
 * @example
 * token("usdc").address("base")        // "0x833589fc..."
 * token("USDC").on("arb").decimals()   // 6  (alias: "arb" → "arbitrum")
 * token("0xA0b86991c...").chains()     // ["ethereum", "base", ...]
 */
export function token(symbolOrAddress: string): TokenLookup {
  const result = _resolve(symbolOrAddress);
  if (!result) throw new TokenNotFoundError(symbolOrAddress);
  return result;
}

/**
 * Like token(), but returns null instead of throwing when not found.
 *
 * @example
 * const tok = tryToken("unknown")   // → null
 * const usdc = tryToken("usdc")     // → TokenLookup
 */
export function tryToken(symbolOrAddress: string): TokenLookup | null {
  return _resolve(symbolOrAddress);
}

/**
 * Resolve a token by its on-chain address on a known chain.
 * More efficient than token(address) when you already know the chain.
 *
 * @example
 * tokenByAddress("base", "0x833589fc...").symbol()  // "USDC"
 */
export function tokenByAddress(chain: string, address: string): TokenLookup | null {
  const key = `${normalizeChain(chain)}:${address.toLowerCase()}`;
  const entry = _byChainAddress.get(key);
  return entry ? new TokenLookup(entry) : null;
}

/**
 * All tokens in the registry, optionally filtered to a specific chain.
 * Results are sorted by market cap rank (ranked tokens first, then alphabetical).
 *
 * @example
 * allTokens()            // all 490+ tokens
 * allTokens("base")      // tokens deployed on Base
 * allTokens("arb")       // tokens on Arbitrum (alias works)
 */
export function allTokens(chain?: string): TokenLookup[] {
  const chainName = chain ? normalizeChain(chain) : undefined;

  const all = [..._all].map(e => new TokenLookup(e));
  const filtered = chainName
    ? all.filter(t => t.exists(chainName))
    : all;

  return filtered.sort((a, b) => {
    const ra = a.rank() ?? Infinity;
    const rb = b.rank() ?? Infinity;
    if (ra !== rb) return ra - rb;
    return a.symbol().localeCompare(b.symbol());
  });
}

// ─── Internal ─────────────────────────────────────────────────────────────────

function _resolve(symbolOrAddress: string): TokenLookup | null {
  const lower = symbolOrAddress.toLowerCase();

  // Symbol / id lookup (most common path)
  const bySymbol = _bySymbol.get(lower);
  if (bySymbol) return new TokenLookup(bySymbol);

  // Address reverse lookup
  if (/^0x[0-9a-fA-F]{40}$/i.test(symbolOrAddress)) {
    const byAddr = _byAddress.get(lower);
    if (byAddr) return new TokenLookup(byAddr);
  }

  return null;
}
