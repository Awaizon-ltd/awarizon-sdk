import React, { useState, useEffect, useCallback } from 'react';
import { useSDK } from '../context';
import { usePendingTransactions } from '../hooks/usePendingTransactions';

// ─── AwarizonDevTools ─────────────────────────────────────────────────────────
//
// Drop <AwarizonDevTools /> anywhere in your app to inspect SDK state in dev mode.
// Renders nothing in production (process.env.NODE_ENV === 'production').

const PANEL: React.CSSProperties = {
  position: 'fixed',
  bottom: 16,
  right: 16,
  zIndex: 99999,
  fontFamily: 'monospace',
  fontSize: 12,
  lineHeight: 1.5,
};

const BADGE: React.CSSProperties = {
  background: '#1e1b2e',
  border: '1px solid rgba(109,40,217,0.5)',
  borderRadius: 10,
  padding: '6px 12px',
  color: '#a78bfa',
  cursor: 'pointer',
  userSelect: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
};

const DRAWER: React.CSSProperties = {
  background: '#1e1b2e',
  border: '1px solid rgba(109,40,217,0.4)',
  borderRadius: 12,
  padding: '14px 16px',
  minWidth: 280,
  maxWidth: 360,
  boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
  color: '#e2e8f0',
  marginTop: 8,
};

const ROW: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '4px 0',
  borderBottom: '1px solid rgba(255,255,255,0.05)',
};

const LABEL: React.CSSProperties = { color: 'rgba(255,255,255,0.45)', fontSize: 11 };
const VALUE: React.CSSProperties = { color: '#a78bfa', fontWeight: 600 };

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={ROW}>
      <span style={LABEL}>{label}</span>
      <span style={VALUE}>{value}</span>
    </div>
  );
}

function StatusDot({ ok }: { ok: boolean }) {
  return <span style={{ color: ok ? '#22c55e' : '#f87171' }}>{ok ? '●' : '●'}</span>;
}

export interface AwarizonDevToolsProps {
  /** Force show even in production. Not recommended. */
  forceShow?: boolean;
}

/**
 * Drop-in SDK inspector for development.
 * Shows validation status, active chain, contract cache size,
 * pending transactions, and RPC environment.
 *
 * Renders nothing in production unless `forceShow` is set.
 *
 * @example
 * ```tsx
 * // Place anywhere in your app
 * <AwarizonDevTools />
 * ```
 */
export function AwarizonDevTools({ forceShow = false }: AwarizonDevToolsProps): React.ReactElement | null {
  const isDev = typeof process !== 'undefined'
    ? process.env.NODE_ENV !== 'production'
    : true;

  if (!isDev && !forceShow) return null;

  return <DevToolsInner />;
}

function DevToolsInner(): React.ReactElement {
  const awarizon = useSDK();
  const { pending } = usePendingTransactions();
  const [open, setOpen] = useState(false);
  const [validated, setValidated] = useState<boolean | null>(null);
  const [cacheSize, setCacheSize] = useState(0);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick(t => t + 1), []);

  useEffect(() => {
    // Probe validation by checking the internal telemetry state via duck typing
    awarizon['_telemetry']?.ensureValidated()
      .then(() => setValidated(true))
      .catch(() => setValidated(false));

    // Read contract cache size (Map has .size)
    const cache = awarizon['_contractCache'];
    if (cache instanceof Map) setCacheSize(cache.size);
  }, [awarizon, tick]);

  // Auto-refresh every 3s while open
  useEffect(() => {
    if (!open) return;
    const id = setInterval(refresh, 3000);
    return () => clearInterval(id);
  }, [open, refresh]);

  const chain = awarizon.chain;

  return (
    <div style={PANEL}>
      {open && (
        <div style={DRAWER}>
          <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, color: '#a78bfa', fontSize: 13 }}>⬡ Awarizon DevTools</span>
            <button
              onClick={refresh}
              style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', fontSize: 11, padding: '2px 6px' }}
            >
              ↻ refresh
            </button>
          </div>

          <Row label="API validated" value={
            validated === null ? '…' : <><StatusDot ok={validated} /> {validated ? 'yes' : 'failed'}</>
          } />
          <Row label="Active chain" value={`${chain.name} (${chain.id})`} />
          <Row label="Supported chains" value={awarizon.supportedChains?.length ?? 1} />
          <Row label="Contract cache" value={`${cacheSize} instance${cacheSize !== 1 ? 's' : ''}`} />
          <Row label="Pending txs" value={pending.length > 0
            ? <span style={{ color: '#facc15' }}>{pending.length} pending</span>
            : '—'
          } />
          <Row label="RPC transport" value={chain.rpcUrls?.default?.http?.[0] ? 'http' : 'default'} />
          <Row label="WalletConnect" value={awarizon['_walletConnectProjectId'] ? '✓ configured' : '— not set'} />

          {pending.length > 0 && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
              <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 10, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Pending transactions</div>
              {pending.map(tx => (
                <div key={tx.hash} style={{ fontSize: 11, color: '#facc15', marginBottom: 2 }}>
                  {tx.method} — {tx.hash.slice(0, 10)}…
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={BADGE} onClick={() => setOpen(v => !v)}>
        <span style={{ fontSize: 14 }}>⬡</span>
        <span>Awarizon</span>
        {pending.length > 0 && (
          <span style={{
            background: '#facc15', color: '#000', borderRadius: '50%',
            width: 16, height: 16, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: 10, fontWeight: 700,
          }}>
            {pending.length}
          </span>
        )}
        <span style={{ opacity: 0.4, fontSize: 10 }}>{open ? '▾' : '▸'}</span>
      </div>
    </div>
  );
}
