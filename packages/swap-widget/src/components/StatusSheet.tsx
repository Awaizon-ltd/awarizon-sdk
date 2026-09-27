import { formatAmount, type ExecutionStage, type ExecutionUpdate, type Quote } from '@awarizon/swap';
import { IconAlert, IconCheck, IconDot, IconSmallCheck } from './icons';

const ORDER: ExecutionStage[] = ['preparing', 'switching-chain', 'approving', 'approved', 'signing', 'submitted', 'confirming', 'bridging', 'done'];

export function StatusSheet({ status, quote, onClose }: { status: ExecutionUpdate; quote: Quote | null; onClose: () => void }) {
  const done = status.stage === 'done';
  const failed = status.stage === 'failed';
  const idx = ORDER.indexOf(status.stage);

  const steps: { label: string; from: ExecutionStage; until: ExecutionStage }[] = [
    { label: 'Approve token', from: 'approving', until: 'approved' },
    { label: 'Confirm in wallet', from: 'signing', until: 'submitted' },
    { label: 'Confirm on-chain', from: 'confirming', until: quote?.crossChain ? 'bridging' : 'done' },
    ...(quote?.crossChain ? [{ label: 'Bridge to destination', from: 'bridging' as const, until: 'done' as const }] : []),
  ];

  return (
    <div className="awz-sw-sheet" role="dialog" aria-live="polite" aria-label="Swap status">
      <div className="awz-sw-status">
        <div className="awz-sw-status-icon" style={{ color: done ? 'var(--awz-success)' : failed ? 'var(--awz-danger)' : undefined }}>
          {done ? <IconCheck /> : failed ? <IconAlert /> : <span className="awz-sw-spinner" />}
        </div>
        <div style={{ fontSize: 18, fontWeight: 600 }}>
          {done ? (quote?.crossChain ? 'Bridge complete' : 'Swap complete') : failed ? 'Something went wrong' : status.message}
        </div>
        {quote && (
          <div style={{ color: 'var(--awz-muted)' }}>
            {formatAmount(quote.fromAmount, quote.fromToken.decimals)} {quote.fromToken.symbol} → {formatAmount(quote.toAmount, quote.toToken.decimals)} {quote.toToken.symbol}
          </div>
        )}
        {failed && <div className="awz-sw-danger" style={{ fontSize: 13, maxWidth: 320 }}>{status.message}</div>}

        {!failed && (
          <div className="awz-sw-steps">
            {steps.map((s) => {
              const state = done || idx >= ORDER.indexOf(s.until) ? 'done' : idx >= ORDER.indexOf(s.from) ? 'active' : 'todo';
              if (s.from === 'approving' && state === 'todo' && idx > ORDER.indexOf('approved')) return null;
              return (
                <div key={s.label} className={`awz-sw-step${state === 'done' ? ' is-done' : state === 'active' ? ' is-active' : ''}`}>
                  {state === 'done' ? <IconSmallCheck /> : state === 'active' ? <span className="awz-sw-spinner" style={{ width: 14, height: 14 }} /> : <IconDot />}
                  {s.label}
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {status.txLink && <a className="awz-sw-link" href={status.txLink} target="_blank" rel="noreferrer">View transaction ↗</a>}
          {status.receivingTxLink && <a className="awz-sw-link" href={status.receivingTxLink} target="_blank" rel="noreferrer">View on destination chain ↗</a>}
        </div>
      </div>
      {(done || failed || status.stage === 'bridging') && (
        <button className="awz-sw-cta" onClick={onClose}>{done ? 'Done' : failed ? 'Try again' : 'Close — bridge continues in background'}</button>
      )}
    </div>
  );
}
