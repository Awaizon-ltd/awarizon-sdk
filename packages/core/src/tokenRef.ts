import { parseUnits, type Address } from 'viem';
import type { TokenRegistry, ResolvedTokenInfo } from './tokenRegistry';
import { chainToRegistryName } from './tokenRegistry';
import type { TransactionResult, EventUnsubscribe } from './types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type { ResolvedTokenInfo as TokenInfo };

/**
 * Context injected by the SDK when creating a TokenRef.
 * TokenRef is deliberately unaware of ABIs, viem internals, or ERC-20 specifics —
 * all of that is encapsulated here so the SDK can swap implementations freely.
 * @internal
 */
export interface TokenRefContext {
  /** Read an ERC-20 view function — ABI provided by the SDK */
  tokenRead:     <T>(address: Address, method: string, args?: unknown[]) => Promise<T>;
  /** Execute an ERC-20 state-mutating function — ABI provided by the SDK */
  tokenWrite:    (address: Address, method: string, args: unknown[], value?: bigint) => Promise<TransactionResult>;
  /** Fetch on-chain token metadata for address-based tokens not in the registry */
  tokenMetadata: (address: Address) => Promise<{ decimals: number; symbol: string; name: string }>;
  /** Subscribe to Transfer or Approval events on an ERC-20 contract */
  watchToken:    (address: Address, event: 'Transfer' | 'Approval', cb: (log: unknown) => void) => Promise<EventUnsubscribe>;
  /** Resolve the active registry (lazy-loaded on first call) */
  registry:      () => Promise<TokenRegistry>;
  /** Active chain ID from the SDK config */
  activeChainId: () => number;
  /** Connected wallet address, or null if no wallet is attached */
  walletAddress: () => Address | null;
}

// ─── Error ────────────────────────────────────────────────────────────────────

export class TokenNotInRegistryError extends Error {
  readonly code = 'TOKEN_NOT_IN_REGISTRY';
  constructor(token: string, chain: string) {
    super(
      `[awarizon/web3] Token "${token}" not found in registry for chain "${chain}".\n` +
      `Options:\n` +
      `  1. Register a custom entry: awarizon.registerToken("${token}", { symbol, chains: { "${chain}": { address: "0x...", decimals: 18 } } })\n` +
      `  2. Pass the address directly:  awarizon.token("0xYourTokenAddress")\n` +
      `  3. Rebuild the registry: cd token-registry && node build-merge.js`,
    );
    this.name = 'TokenNotInRegistryError';
  }
}

// ─── TokenRef ─────────────────────────────────────────────────────────────────

/**
 * Fluent ERC-20 / BEP-20 token handle resolved from the Awarizon registry.
 *
 * ERC-20 and BEP-20 share the same contract interface — the ABI, decimal
 * scaling, and address lookup are all handled internally. Developers pass
 * human-readable amounts and token symbols; the SDK handles the rest.
 *
 * @example
 * // Send 100 USDC on Base — address, ABI, and decimals handled automatically
 * await awarizon.token("usdc").on("base").send(to, 100)
 *
 * // BEP-20 on BSC works identically — same interface, different chain
 * await awarizon.token("usdt").on("bsc").send(to, 50)
 *
 * // Read balance on the active chain (defaults to connected wallet)
 * const bal = await awarizon.token("usdc").balance()
 *
 * // Approve unlimited spending
 * await awarizon.token("usdc").approve(spenderAddr, "max")
 *
 * // By address (enriched from registry when possible, on-chain fallback)
 * const info = await awarizon.token("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48").info()
 *
 * // Custom / dev token not in the built-in registry
 * awarizon.registerToken("mytoken", {
 *   symbol: "MTK", name: "My Token",
 *   chains: { base: { address: "0x...", decimals: 18 } },
 * })
 * await awarizon.token("mytoken").send(to, 50)
 */
export class TokenRef {
  constructor(
    private readonly _ctx: TokenRefContext,
    private readonly _identifier: string,
    private readonly _chainHint: string | undefined = undefined,
  ) {}

  // ── Chain selector ─────────────────────────────────────────────────────────

  /**
   * Target a specific chain. Returns a new TokenRef — TokenRef is immutable.
   * @example awarizon.token("usdc").on("base").send(to, 100)
   */
  on(chain: string): TokenRef {
    return new TokenRef(this._ctx, this._identifier, chain.toLowerCase());
  }

