import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  SwapClient, evmSignerFromEip1193, formatAmount, fromBaseUnits, isNativeToken,
  type ChainInfo, type EvmSigner, type ExecutionResult, type Quote, type Signers, type SolanaSigner, type SwapClientConfig, type Token,
} from '@awarizon/swap';
import { useSwap } from './useSwap';
import { useBalance } from './useBalance';
import { injectStyles } from './styles';
import { Logo } from './components/TokenLogo';
import { TokenSelect } from './components/TokenSelect';
import { Settings } from './components/Settings';
import { QuoteDetails } from './components/QuoteDetails';
import { StatusSheet } from './components/StatusSheet';
import { IconArrowDown, IconChevron, IconRefresh, IconSettings } from './components/icons';

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | object }): Promise<any>;
  on?(event: string, fn: (...a: any[]) => void): void;
  removeListener?(event: string, fn: (...a: any[]) => void): void;
}

export interface SwapWidgetProps {
  /** Share one client across your app, or pass `config` and the widget creates one. */
  client?: SwapClient;
  config?: SwapClientConfig;

  /** Any EIP-1193 provider (window.ethereum, WalletConnect, Privy…). Address is tracked automatically. */
  evmProvider?: Eip1193Provider;
  /** Alternative to `evmProvider` — e.g. `evmSignerFromViem(walletClient)`. Pair with `evmAddress`. */
  evmSigner?: EvmSigner;
  evmAddress?: string;
  /** Solana wallet-adapter wallet, `window.solana`, etc. */
  solanaWallet?: SolanaSigner;
  /** Called when the user needs to connect a wallet of the given type. */
  onConnectWallet?: (type: 'evm' | 'svm') => void;

  defaultFromChainId?: number;
  defaultToChainId?: number;
  /** Address or symbol. */
  defaultFromToken?: string;
  defaultToToken?: string;
  /** Restrict which chains appear (canonical chain ids). */
  chainIds?: number[];

  title?: string;
  theme?: 'light' | 'dark' | 'auto';
  accentColor?: string;
  borderRadius?: number;
  className?: string;
  style?: CSSProperties;

  onSwapComplete?: (result: ExecutionResult, quote: Quote) => void;
  onError?: (error: Error) => void;
}

