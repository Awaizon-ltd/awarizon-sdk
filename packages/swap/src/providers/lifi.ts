import { LIFI_BASE_URL, LIFI_NATIVE_SOL, QUOTE_TTL_MS, WSOL_MINT } from '../constants';
import { NoRouteError } from '../errors';
import type { ChainInfo, FeeCost, Quote, QuoteRequest, RouteStep, SwapClientConfig, Token } from '../types';
import { fetchJson } from '../utils';
import { newQuoteId, type QuoteContext, type SwapProviderAdapter } from './types';

export const lifiChainId = (chain: ChainInfo) => chain.providers.lifi?.chainId ?? chain.chainId;

function lifiToken(token: Token, chain: ChainInfo): string {
  // The asset list represents SOL as the wSOL mint; users hold native SOL, which LI.FI addresses separately.
  if (chain.type === 'svm' && token.address === WSOL_MINT) return LIFI_NATIVE_SOL;
  return token.address;
}

export function lifiHeaders(config: SwapClientConfig): Record<string, string> {
  return config.lifi?.apiKey ? { 'x-lifi-api-key': config.lifi.apiKey } : {};
}

/** LI.FI — cross-chain bridging + swapping across EVM and Solana, and a second opinion for same-chain swaps. */
export const lifiProvider: SwapProviderAdapter = {
  id: 'lifi',

  supports(_req, { fromChain, toChain }) {
    return !!fromChain.providers.lifi && !!toChain.providers.lifi;
  },

  getQuote(req, ctx) {
    return fetchLifi(req, ctx);
  },

  async buildExecution(quote, ctx) {
    // LI.FI quotes already carry the transaction; re-quote only when it was a preview or is stale
    const q = !quote.indicative && Date.now() < quote.expiresAt - 5_000 ? quote : await fetchLifi(quote.request, ctx);
    return { quote: q, execution: q.execution };
  },
};

async function fetchLifi(req: QuoteRequest, ctx: QuoteContext): Promise<Quote> {
  const { config, fromChain, toChain, fromToken, toToken } = ctx;
  const params = new URLSearchParams({
    fromChain: String(lifiChainId(fromChain)),
    toChain: String(lifiChainId(toChain)),
    fromToken: lifiToken(fromToken, fromChain),
    toToken: lifiToken(toToken, toChain),
    fromAmount: req.amount,
    fromAddress: ctx.fromAddress,
    toAddress: ctx.toAddress,
    slippage: String(ctx.slippageBps / 10_000),
    order: 'CHEAPEST',
  });
  if (config.integrator) params.set('integrator', config.integrator);
  if (config.integrator && config.fee?.bps) params.set('fee', String(config.fee.bps / 10_000));

  const r = await fetchJson<any>('lifi', `${config.lifi?.baseUrl ?? LIFI_BASE_URL}/quote?${params}`, {
    headers: lifiHeaders(config), signal: req.signal, fetchImpl: ctx.fetchImpl,
  });
  if (!r.estimate?.toAmount) throw new NoRouteError('LI.FI: no route found');

  const e = r.estimate;
  const fees: FeeCost[] = (e.feeCosts ?? []).map((f: any) => ({
    name: f.name, amount: String(f.amount), amountUSD: f.amountUSD ? Number(f.amountUSD) : undefined, included: f.included,
    token: f.token ? { symbol: f.token.symbol, decimals: f.token.decimals, address: f.token.address } : undefined,
  }));
  for (const g of e.gasCosts ?? []) {
    fees.push({
      name: 'Network fee', amount: String(g.amount), amountUSD: g.amountUSD ? Number(g.amountUSD) : undefined, included: false,
      token: g.token ? { symbol: g.token.symbol, decimals: g.token.decimals, address: g.token.address } : undefined,
    });
  }

  const byLifiId = new Map<string, number>([[String(lifiChainId(fromChain)), fromChain.chainId], [String(lifiChainId(toChain)), toChain.chainId]]);
  const steps: RouteStep[] = (r.includedSteps ?? [r]).map((s: any) => ({
    type: s.type === 'cross' ? 'bridge' : s.type === 'swap' ? 'swap' : s.type === 'protocol' ? 'fee' : 'other',
    tool: s.toolDetails?.name ?? s.tool,
    toolLogoURI: s.toolDetails?.logoURI,
    fromChainId: byLifiId.get(String(s.action?.fromChainId)) ?? fromChain.chainId,
    toChainId: byLifiId.get(String(s.action?.toChainId)) ?? toChain.chainId,
  }));

  const txr = r.transactionRequest;
  const gasCostUSD = (e.gasCosts ?? []).reduce((n: number, g: any) => n + Number(g.amountUSD ?? 0), 0);

  return {
    id: newQuoteId('lifi'),
    provider: 'lifi',
    request: req,
    fromToken,
    toToken,
    fromAmount: String(e.fromAmount ?? req.amount),
    toAmount: String(e.toAmount),
    toAmountMin: String(e.toAmountMin ?? e.toAmount),
    estimatedDurationSec: e.executionDuration,
    gasCostUSD: gasCostUSD || undefined,
    fromAmountUSD: e.fromAmountUSD ? Number(e.fromAmountUSD) : undefined,
    toAmountUSD: e.toAmountUSD ? Number(e.toAmountUSD) : undefined,
    fees,
    steps,
    crossChain: fromChain.chainId !== toChain.chainId,
    execution: fromChain.type === 'svm'
      ? { kind: 'svm', serializedTx: txr?.data }
      : {
          kind: 'evm',
          chainId: fromChain.chainId,
          tx: txr ? { to: txr.to, data: txr.data, value: BigInt(txr.value ?? '0').toString(), gas: txr.gasLimit ? BigInt(txr.gasLimit).toString() : undefined } : undefined,
          approvalAddress: e.approvalAddress,
        },
    indicative: !ctx.hasSender,
    expiresAt: Date.now() + QUOTE_TTL_MS,
    raw: r,
  };
}

export interface LifiStatus {
  status: 'NOT_FOUND' | 'INVALID' | 'PENDING' | 'DONE' | 'FAILED';
  substatus?: string;
  substatusMessage?: string;
  receiving?: { txHash?: string; txLink?: string; amount?: string };
}

export async function fetchLifiStatus(
  config: SwapClientConfig,
  params: { txHash: string; fromChain: ChainInfo; toChain: ChainInfo; bridge?: string },
  fetchImpl: typeof fetch,
): Promise<LifiStatus> {
  const q = new URLSearchParams({
    txHash: params.txHash,
    fromChain: String(lifiChainId(params.fromChain)),
    toChain: String(lifiChainId(params.toChain)),
  });
  if (params.bridge) q.set('bridge', params.bridge);
  return fetchJson<LifiStatus>('lifi', `${config.lifi?.baseUrl ?? LIFI_BASE_URL}/status?${q}`, { headers: lifiHeaders(config), fetchImpl });
}
