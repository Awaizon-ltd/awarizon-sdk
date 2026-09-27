import { useState } from 'react';
import { formatAmount, type AssetList, type Quote, type QuotesResult } from '@awarizon/swap';
import { IconChevron } from './icons';

const PROVIDER_LABEL: Record<Quote['provider'], string> = { zeroEx: '0x', jupiter: 'Jupiter', lifi: 'LI.FI' };

function duration(sec?: number) {
  if (sec == null) return '—';
  if (sec < 60) return `~${Math.max(1, Math.round(sec))}s`;
  return `~${Math.round(sec / 60)} min`;
}

function rate(q: Quote) {
  const from = Number(formatAmount(q.fromAmount, q.fromToken.decimals, 18).replace(/,/g, ''));
  const to = Number(formatAmount(q.toAmount, q.toToken.decimals, 18).replace(/,/g, ''));
  if (!from) return '—';
  const r = to / from;
  const shown = r >= 1000 ? r.toLocaleString('en-US', { maximumFractionDigits: 2 }) : r.toPrecision(5).replace(/\.?0+$/, '');
  return `1 ${q.fromToken.symbol} = ${shown} ${q.toToken.symbol}`;
}

function networkFee(q: Quote) {
  if (q.gasCostUSD != null) return `$${q.gasCostUSD < 0.01 ? '<0.01' : q.gasCostUSD.toFixed(2)}`;
  const gas = q.fees.find((f) => f.name === 'Network fee' && f.token);
  return gas?.token ? `${formatAmount(gas.amount, gas.token.decimals)} ${gas.token.symbol}` : '—';
}

export function QuoteDetails({ quote, quotes, assets, slippageBps, onSelect }: {
  quote: Quote; quotes: QuotesResult; assets: AssetList; slippageBps: number; onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const impact = quote.priceImpactPct;
  const route = quote.steps.filter((s) => s.type !== 'fee');

  return (
    <div className="awz-sw-details">
      <button className="awz-sw-details-summary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>{rate(quote)}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--awz-muted)' }}>
          {quote.crossChain && <span>{duration(quote.estimatedDurationSec)}</span>}
          <span style={{ transform: open ? 'rotate(180deg)' : undefined, display: 'flex', transition: 'transform .15s' }}><IconChevron /></span>
        </span>
      </button>

      {open && (
        <div style={{ marginTop: 8 }}>
          <div className="awz-sw-row"><span>Minimum received</span><span>{formatAmount(quote.toAmountMin, quote.toToken.decimals)} {quote.toToken.symbol}</span></div>
          <div className="awz-sw-row"><span>Max slippage</span><span>{slippageBps / 100}%</span></div>
          {impact != null && (
            <div className="awz-sw-row"><span>Price impact</span>
              <span className={impact > 5 ? 'awz-sw-danger' : impact > 1 ? 'awz-sw-warn' : ''}>{impact < 0.01 ? '<0.01' : impact.toFixed(2)}%</span>
            </div>
          )}
          <div className="awz-sw-row"><span>Network fee</span><span>{networkFee(quote)}</span></div>
          {quote.crossChain && <div className="awz-sw-row"><span>Estimated time</span><span>{duration(quote.estimatedDurationSec)}</span></div>}
          <div className="awz-sw-row">
            <span>Route</span>
            <span className="awz-sw-route">
              {route.length ? route.map((s, i) => (
                <span key={i} className="awz-sw-pill" title={s.type === 'bridge' ? `${assets.getChain(s.fromChainId)?.name} → ${assets.getChain(s.toChainId)?.name}` : undefined}>
                  {s.toolLogoURI && <img src={s.toolLogoURI} alt="" width={12} height={12} style={{ borderRadius: 3 }} />}
                  {s.tool}{s.percent != null && s.percent < 100 ? ` ${Math.round(s.percent)}%` : ''}
                </span>
              )) : <span className="awz-sw-pill">{PROVIDER_LABEL[quote.provider]}</span>}
            </span>
          </div>

          {quotes.quotes.length > 1 && (
            <div className="awz-sw-alts" role="radiogroup" aria-label="Routes">
              {quotes.quotes.map((q, i) => (
                <button key={q.id} role="radio" aria-checked={q.id === quote.id} className={`awz-sw-alt${q.id === quote.id ? ' is-active' : ''}`} onClick={() => onSelect(q.id)}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    via {PROVIDER_LABEL[q.provider]}{i === 0 && <span className="awz-sw-badge">Best</span>}
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatAmount(q.toAmount, q.toToken.decimals)} {q.toToken.symbol}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
