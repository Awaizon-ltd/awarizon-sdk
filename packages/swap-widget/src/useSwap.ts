import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  toBaseUnits, toSwapError, UserRejectedError,
  type ExecutionResult, type ExecutionUpdate, type Quote, type QuotesResult, type Signers, type SwapClient, type Token,
} from '@awarizon/swap';

export interface UseSwapOptions {
  client: SwapClient;
  signers: Signers;
  /** Addresses of connected wallets (used for firm quotes, balances and recipients). */
  evmAddress?: string;
  solanaAddress?: string;
  defaultFromChainId?: number;
  defaultToChainId?: number;
  /** Address or symbol. */
  defaultFromToken?: string;
  defaultToToken?: string;
  defaultSlippageBps?: number;
  onSwapComplete?: (result: ExecutionResult, quote: Quote) => void;
  onError?: (error: Error) => void;
}

const QUOTE_DEBOUNCE_MS = 450;
const QUOTE_REFRESH_MS = 20_000;

/** Headless swap state machine — the widget is a thin view over this hook. */
export function useSwap(opts: UseSwapOptions) {
  const { client } = opts;
  const assets = client.assets;

  // Re-render whenever the hosted list loads/refreshes or the user imports a token
  const listVersion = useSyncExternalStore(
    (cb) => assets.subscribe(cb),
    () => `${assets.version}:${assets.loaded}`,
    () => 'ssr',
  );
  const [listError, setListError] = useState<Error | null>(null);
  useEffect(() => { assets.load().catch(setListError); }, [assets]);

  const chains = useMemo(() => assets.chains(), [listVersion]);

  const [fromChainId, setFromChainId] = useState(opts.defaultFromChainId ?? 8453);
  const [toChainId, setToChainId] = useState(opts.defaultToChainId ?? opts.defaultFromChainId ?? 8453);
  const [fromToken, setFromToken] = useState<Token | null>(null);
  const [toToken, setToToken] = useState<Token | null>(null);
  const [amount, setAmount] = useState('');
  const [slippageBps, setSlippageBps] = useState(opts.defaultSlippageBps ?? client.config.defaultSlippageBps ?? 50);

  // Apply defaults once the list is available
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !assets.loaded) return;
    seeded.current = true;
    const pick = async (chainId: number, ref: string | undefined, fallbackNative: boolean) => {
      if (ref) return client.resolveToken(chainId, ref).catch(() => null);
      return fallbackNative ? assets.nativeToken(chainId) ?? null : null;
    };
    void pick(fromChainId, opts.defaultFromToken, true).then(setFromToken);
    void pick(toChainId, opts.defaultToToken ?? (fromChainId === toChainId ? 'USDC' : undefined), false).then(setToToken);
  }, [listVersion]);

  const fromChain = assets.getChain(fromChainId);
  const toChain = assets.getChain(toChainId);
  const addressFor = (type?: string) => (type === 'svm' ? opts.solanaAddress : type === 'evm' ? opts.evmAddress : undefined);
  const fromAddress = addressFor(fromChain?.type);
  const toAddress = addressFor(toChain?.type);

  const amountBase = fromToken ? toBaseUnits(amount, fromToken.decimals) : '0';

  // ─── Quoting ────────────────────────────────────────────────────────────────
  const [quotes, setQuotes] = useState<QuotesResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<Error | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [executing, setExecuting] = useState(false);
  const lastTick = useRef(0);

  useEffect(() => {
    setQuotes(null); setQuoteError(null); setSelectedId(null);
    if (!fromToken || !toToken || amountBase === '0' || executing) { setQuoting(false); return; }
    if (fromToken.chainId === toToken.chainId && fromToken.address === toToken.address) return;

    const ctrl = new AbortController();
    // Timer/manual refreshes fire immediately; input changes are debounced
    const immediate = refreshTick !== lastTick.current;
    lastTick.current = refreshTick;
    setQuoting(true);
    const t = setTimeout(() => {
      client.getQuotes({
        fromChainId, toChainId,
        fromToken: fromToken.address, toToken: toToken.address,
        amount: amountBase, fromAddress,
        // Only pass a recipient when we actually know it
        toAddress: fromChain?.type !== toChain?.type ? toAddress : undefined,
        slippageBps, signal: ctrl.signal,
      })
        .then((r) => { if (!ctrl.signal.aborted) { setQuotes(r); if (!r.best) setQuoteError(new Error(r.errors[0]?.error.message ?? 'No route found')); } })
        .catch((e) => { if (!ctrl.signal.aborted) setQuoteError(e); })
        .finally(() => { if (!ctrl.signal.aborted) setQuoting(false); });
    }, immediate ? 0 : QUOTE_DEBOUNCE_MS);
    return () => { ctrl.abort(); clearTimeout(t); };
  }, [fromChainId, toChainId, fromToken?.address, toToken?.address, amountBase, fromAddress, toAddress, slippageBps, refreshTick]);

  // Keep quotes fresh while the user is looking at them
  useEffect(() => {
    if (!quotes?.best || executing) return;
    const t = setTimeout(() => setRefreshTick((n) => n + 1), QUOTE_REFRESH_MS);
    return () => clearTimeout(t);
  }, [quotes, executing]);

  const quote = quotes?.quotes.find((q) => q.id === selectedId) ?? quotes?.best ?? null;

  // ─── Execution ──────────────────────────────────────────────────────────────
  const [status, setStatus] = useState<ExecutionUpdate | null>(null);
  const [balanceNonce, setBalanceNonce] = useState(0);

  const execute = useCallback(async (): Promise<ExecutionResult | undefined> => {
    if (!quote) return undefined;
    setExecuting(true);
    setStatus({ stage: 'preparing', message: 'Preparing transaction…' });
    try {
      const result = await client.execute(quote, opts.signers, { onUpdate: setStatus });
      opts.onSwapComplete?.(result, quote);
      setAmount('');
      return result;
    } catch (err) {
      const e = toSwapError(err);
      // A rejection isn't an error worth shouting about — just reset
      if (e instanceof UserRejectedError) setStatus(null);
      else { setStatus({ stage: 'failed', message: e.message }); opts.onError?.(e); }
      return undefined;
    } finally {
      setExecuting(false);
      setBalanceNonce((n) => n + 1);
    }
  }, [quote, client, opts.signers, opts.onSwapComplete, opts.onError]);

  // ─── Actions ────────────────────────────────────────────────────────────────
  const selectFromChain = (id: number) => {
    if (id === fromChainId) return;
    setFromChainId(id);
    setFromToken(assets.nativeToken(id) ?? null);
  };
  const selectToChain = (id: number) => {
    if (id === toChainId) return;
    setToChainId(id);
    setToToken(null);
  };
  const flip = () => {
    setFromChainId(toChainId); setToChainId(fromChainId);
    setFromToken(toToken); setToToken(fromToken);
    setAmount('');
  };

  return {
    assets, chains, listError, listLoaded: assets.loaded,
    fromChain, toChain, fromChainId, toChainId, fromToken, toToken,
    fromAddress, toAddress,
    amount, amountBase, slippageBps,
    quotes, quote, quoting, quoteError,
    status, executing, balanceNonce,
    setAmount, setSlippageBps, setFromToken, setToToken,
    selectFromChain, selectToChain, flip,
    selectQuote: setSelectedId,
    refreshQuote: () => setRefreshTick((n) => n + 1),
    clearStatus: () => setStatus(null),
    execute,
  };
}

export type UseSwapReturn = ReturnType<typeof useSwap>;