export function SwapWidget(props: SwapWidgetProps) {
  useEffect(injectStyles, []);

  const client = useMemo(() => props.client ?? new SwapClient(props.config), [props.client]);
  const evmAddress = useEvmAddress(props.evmProvider, props.evmAddress);
  const solanaAddress = pk(props.solanaWallet?.publicKey);

  const signers: Signers = useMemo(() => ({
    evm: props.evmSigner ?? (props.evmProvider ? evmSignerFromEip1193(props.evmProvider, (id) => client.assets.getChain(id)) : undefined),
    solana: props.solanaWallet ?? undefined,
  }), [props.evmSigner, props.evmProvider, props.solanaWallet, client]);

  const s = useSwap({
    client, signers, evmAddress, solanaAddress,
    defaultFromChainId: props.defaultFromChainId, defaultToChainId: props.defaultToChainId,
    defaultFromToken: props.defaultFromToken, defaultToToken: props.defaultToToken,
    onSwapComplete: props.onSwapComplete, onError: props.onError,
  });

  const chains = useMemo(
    () => (props.chainIds ? s.chains.filter((c) => props.chainIds!.includes(c.chainId)) : s.chains),
    [s.chains, props.chainIds?.join(',')],
  );

  const [sheet, setSheet] = useState<null | 'from' | 'to' | 'settings'>(null);
  const rpc = (c?: ChainInfo) => (c ? client.config.rpcUrls?.[c.chainId] : undefined);
  const fromBalance = useBalance(s.fromChain, s.fromToken, s.fromAddress, rpc(s.fromChain), s.balanceNonce);
  const toBalance = useBalance(s.toChain, s.toToken, s.toAddress, rpc(s.toChain), s.balanceNonce);

  const quote = s.quote;
  const insufficient = fromBalance != null && BigInt(s.amountBase) > BigInt(fromBalance);

  const setMax = () => {
    if (!fromBalance || !s.fromToken || !s.fromChain) return;
    let max = BigInt(fromBalance);
    // Leave room for gas when spending the native token
    if (isNativeToken(s.fromToken, s.fromChain)) {
      const reserve = s.fromChain.type === 'svm' ? 10_000_000n : 10n ** BigInt(Math.max(s.fromToken.decimals - 3, 0));
      max = max > reserve ? max - reserve : 0n;
    }
    s.setAmount(fromBaseUnits(max, s.fromToken.decimals));
  };

  // ─── CTA ────────────────────────────────────────────────────────────────────
  const typeLabel = (t?: string) => (t === 'svm' ? 'Solana' : 'EVM');
  let cta: { label: string; onClick?: () => void; variant?: 'muted' | 'danger'; loading?: boolean };
  if (s.listError) cta = { label: 'Could not load tokens', variant: 'danger' };
  else if (!s.listLoaded) cta = { label: 'Loading tokens…', variant: 'muted', loading: true };
  else if (!s.fromToken || !s.toToken) cta = { label: 'Select a token', variant: 'muted' };
  else if (!s.fromAddress) cta = { label: `Connect ${typeLabel(s.fromChain?.type)} wallet`, onClick: props.onConnectWallet && (() => props.onConnectWallet!(s.fromChain!.type)) };
  else if (s.amountBase === '0') cta = { label: 'Enter an amount', variant: 'muted' };
  else if (insufficient) cta = { label: `Insufficient ${s.fromToken.symbol} balance`, variant: 'danger' };
  else if (!s.toAddress) cta = { label: `Connect ${typeLabel(s.toChain?.type)} wallet to receive`, onClick: props.onConnectWallet && (() => props.onConnectWallet!(s.toChain!.type)) };
  else if (s.quoting && !quote) cta = { label: 'Finding best price…', variant: 'muted', loading: true };
  else if (s.quoteError || !quote) cta = { label: s.quoteError ? 'No route available' : 'Enter an amount', variant: s.quoteError ? 'danger' : 'muted' };
  else if ((quote.priceImpactPct ?? 0) > 15) cta = { label: 'Price impact too high', variant: 'danger' };
  else cta = { label: quote.crossChain ? 'Bridge' : 'Swap', onClick: () => void s.execute() };

  const themeVars = {
    ...(props.accentColor ? { '--awz-accent': props.accentColor } : {}),
    ...(props.borderRadius != null ? { '--awz-radius': `${props.borderRadius}px` } : {}),
    ...props.style,
  } as CSSProperties;

  const outAmount = quote ? formatAmount(quote.toAmount, quote.toToken.decimals) : '';

  return (
    <div className={`awz-sw${props.className ? ` ${props.className}` : ''}`} data-theme={props.theme ?? 'auto'} style={themeVars}>
      <div className="awz-sw-head">
        <span className="awz-sw-title">{props.title ?? 'Swap'}</span>
        <span style={{ display: 'flex', gap: 2 }}>
          {quote && (
            <button className="awz-sw-icon-btn" onClick={s.refreshQuote} aria-label="Refresh quote" title="Refresh quote">
              {s.quoting ? <span className="awz-sw-spinner" style={{ width: 14, height: 14 }} /> : <IconRefresh />}
            </button>
          )}
          <button className="awz-sw-icon-btn" onClick={() => setSheet('settings')} aria-label="Settings"><IconSettings /></button>
        </span>
      </div>

      {/* You pay */}
      <div className="awz-sw-panel">
        <div className="awz-sw-panel-top">
          <span>You pay</span>
          <ChainButton chain={s.fromChain} onClick={() => setSheet('from')} />
        </div>
        <div className="awz-sw-panel-row">
          <input
            className="awz-sw-amount"
            inputMode="decimal"
            placeholder="0"
            aria-label="Amount to pay"
            value={s.amount}
            onChange={(e) => {
              const v = e.target.value.replace(/,/g, '.');
              if (/^\d*\.?\d*$/.test(v)) s.setAmount(v);
            }}
          />
          <TokenButton token={s.fromToken} chain={s.fromChain} onClick={() => setSheet('from')} />
        </div>
        <div className="awz-sw-panel-bottom">
          <span>{quote?.fromAmountUSD != null ? `$${quote.fromAmountUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ' '}</span>
          {fromBalance != null && s.fromToken && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              Balance {formatAmount(fromBalance, s.fromToken.decimals)}
              {BigInt(fromBalance) > 0n && <button className="awz-sw-max" onClick={setMax}>Max</button>}
            </span>
          )}
        </div>
      </div>

      <div className="awz-sw-flip-wrap">
        <button className="awz-sw-flip" onClick={s.flip} aria-label="Switch tokens"><IconArrowDown /></button>
      </div>

      {/* You receive */}
      <div className="awz-sw-panel">
        <div className="awz-sw-panel-top">
          <span>You receive</span>
          <ChainButton chain={s.toChain} onClick={() => setSheet('to')} />
        </div>
        <div className="awz-sw-panel-row">
          <input className={`awz-sw-amount${s.quoting ? ' is-loading' : ''}`} readOnly placeholder="0" aria-label="Amount to receive" value={outAmount} tabIndex={-1} />
          <TokenButton token={s.toToken} chain={s.toChain} onClick={() => setSheet('to')} />
        </div>
        <div className="awz-sw-panel-bottom">
          <span>
            {quote?.toAmountUSD != null ? `$${quote.toAmountUSD.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ' '}
          </span>
          {toBalance != null && s.toToken && <span>Balance {formatAmount(toBalance, s.toToken.decimals)}</span>}
        </div>
      </div>

      {quote && s.quotes && (
        <QuoteDetails quote={quote} quotes={s.quotes} assets={client.assets} slippageBps={s.slippageBps} onSelect={s.selectQuote} />
      )}

      <button
        className={`awz-sw-cta${cta.variant === 'muted' ? ' is-muted' : cta.variant === 'danger' ? ' is-danger' : ''}`}
        disabled={!cta.onClick || s.executing}
        onClick={cta.onClick}
      >
        {cta.loading && <span className="awz-sw-spinner" />}
        {cta.label}
      </button>

      <div className="awz-sw-foot">Powered by Awarizon</div>

      {(sheet === 'from' || sheet === 'to') && (
        <TokenSelect
          title={sheet === 'from' ? 'You pay' : 'You receive'}
          assets={client.assets}
          chains={chains}
          chainId={sheet === 'from' ? s.fromChainId : s.toChainId}
          onChainChange={sheet === 'from' ? s.selectFromChain : s.selectToChain}
          exclude={sheet === 'from' ? s.toToken : s.fromToken}
          onSelect={(t: Token) => { (sheet === 'from' ? s.setFromToken : s.setToToken)(t); setSheet(null); }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'settings' && <Settings slippageBps={s.slippageBps} onChange={s.setSlippageBps} onClose={() => setSheet(null)} />}
      {s.status && <StatusSheet status={s.status} quote={quote} onClose={s.clearStatus} />}
    </div>
  );
}

function TokenButton({ token, chain, onClick }: { token: Token | null; chain?: ChainInfo; onClick: () => void }) {
  if (!token) return <button className="awz-sw-token-btn is-empty" onClick={onClick}>Select token <IconChevron /></button>;
  return (
    <button className="awz-sw-token-btn" onClick={onClick} aria-label={`Change token (${token.symbol})`}>
      <Logo src={token.logoURI} label={token.symbol} size={26} chain={chain} />
      {token.symbol}
      <IconChevron />
    </button>
  );
}

function ChainButton({ chain, onClick }: { chain?: ChainInfo; onClick: () => void }) {
  if (!chain) return null;
  return (
    <button className="awz-sw-chain-btn" onClick={onClick} aria-label={`Change network (${chain.name})`}>
      <Logo src={chain.logoURI} label={chain.name} size={16} />
      {chain.name}
    </button>
  );
}

function pk(key: SolanaSigner['publicKey'] | undefined): string | undefined {
  if (!key) return undefined;
  return typeof key === 'string' ? key : key.toBase58();
}

/** Tracks the connected account on an EIP-1193 provider without prompting. */
function useEvmAddress(provider?: Eip1193Provider, explicit?: string) {
  const [addr, setAddr] = useState<string | undefined>(explicit);
  useEffect(() => {
    if (explicit || !provider) { setAddr(explicit); return; }
    let live = true;
    provider.request({ method: 'eth_accounts' }).then((a: string[]) => live && setAddr(a?.[0])).catch(() => {});
    const onChange = (a: string[]) => setAddr(a?.[0]);
    provider.on?.('accountsChanged', onChange);
    return () => { live = false; provider.removeListener?.('accountsChanged', onChange); };
  }, [provider, explicit]);
  return addr;
}