  // ── Internal resolution ────────────────────────────────────────────────────

  private get _registryChain(): string {
    return this._chainHint ?? chainToRegistryName(this._ctx.activeChainId());
  }

  private async _resolve(): Promise<ResolvedTokenInfo> {
    const id        = this._identifier;
    const chainName = this._registryChain;
    const registry  = await this._ctx.registry();

    // Address-first: try registry enrichment, then on-chain fallback
    if (/^0x[0-9a-fA-F]{40}$/i.test(id)) {
      const fromRegistry = registry.resolveByAddress(chainName, id);
      if (fromRegistry) return fromRegistry;

      const addr = id.toLowerCase() as Address;
      const { decimals, symbol, name } = await this._ctx.tokenMetadata(addr);
      return { address: addr, decimals, symbol, name, logoURI: '', chain: chainName };
    }

    // Symbol / id path
    const entry = registry.resolve(id, chainName);
    if (entry) return entry;

    throw new TokenNotInRegistryError(id, chainName);
  }

  private _normalizeAmount(amount: bigint | number | string, decimals: number): bigint {
    if (typeof amount === 'bigint') return amount;
    return parseUnits(String(amount), decimals);
  }

  // ── Reads ──────────────────────────────────────────────────────────────────

  /** Full token metadata: address, decimals, symbol, name, logoURI, chain */
  async info(): Promise<ResolvedTokenInfo> {
    return this._resolve();
  }

  /**
   * ERC-20 balanceOf. Defaults to the connected wallet if no address is given.
   * @example const bal = await awarizon.token("usdc").on("base").balance()
   */
  async balance(account?: Address): Promise<bigint> {
    const { address } = await this._resolve();
    const target = account ?? this._ctx.walletAddress();
    if (!target) throw new Error('[awarizon/web3] No wallet connected — pass an address to .balance(address)');
    return this._ctx.tokenRead<bigint>(address, 'balanceOf', [target]);
  }

  /**
   * ERC-20 allowance.
   * @example const allowed = await awarizon.token("usdc").allowance(owner, spender)
   */
  async allowance(owner: Address, spender: Address): Promise<bigint> {
    const { address } = await this._resolve();
    return this._ctx.tokenRead<bigint>(address, 'allowance', [owner, spender]);
  }

  /** ERC-20 totalSupply */
  async totalSupply(): Promise<bigint> {
    const { address } = await this._resolve();
    return this._ctx.tokenRead<bigint>(address, 'totalSupply');
  }

  // ── Writes ─────────────────────────────────────────────────────────────────

  /**
   * ERC-20 transfer. Amount is human-readable — scaled by token decimals automatically.
   * @example await awarizon.token("usdc").on("base").send(to, 100)  // sends 100 USDC
   */
  async send(to: Address, amount: bigint | number | string): Promise<TransactionResult> {
    const { address, decimals } = await this._resolve();
    return this._ctx.tokenWrite(address, 'transfer', [to, this._normalizeAmount(amount, decimals)]);
  }

  /**
   * ERC-20 approve. Amount is human-readable, or pass `"max"` for unlimited.
   * @example await awarizon.token("usdc").approve(spender, "max")
   */
  async approve(spender: Address, amount: bigint | number | string | 'max'): Promise<TransactionResult> {
    const { address, decimals } = await this._resolve();
    const raw = amount === 'max'
      ? BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff')
      : this._normalizeAmount(amount, decimals);
    return this._ctx.tokenWrite(address, 'approve', [spender, raw]);
  }

  /**
   * ERC-20 transferFrom. Requires prior `approve()` from `from`.
   * @example await awarizon.token("usdc").transferFrom(from, to, 100)
   */
  async transferFrom(from: Address, to: Address, amount: bigint | number | string): Promise<TransactionResult> {
    const { address, decimals } = await this._resolve();
    return this._ctx.tokenWrite(address, 'transferFrom', [from, to, this._normalizeAmount(amount, decimals)]);
  }

  // ── Events ─────────────────────────────────────────────────────────────────

  /**
   * Subscribe to Transfer or Approval events. Returns an unsubscribe function.
   * @example const unsub = await awarizon.token("usdc").watch("Transfer", log => console.log(log))
   */
  async watch(event: 'Transfer' | 'Approval', callback: (log: unknown) => void): Promise<EventUnsubscribe> {
    const { address } = await this._resolve();
    return this._ctx.watchToken(address, event, callback);
  }
}
