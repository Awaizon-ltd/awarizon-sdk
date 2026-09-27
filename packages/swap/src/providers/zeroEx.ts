import { EVM_NATIVE, QUOTE_TTL_MS, ZEROX_BASE_URL } from '../constants';
import { NoRouteError } from '../errors';
import type { FeeCost, Quote, QuoteRequest } from '../types';
import { fetchJson, isValueNative } from '../utils';
import { newQuoteId, type QuoteContext, type SwapProviderAdapter } from './types';

/**
 * 0x Swap API v2 (AllowanceHolder flow) — same-chain EVM swaps.
 * Uses `/price` for previews (no sender) and `/quote` for firm, signable quotes.
 */
export const zeroExProvider: SwapProviderAdapter = {
  id: 'zeroEx',

  supports(req, { fromChain, toChain, fromAddress, toAddress }) {
    return (
      fromChain.chainId === toChain.chainId &&
      fromChain.type === 'evm' &&
      !!fromChain.providers.zeroEx &&
      // 0x always delivers to the taker
      fromAddress.toLowerCase() === toAddress.toLowerCase()
    );
  },

  async getQuote(req, ctx) {
    return fetchZeroEx(req, ctx, ctx.hasSender ? 'quote' : 'price');
  },

  async buildExecution(quote, ctx) {
    const firm = await fetchZeroEx(quote.request, ctx, 'quote');
    return { quote: firm, execution: firm.execution };
  },
};

async function fetchZeroEx(req: QuoteRequest, ctx: QuoteContext, endpoint: 'price' | 'quote'): Promise<Quote> {
  const { config, fromChain, fromToken, toToken } = ctx;
  const chainId = fromChain.providers.zeroEx?.chainId ?? fromChain.chainId;
  const sellToken = isValueNative(fromToken, fromChain) ? EVM_NATIVE : fromToken.address;
  const buyToken = isValueNative(toToken, fromChain) ? EVM_NATIVE : toToken.address;

  const params = new URLSearchParams({
    chainId: String(chainId),
    sellToken,
    buyToken,
    sellAmount: req.amount,
    taker: ctx.fromAddress,
    slippageBps: String(ctx.slippageBps),
  });
  if (config.fee?.bps && config.fee.evmRecipient) {
    params.set('swapFeeRecipient', config.fee.evmRecipient);
    params.set('swapFeeBps', String(config.fee.bps));
    params.set('swapFeeToken', buyToken);
  }

  const headers: Record<string, string> = { '0x-version': 'v2' };
  if (config.zeroEx?.apiKey) headers['0x-api-key'] = config.zeroEx.apiKey;

  const base = config.zeroEx?.baseUrl ?? ZEROX_BASE_URL;
  const r = await fetchJson<any>('zeroEx', `${base}/swap/allowance-holder/${endpoint}?${params}`, {
    headers, signal: req.signal, fetchImpl: ctx.fetchImpl,
  });

  if (r.liquidityAvailable === false || !r.buyAmount) throw new NoRouteError('0x: no liquidity for this pair');

  const fees: FeeCost[] = [];
  if (r.totalNetworkFee) {
    fees.push({
      name: 'Network fee',
      amount: String(r.totalNetworkFee),
      token: { symbol: fromChain.nativeCurrency.symbol, decimals: fromChain.nativeCurrency.decimals, address: EVM_NATIVE },
      included: false,
    });
  }
  if (r.fees?.integratorFee) fees.push({ name: 'Integrator fee', amount: r.fees.integratorFee.amount, token: { symbol: toToken.symbol, decimals: toToken.decimals, address: toToken.address }, included: true });
  if (r.fees?.zeroExFee) fees.push({ name: '0x fee', amount: r.fees.zeroExFee.amount, token: { symbol: toToken.symbol, decimals: toToken.decimals, address: toToken.address }, included: true });

  // Collapse fills into one step per liquidity source
  const sources = new Map<string, number>();
  for (const f of r.route?.fills ?? []) sources.set(f.source, (sources.get(f.source) ?? 0) + Number(f.proportionBps ?? 0) / 100);

  const tx = r.transaction;
  const needsApproval = !isValueNative(fromToken, fromChain);
  return {
    id: newQuoteId('zeroEx'),
    provider: 'zeroEx',
    request: req,
    fromToken,
    toToken,
    fromAmount: String(r.sellAmount ?? req.amount),
    toAmount: String(r.buyAmount),
    toAmountMin: String(r.minBuyAmount ?? r.buyAmount),
    fees,
    steps: [...sources].map(([tool, percent]) => ({ type: 'swap' as const, tool, fromChainId: fromChain.chainId, toChainId: fromChain.chainId, percent })),
    crossChain: false,
    execution: {
      kind: 'evm',
      chainId: fromChain.chainId,
      tx: tx ? { to: tx.to, data: tx.data, value: String(tx.value ?? '0'), gas: tx.gas ? String(tx.gas) : undefined } : undefined,
      approvalAddress: needsApproval ? (r.issues?.allowance?.spender ?? tx?.to ?? r.allowanceTarget) : undefined,
    },
    indicative: endpoint === 'price',
    expiresAt: Date.now() + QUOTE_TTL_MS,
    raw: r,
  };
}
