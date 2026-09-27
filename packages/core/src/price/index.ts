import type { PublicClient } from 'viem';
import { AGGREGATOR_ABI, CHAINLINK_FEEDS, COINGECKO_IDS } from './feeds';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PriceResult {
  /** Uppercase token symbol (e.g. "ETH", "USDC") */
  symbol: string;
  /** Current USD price */
  price: number;
  /** Where the price came from */
  source: 'chainlink' | 'coingecko';
  /** Unix timestamp of the last update (only set for chainlink source) */
  updatedAt?: number;
  /** True when chainlink data is older than 2 hours */
  stale?: boolean;
}

// ─── Chainlink helpers ────────────────────────────────────────────────────────

const TWO_HOURS_SECS = 7200;

async function fetchChainlink(
  publicClient: PublicClient,
  chainId: number,
  symbol: string,
): Promise<PriceResult | null> {
  const feeds = CHAINLINK_FEEDS[chainId];
  if (!feeds) return null;

  const address = feeds[symbol.toUpperCase()];
  if (!address) return null;

  try {
    const [roundData, rawDecimals] = await Promise.all([
      publicClient.readContract({
        address,
        abi: AGGREGATOR_ABI,
        functionName: 'latestRoundData',
      }),
      publicClient.readContract({
        address,
        abi: AGGREGATOR_ABI,
        functionName: 'decimals',
      }),
    ]);

    const answer    = roundData[1];  // int256
    const updatedAt = Number(roundData[3]);
    const decimals  = Number(rawDecimals);

    if (answer <= 0n) return null;

    const price = Number(answer) / 10 ** decimals;
    const stale = Date.now() / 1000 - updatedAt > TWO_HOURS_SECS;

    return { symbol: symbol.toUpperCase(), price, source: 'chainlink', updatedAt, stale };
  } catch {
    return null;
  }
}

// ─── CoinGecko helpers ────────────────────────────────────────────────────────

const CG_BASE = 'https://api.coingecko.com/api/v3';

async function fetchCoinGecko(symbols: string[]): Promise<Record<string, number>> {
  const ids = symbols
    .map(s => COINGECKO_IDS[s.toUpperCase()])
    .filter(Boolean);

  if (ids.length === 0) return {};

  const url = `${CG_BASE}/simple/price?ids=${ids.join(',')}&vs_currencies=usd`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`[awarizon/price] CoinGecko returned ${res.status}`);

  const data = (await res.json()) as Record<string, { usd?: number }>;

  const out: Record<string, number> = {};
  for (const sym of symbols) {
    const id    = COINGECKO_IDS[sym.toUpperCase()];
    const price = id ? data[id]?.usd : undefined;
    if (price !== undefined) out[sym.toUpperCase()] = price;
  }
  return out;
}

// ─── PriceEngine ─────────────────────────────────────────────────────────────

/**
 * Fetches USD prices via Chainlink on-chain feeds (primary) with automatic
 * fallback to CoinGecko's free API when no feed exists for the current chain.
 *
 * Attached to the SDK as `awarizon.price`.
 *
 * @example
 * ```ts
 * const { price } = await awarizon.price.get('ETH')
 * // → { symbol: 'ETH', price: 3421.57, source: 'chainlink', updatedAt: 1720000000 }
 *
 * const prices = await awarizon.price.getMany(['ETH', 'BTC', 'USDC', 'ARB'])
 * // → { ETH: { price: 3421 }, BTC: { price: 68200 }, ... }
 * ```
 */
export class PriceEngine {
  constructor(
    private readonly publicClient: PublicClient,
    private readonly chainId: number,
  ) {}

