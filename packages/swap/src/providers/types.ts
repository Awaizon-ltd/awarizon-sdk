import type { ChainInfo, ProviderId, Quote, QuoteExecution, QuoteRequest, SwapClientConfig, Token } from '../types';

export interface QuoteContext {
  config: SwapClientConfig;
  fromChain: ChainInfo;
  toChain: ChainInfo;
  fromToken: Token;
  toToken: Token;
  /** Sender to quote with — real address if known, else a placeholder. */
  fromAddress: string;
  toAddress: string;
  /** False when fromAddress is a placeholder (quote is indicative only). */
  hasSender: boolean;
  slippageBps: number;
  fetchImpl: typeof fetch;
}

export interface SwapProviderAdapter {
  id: ProviderId;
  /** Whether this provider can route the request at all. */
  supports(req: QuoteRequest, ctx: Pick<QuoteContext, 'fromChain' | 'toChain' | 'fromAddress' | 'toAddress'>): boolean;
  getQuote(req: QuoteRequest, ctx: QuoteContext): Promise<Quote>;
  /**
   * Produce the signable payload for a quote with the real sender. Providers
   * that return transactions with the quote can simply re-quote.
   */
  buildExecution(quote: Quote, ctx: QuoteContext): Promise<{ quote: Quote; execution: QuoteExecution }>;
}

export function newQuoteId(provider: ProviderId): string {
  return `${provider}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
