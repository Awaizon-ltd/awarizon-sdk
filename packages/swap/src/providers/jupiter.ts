import { JUPITER_BASE_URL, JUPITER_LITE_BASE_URL, QUOTE_TTL_MS } from '../constants';
import { NoRouteError } from '../errors';
import type { SwapClientConfig } from '../types';
import { fetchJson } from '../utils';
import { newQuoteId, type SwapProviderAdapter } from './types';

function jupiterBase(config: SwapClientConfig) {
  return config.jupiter?.baseUrl ?? (config.jupiter?.apiKey ? JUPITER_BASE_URL : JUPITER_LITE_BASE_URL);
}

function jupiterHeaders(config: SwapClientConfig, json = false): Record<string, string> {
  const h: Record<string, string> = {};
  if (config.jupiter?.apiKey) h['x-api-key'] = config.jupiter.apiKey;
  if (json) h['content-type'] = 'application/json';
  return h;
}

/** Jupiter Swap API v1 — same-chain Solana swaps. SOL is auto-wrapped/unwrapped. */
export const jupiterProvider: SwapProviderAdapter = {
  id: 'jupiter',

  supports(req, { fromChain, toChain, fromAddress, toAddress }) {
    return (
      fromChain.chainId === toChain.chainId &&
      fromChain.type === 'svm' &&
      !!fromChain.providers.jupiter &&
      fromAddress === toAddress
    );
  },

  async getQuote(req, ctx) {
    const { config, fromChain, fromToken, toToken } = ctx;
    const params = new URLSearchParams({
      inputMint: fromToken.address,
      outputMint: toToken.address,
      amount: req.amount,
      slippageBps: String(ctx.slippageBps),
      restrictIntermediateTokens: 'true',
    });
    if (config.fee?.bps && config.fee.solanaFeeAccount) params.set('platformFeeBps', String(config.fee.bps));

    const r = await fetchJson<any>('jupiter', `${jupiterBase(config)}/quote?${params}`, {
      headers: jupiterHeaders(config), signal: req.signal, fetchImpl: ctx.fetchImpl,
    });
    if (!r.outAmount) throw new NoRouteError('Jupiter: no route found');

    const labels = new Map<string, number>();
    for (const leg of r.routePlan ?? []) {
      const label = leg.swapInfo?.label ?? 'Unknown';
      labels.set(label, (labels.get(label) ?? 0) + Number(leg.percent ?? 0));
    }

    return {
      id: newQuoteId('jupiter'),
      provider: 'jupiter',
      request: req,
      fromToken,
      toToken,
      fromAmount: String(r.inAmount),
      toAmount: String(r.outAmount),
      toAmountMin: String(r.otherAmountThreshold ?? r.outAmount),
      priceImpactPct: r.priceImpactPct != null ? Number(r.priceImpactPct) * 100 : undefined,
      estimatedDurationSec: 1,
      fees: r.platformFee?.amount
        ? [{ name: 'Platform fee', amount: String(r.platformFee.amount), token: { symbol: toToken.symbol, decimals: toToken.decimals, address: toToken.address }, included: true }]
        : [],
      steps: [...labels].map(([tool, percent]) => ({ type: 'swap' as const, tool, fromChainId: fromChain.chainId, toChainId: fromChain.chainId, percent })),
      crossChain: false,
      // The swap transaction is built for a specific wallet at execute time
      execution: { kind: 'svm' },
      indicative: !ctx.hasSender,
      expiresAt: Date.now() + QUOTE_TTL_MS,
      raw: r,
    };
  },

  async buildExecution(quote, ctx) {
    const { config } = ctx;
    // Quotes go stale fast on Solana — refresh before building the transaction
    const fresh = Date.now() < quote.expiresAt - 10_000 ? quote : await this.getQuote(quote.request, ctx);
    const body: Record<string, unknown> = {
      quoteResponse: fresh.raw,
      userPublicKey: ctx.fromAddress,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'high' } },
    };
    if (config.fee?.bps && config.fee.solanaFeeAccount) body.feeAccount = config.fee.solanaFeeAccount;

    const r = await fetchJson<any>('jupiter', `${jupiterBase(config)}/swap`, {
      method: 'POST', headers: jupiterHeaders(config, true), body: JSON.stringify(body), fetchImpl: ctx.fetchImpl,
    });
    if (!r.swapTransaction) throw new NoRouteError('Jupiter: failed to build swap transaction');
    return { quote: fresh, execution: { kind: 'svm', serializedTx: r.swapTransaction } };
  },
};