  /**
   * Get the current USD price of a single token by symbol.
   * Tries Chainlink first; falls back to CoinGecko on failure or missing feed.
   *
   * @param symbol - Token symbol: 'ETH', 'BTC', 'USDC', 'LINK', etc.
   *
   * @example
   * const { price, source } = await awarizon.price.get('ETH')
   */
  async get(symbol: string): Promise<PriceResult> {
    const sym = symbol.toUpperCase();

    // 1. Try Chainlink on the current chain
    const chainlink = await fetchChainlink(this.publicClient, this.chainId, sym);
    if (chainlink && !chainlink.stale) return chainlink;

    // 2. Fall back to CoinGecko
    if (COINGECKO_IDS[sym]) {
      try {
        const cgPrices = await fetchCoinGecko([sym]);
        const price    = cgPrices[sym];
        if (price !== undefined) {
          return { symbol: sym, price, source: 'coingecko' };
        }
      } catch {
        // CoinGecko failed — return stale chainlink if we have it
        if (chainlink) return chainlink;
      }
    }

    // 3. Return stale chainlink if that's all we have
    if (chainlink) return chainlink;

    throw new Error(
      `[awarizon/price] No price available for "${sym}". ` +
      `No Chainlink feed on chain ${this.chainId} and CoinGecko ID not registered. ` +
      `Supported symbols: ETH, BTC, BNB, MATIC, AVAX, LINK, UNI, AAVE, USDC, USDT, DAI, and more.`,
    );
  }

  /**
   * Get USD prices for multiple tokens in one call.
   * Chainlink feeds are read in parallel; CoinGecko batch-fetches all remaining
   * symbols in a single HTTP request — efficient even for large lists.
   *
   * @param symbols - Array of token symbols: ['ETH', 'BTC', 'USDC']
   *
   * @example
   * const prices = await awarizon.price.getMany(['ETH', 'BTC', 'USDC', 'ARB'])
   * console.log(prices.ETH.price)   // 3421.57
   * console.log(prices.ARB.source)  // 'coingecko' (no feed on most chains)
   */
  async getMany(symbols: string[]): Promise<Record<string, PriceResult>> {
    const syms = symbols.map(s => s.toUpperCase());

    // Fire all Chainlink lookups in parallel
    const chainlinkResults = await Promise.all(
      syms.map(sym => fetchChainlink(this.publicClient, this.chainId, sym)),
    );

    const out: Record<string, PriceResult> = {};
    const needsCG: string[] = [];

    for (let i = 0; i < syms.length; i++) {
      const sym = syms[i];
      const cl  = chainlinkResults[i];

      if (cl && !cl.stale) {
        out[sym] = cl;
      } else {
        needsCG.push(sym);
      }
    }

    // One CoinGecko call for everything that didn't resolve via Chainlink
    if (needsCG.length > 0) {
      try {
        const cgPrices = await fetchCoinGecko(needsCG);
        for (const sym of needsCG) {
          const price = cgPrices[sym];
          if (price !== undefined) {
            out[sym] = { symbol: sym, price, source: 'coingecko' };
          } else {
            // Last resort: return stale chainlink if we have it
            const cl = chainlinkResults[syms.indexOf(sym)];
            if (cl) out[sym] = cl;
          }
        }
      } catch {
        // CoinGecko failed — fill in stale chainlink values where available
        for (const sym of needsCG) {
          const cl = chainlinkResults[syms.indexOf(sym)];
          if (cl) out[sym] = cl;
        }
      }
    }

    return out;
  }

  /**
   * Check whether a Chainlink feed exists for the given symbol on the current chain.
   *
   * @example
   * awarizon.price.hasFeed('ETH')  // true on mainnet, base, polygon, etc.
   * awarizon.price.hasFeed('ARB')  // true on Arbitrum, false elsewhere
   */
  hasFeed(symbol: string): boolean {
    return !!(CHAINLINK_FEEDS[this.chainId]?.[symbol.toUpperCase()]);
  }

  /**
   * Return all symbols that have a Chainlink feed on the current chain.
   *
   * @example
   * awarizon.price.supportedSymbols()
   * // → ['ETH', 'BTC', 'LINK', 'USDC', 'USDT', 'DAI'] on Base
   */
  supportedSymbols(): string[] {
    return Object.keys(CHAINLINK_FEEDS[this.chainId] ?? {});
  }
}
