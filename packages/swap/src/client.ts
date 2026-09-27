import { AssetList } from './assetList';
import { DEFAULT_SLIPPAGE_BPS, PREVIEW_EVM_ADDRESS, PREVIEW_SVM_ADDRESS } from './constants';
import { NoRouteError, SwapError } from './errors';
import { executeQuote, type ExecuteOptions } from './execute';
import { jupiterProvider } from './providers/jupiter';
import { lifiProvider } from './providers/lifi';
import type { QuoteContext, SwapProviderAdapter } from './providers/types';
import { zeroExProvider } from './providers/zeroEx';
import type { ChainInfo, ChainType, ExecutionResult, ProviderId, Quote, QuoteRequest, QuotesResult, Signers, SwapClientConfig, Token } from './types';
import { isValidAddress } from './utils';

const placeholder = (type: ChainType) => (type === 'evm' ? PREVIEW_EVM_ADDRESS : PREVIEW_SVM_ADDRESS);

/**
 * Multichain + cross-chain swap client.
 *
 * ```ts
 * const swap = new SwapClient({ zeroEx: { baseUrl: "/api/swap/0x" }, integrator: "awarizon" })
 * const { best } = await swap.getQuotes({ fromChainId: 8453, toChainId: 501000101, fromToken: "USDC", toToken: "SOL", amount: "25000000" })
 * await swap.execute(best!, { evm: evmSignerFromEip1193(window.ethereum), solana: window.solana })
 * ```
 */
export class SwapClient {
  readonly assets: AssetList;
  private readonly providers: Record<ProviderId, SwapProviderAdapter> = {
    zeroEx: zeroExProvider,
    jupiter: jupiterProvider,
    lifi: lifiProvider,
  };

  constructor(readonly config: SwapClientConfig = {}) {
    this.assets = new AssetList(config);
  }

  /** Accepts an address or a symbol present in the asset list. */
  async resolveToken(chainId: number, addressOrSymbol: string): Promise<Token> {
    await this.assets.load();
    const chain = this.assets.requireChain(chainId);
    if (isValidAddress(addressOrSymbol, chain.type)) return this.assets.resolveToken(chainId, addressOrSymbol);
    const t = this.assets.findBySymbol(chainId, addressOrSymbol);
    if (!t) throw new SwapError(`Unknown token "${addressOrSymbol}" on ${chain.name}`, 'TOKEN_NOT_FOUND');
    return t;
  }

  /** Query every capable provider in parallel; quotes are sorted best-first by output amount. */
  async getQuotes(req: QuoteRequest): Promise<QuotesResult> {
    if (BigInt(req.amount || '0') <= 0n) throw new SwapError('Amount must be greater than zero', 'INVALID_AMOUNT');
    await this.assets.load();
    const fromChain = this.assets.requireChain(req.fromChainId);
    const toChain = this.assets.requireChain(req.toChainId);
    const [fromToken, toToken] = await Promise.all([
      this.resolveToken(req.fromChainId, req.fromToken),
      this.resolveToken(req.toChainId, req.toToken),
    ]);
    const normalised: QuoteRequest = { ...req, fromToken: fromToken.address, toToken: toToken.address };

    const ctx = this.context(normalised, fromChain, toChain, fromToken, toToken);
    const candidates = this.candidates(normalised, ctx);
    if (!candidates.length) throw new NoRouteError(`No provider supports ${fromChain.name} → ${toChain.name}`);

    const settled = await Promise.allSettled(candidates.map((p) => p.getQuote(normalised, ctx)));
    const quotes: Quote[] = [];
    const errors: QuotesResult['errors'] = [];
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled') quotes.push(r.value);
      else errors.push({ provider: candidates[i].id, error: r.reason as Error });
    });
    quotes.sort((a, b) => (BigInt(b.toAmount) > BigInt(a.toAmount) ? 1 : BigInt(b.toAmount) < BigInt(a.toAmount) ? -1 : 0));
    return { best: quotes[0] ?? null, quotes, errors };
  }

  /** Best quote or throws `NoRouteError` with the providers' reasons. */
  async getQuote(req: QuoteRequest): Promise<Quote> {
    const { best, errors } = await this.getQuotes(req);
    if (!best) throw new NoRouteError(errors.map((e) => e.error.message).join('; ') || undefined);
    return best;
  }

  /** Approve (if needed), sign, submit and — for cross-chain routes — track the bridge to completion. */
  async execute(quote: Quote, signers: Signers, opts?: ExecuteOptions): Promise<ExecutionResult> {
    const fromChain = this.assets.requireChain(quote.request.fromChainId);
    const toChain = this.assets.requireChain(quote.request.toChainId);
    return executeQuote(quote, signers, {
      config: this.config,
      provider: this.providers[quote.provider],
      fromChain,
      toChain,
      fetchImpl: this.fetchImpl,
      buildContext: (fromAddress, toAddress) =>
        ({ ...this.context({ ...quote.request, fromAddress, toAddress }, fromChain, toChain, quote.fromToken, quote.toToken), hasSender: true }),
    }, opts);
  }

  // ─── internals ──────────────────────────────────────────────────────────────

  private get fetchImpl(): typeof fetch {
    return this.config.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  }

  private context(req: QuoteRequest, fromChain: ChainInfo, toChain: ChainInfo, fromToken: Token, toToken: Token): QuoteContext {
    const fromAddress = req.fromAddress ?? placeholder(fromChain.type);
    const toAddress = req.toAddress
      ?? (fromChain.type === toChain.type ? fromAddress : placeholder(toChain.type));
    return {
      config: this.config,
      fromChain, toChain, fromToken, toToken,
      fromAddress, toAddress,
      hasSender: !!req.fromAddress,
      slippageBps: req.slippageBps ?? this.config.defaultSlippageBps ?? DEFAULT_SLIPPAGE_BPS,
      fetchImpl: this.fetchImpl,
    };
  }

  private candidates(req: QuoteRequest, ctx: QuoteContext): SwapProviderAdapter[] {
    const allowed = req.providers ?? (Object.keys(this.providers) as ProviderId[]);
    return allowed
      .map((id) => this.providers[id])
      .filter((p) => {
        // 0x rejects keyless requests — skip it unless a key or proxy is configured
        if (p.id === 'zeroEx' && !this.config.zeroEx?.apiKey && !this.config.zeroEx?.baseUrl) return false;
        return p.supports(req, ctx);
      });
  }
}
