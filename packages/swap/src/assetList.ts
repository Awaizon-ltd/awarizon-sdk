import { DEFAULT_ASSET_LIST_URLS } from './constants';
import { TokenNotFoundError, SwapError } from './errors';
import { resolveTokenMetadata } from './tokenResolver';
import type { ChainInfo, SwapClientConfig, SwapList, Token } from './types';
import { detectAddressType, isValidAddress } from './utils';

const CACHE_KEY = 'awz-swap:list:v1';
const IMPORTED_KEY = 'awz-swap:imported:v1';
const DEFAULT_TTL = 60 * 60 * 1000;

interface CachedList { url: string; fetchedAt: number; list: SwapList }

// localStorage can be missing (SSR, RN) or throw (private mode) — every access is guarded.
const storage = {
  get<T>(key: string): T | null {
    try { const v = globalThis.localStorage?.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
  },
  set(key: string, value: unknown) {
    try { globalThis.localStorage?.setItem(key, JSON.stringify(value)); } catch { /* quota / private mode */ }
  },
};

const tokenKey = (chainId: number, address: string, evm: boolean) => `${chainId}:${evm ? address.toLowerCase() : address}`;

/**
 * The runtime token + chain registry. Loads the hosted Awarizon swap list
 * (stale-while-revalidate), merges tokens the user imported by address, and
 * resolves unknown addresses on-chain.
 */
export class AssetList {
  private list: SwapList | null = null;
  private loading: Promise<SwapList> | null = null;
  private byKey = new Map<string, Token>();
  private byChain = new Map<number, Token[]>();
  private chainMap = new Map<number, ChainInfo>();
  private imported: Token[] = storage.get<Token[]>(IMPORTED_KEY) ?? [];
  private listeners = new Set<() => void>();

  constructor(private readonly config: SwapClientConfig = {}) {
    if (config.assetList) this.ingest(config.assetList);
  }

  get loaded(): boolean { return this.list !== null; }
  get version(): string | null {
    const v = this.list?.version;
    return v ? `${v.major}.${v.minor}.${v.patch}` : null;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Load the list once; subsequent calls return the cached promise. */
  load(): Promise<SwapList> {
    if (this.list) return Promise.resolve(this.list);
    if (this.loading) return this.loading;

    const urls = this.urls();
    const ttl = this.config.assetListTtlMs ?? DEFAULT_TTL;
    const cached = storage.get<CachedList>(CACHE_KEY);
    if (cached && urls.includes(cached.url)) {
      this.ingest(cached.list);
      if (Date.now() - cached.fetchedAt > ttl) void this.refresh().catch(() => {});
      return Promise.resolve(cached.list);
    }

    this.loading = this.refresh().finally(() => { this.loading = null; });
    return this.loading;
  }

  /** Force a network fetch, trying each configured URL in order. */
  async refresh(): Promise<SwapList> {
    const fetchImpl = this.config.fetch ?? fetch;
    let lastErr: unknown;
    for (const url of this.urls()) {
      try {
        const res = await fetchImpl(url, { headers: { accept: 'application/json' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const list = (await res.json()) as SwapList;
        if (!Array.isArray(list.tokens) || !Array.isArray(list.chains)) throw new Error('Malformed asset list');
        storage.set(CACHE_KEY, { url, fetchedAt: Date.now(), list } satisfies CachedList);
        this.ingest(list);
        return list;
      } catch (err) {
        lastErr = err;
      }
    }
    if (this.list) return this.list;
    throw new SwapError(`Could not load asset list: ${(lastErr as Error)?.message ?? 'unknown error'}`, 'ASSET_LIST_UNAVAILABLE', lastErr);
  }

  // ─── Chains ─────────────────────────────────────────────────────────────────

  chains(opts: { includeTestnets?: boolean; includeDisabled?: boolean } = {}): ChainInfo[] {
    return (this.list?.chains ?? []).filter((c) =>
      (opts.includeTestnets || !c.testnet) &&
      (opts.includeDisabled || (!c.disabled && Object.keys(c.providers).length > 0)));
  }

  getChain(chainId: number): ChainInfo | undefined {
    return this.chainMap.get(chainId);
  }

  requireChain(chainId: number): ChainInfo {
    const c = this.chainMap.get(chainId);
    if (!c) throw new SwapError(`Chain ${chainId} is not in the asset list`, 'UNSUPPORTED_CHAIN');
    return c;
  }

  // ─── Tokens ─────────────────────────────────────────────────────────────────

  tokens(chainId: number): Token[] {
    const imported = this.imported.filter((t) => t.chainId === chainId);
    return [...(this.byChain.get(chainId) ?? []), ...imported];
  }

  nativeToken(chainId: number): Token | undefined {
    return this.byChain.get(chainId)?.find((t) => t.tags?.includes('native'));
  }

  findToken(chainId: number, address: string): Token | undefined {
    const evm = this.chainMap.get(chainId)?.type !== 'svm';
    const k = tokenKey(chainId, address, evm);
    return this.byKey.get(k) ?? this.imported.find((t) => tokenKey(t.chainId, t.address, evm) === k);
  }

  /** Symbol lookup, preferring list tokens over imported ones. */
  findBySymbol(chainId: number, symbol: string): Token | undefined {
    const s = symbol.toLowerCase();
    return this.tokens(chainId).find((t) => t.symbol.toLowerCase() === s);
  }

  /**
   * Search by symbol, name or address. Pasted addresses that aren't listed are
   * resolved on-chain and returned (tagged `imported`) — call `importToken`
   * once the user confirms to persist them.
   */
  async search(query: string, chainId: number, limit = 50): Promise<Token[]> {
    await this.load();
    const q = query.trim();
    const chain = this.requireChain(chainId);
    if (!q) return this.tokens(chainId).slice(0, limit);

    if (detectAddressType(q) === chain.type) {
      const hit = this.findToken(chainId, q);
      if (hit) return [hit];
      const resolved = await resolveTokenMetadata(chain, q, this.config);
      return resolved ? [resolved] : [];
    }

    const lq = q.toLowerCase();
    const scored: { t: Token; s: number }[] = [];
    for (const t of this.tokens(chainId)) {
      const sym = t.symbol.toLowerCase();
      const name = t.name.toLowerCase();
      let s = 0;
      if (sym === lq) s = 100;
      else if (sym.startsWith(lq)) s = 80 - Math.min(sym.length - lq.length, 20);
      else if (name.startsWith(lq)) s = 60;
      else if (sym.includes(lq)) s = 40;
      else if (name.includes(lq)) s = 30;
      if (s) scored.push({ t, s: s + (t.tags?.includes('native') ? 5 : 0) });
    }
    return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.t);
  }

  /** Resolve any address to a Token — from the list, the user's imports, or on-chain. */
  async resolveToken(chainId: number, address: string): Promise<Token> {
    await this.load();
    const chain = this.requireChain(chainId);
    if (!isValidAddress(address, chain.type)) throw new TokenNotFoundError(chainId, address);
    const known = this.findToken(chainId, address);
    if (known) return known;
    const resolved = await resolveTokenMetadata(chain, address, this.config);
    if (!resolved) throw new TokenNotFoundError(chainId, address);
    return resolved;
  }

  /** Persist a user-imported token (localStorage) so it appears in future sessions. */
  importToken(token: Token): void {
    if (this.findToken(token.chainId, token.address)) return;
    this.imported = [...this.imported, { ...token, tags: [...new Set([...(token.tags ?? []), 'imported'])] }];
    storage.set(IMPORTED_KEY, this.imported);
    this.emit();
  }

  removeImportedToken(chainId: number, address: string): void {
    this.imported = this.imported.filter((t) => !(t.chainId === chainId && t.address === address));
    storage.set(IMPORTED_KEY, this.imported);
    this.emit();
  }

  // ─── Internals ──────────────────────────────────────────────────────────────

  private urls(): string[] {
    const u = this.config.assetListUrl;
    return u ? (Array.isArray(u) ? u : [u]) : DEFAULT_ASSET_LIST_URLS;
  }

  private ingest(list: SwapList) {
    this.list = list;
    this.chainMap = new Map(list.chains.map((c) => [c.chainId, c]));
    this.byKey.clear();
    this.byChain.clear();
    for (const t of list.tokens) {
      const evm = this.chainMap.get(t.chainId)?.type !== 'svm';
      this.byKey.set(tokenKey(t.chainId, t.address, evm), t);
      const arr = this.byChain.get(t.chainId) ?? [];
      arr.push(t);
      this.byChain.set(t.chainId, arr);
    }
    // Drop imports that have since been added to the hosted list
    this.imported = this.imported.filter((t) => !this.byKey.has(tokenKey(t.chainId, t.address, this.chainMap.get(t.chainId)?.type !== 'svm')));
    this.emit();
  }

  private emit() { for (const fn of this.listeners) fn(); }
}
