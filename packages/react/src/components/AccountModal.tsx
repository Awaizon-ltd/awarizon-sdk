import React, { useEffect, useRef, useState } from 'react';
import type { Address } from 'viem';
import { useNativeBalance } from '../hooks/useNativeBalance';
import { useSDK } from '../context';
import { getChainName, getChainNativeSymbol } from './chainIcons';
import { ChainIcon } from './ChainIcon';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AccountModalProps {
  address:      Address;
  chainId:      number | null;
  onClose:      () => void;
  onDisconnect: () => void;
  /** Balance polling interval in ms. 0 = no polling. @default 15_000 */
  balancePollingInterval?: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function shortAddress(addr: Address): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatBalance(formatted: string | null, symbol: string): string {
  if (!formatted) return '—';
  const num = parseFloat(formatted);
  if (isNaN(num)) return '—';
  return `${num.toFixed(4)} ${symbol}`;
}

// ─── AccountModal ─────────────────────────────────────────────────────────────

export function AccountModal({
  address,
  chainId,
  onClose,
  onDisconnect,
  balancePollingInterval = 15_000,
}: AccountModalProps) {
  const awarizon = useSDK();
  const ref = useRef<HTMLDivElement>(null);
  const [copied,         setCopied]         = useState(false);
  const [showChains,     setShowChains]     = useState(false);
  const [switching,      setSwitching]      = useState<number | null>(null);
  const [switchError,    setSwitchError]    = useState<string | null>(null);

  const { formatted } = useNativeBalance(address, balancePollingInterval);

  const supportedChains = awarizon.supportedChains ?? [];
  const isMultichain    = supportedChains.length > 1;

  const chainName    = chainId !== null ? getChainName(chainId)         : 'Unknown';
  const nativeSymbol = chainId !== null ? getChainNativeSymbol(chainId) : 'ETH';

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handler, true);
    return () => document.removeEventListener('mousedown', handler, true);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard unavailable */ }
  };

  const handleSwitchChain = async (targetChainId: number) => {
    if (targetChainId === chainId || switching !== null) return;
    setSwitching(targetChainId);
    setSwitchError(null);
    try {
      await awarizon.switchChain(targetChainId as unknown as string);
      setShowChains(false);
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Switch failed');
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div
      ref={ref}
      style={{
        position:        'absolute',
        top:             'calc(100% + 8px)',
        right:           0,
        zIndex:          1000,
        width:           280,
        backgroundColor: '#16161a',
        borderRadius:    16,
        border:          '1px solid rgba(255,255,255,0.08)',
        boxShadow:       '0 16px 48px rgba(0,0,0,0.5)',
        padding:         '16px',
        fontFamily:      'inherit',
      }}
    >
      {/* ── Chain row — clickable in multichain mode ─────────────────────────── */}
      <div
        onClick={isMultichain ? () => { setShowChains(v => !v); setSwitchError(null); } : undefined}
        style={{
          display:       'flex',
          alignItems:    'center',
          gap:           10,
          paddingBottom: showChains ? 10 : 14,
          borderBottom:  '1px solid rgba(255,255,255,0.07)',
          cursor:        isMultichain ? 'pointer' : 'default',
          borderRadius:  8,
          padding:       '4px 6px',
          margin:        `-4px -6px ${showChains ? 6 : 10}px -6px`,
          transition:    'background 0.12s',
        }}
        onMouseEnter={e => { if (isMultichain) (e.currentTarget as HTMLDivElement).style.background = 'rgba(255,255,255,0.04)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = 'transparent'; }}
      >
        <ChainIcon chainId={chainId ?? 1} size={28} radiusFraction={0.5} />
        <span style={{ color: '#fff', fontSize: 13, fontWeight: 500, flex: 1 }}>
          {chainName}
        </span>
        {isMultichain && (
          <svg
            width="12" height="12" viewBox="0 0 12 12" fill="none"
            style={{
              flexShrink: 0, opacity: 0.4,
              transform: showChains ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s',
            }}
          >
            <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </div>

      {/* ── Chain switcher dropdown ──────────────────────────────────────────── */}
      {showChains && isMultichain && (
        <div style={{
          marginBottom: 14,
          paddingBottom: 14,
          borderBottom: '1px solid rgba(255,255,255,0.07)',
        }}>
          {supportedChains.map(chain => {
            const isActive   = chain.id === chainId;
            const isBusy     = switching === chain.id;
            return (
              <button
                key={chain.id}
                onClick={() => handleSwitchChain(chain.id)}
                disabled={isActive || switching !== null}
                style={{
                  display:     'flex',
                  alignItems:  'center',
                  gap:         10,
                  width:       '100%',
                  padding:     '8px 8px',
                  background:  isActive ? 'rgba(234,179,8,0.07)' : 'none',
                  border:      'none',
                  borderRadius: 9,
                  cursor:      isActive ? 'default' : 'pointer',
                  opacity:     (switching !== null && !isBusy) ? 0.5 : 1,
                  textAlign:   'left',
                  transition:  'background 0.1s',
                }}
                onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.05)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = isActive ? 'rgba(234,179,8,0.07)' : 'none'; }}
              >
                <ChainIcon chainId={chain.id} size={22} radiusFraction={0.5} />
                <span style={{ color: '#fff', fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit', flex: 1 }}>
                  {getChainName(chain.id)}
                  {chain.testnet && (
                    <span style={{
                      marginLeft: 6, fontSize: 9, fontWeight: 700,
                      color: 'rgba(255,180,0,0.7)', background: 'rgba(255,180,0,0.1)',
                      padding: '1px 5px', borderRadius: 4, letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}>
                      Testnet
                    </span>
                  )}
                </span>
                {isBusy && (
                  <div style={{
                    width: 14, height: 14, borderRadius: '50%',
                    border: '2px solid rgba(255,255,255,0.15)',
                    borderTop: '2px solid rgba(255,255,255,0.6)',
                    animation: 'awi-spin 0.7s linear infinite',
                    flexShrink: 0,
                  }} />
                )}
                {isActive && !isBusy && (
                  <svg width="13" height="13" viewBox="0 0 13 13" fill="none" style={{ flexShrink: 0 }}>
                    <path d="M2 7l3.5 3.5 5.5-7" stroke="#facc15" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </button>
            );
          })}
          {switchError && (
            <p style={{ color: '#f87171', fontSize: 11, margin: '6px 4px 0', fontFamily: 'inherit' }}>
              {switchError}
            </p>
          )}
        </div>
      )}

      {/* ── Address row ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, fontFamily: 'monospace', flexGrow: 1 }}>
          {shortAddress(address)}
        </span>
        <button
          onClick={handleCopy}
          title="Copy address"
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'rgba(255,255,255,0.4)', padding: 4, borderRadius: 6,
            display: 'flex', alignItems: 'center', flexShrink: 0,
          }}
        >
          {copied ? (
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
              <path d="M2 8l4 4 7-8" stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
              <rect x="4" y="4" width="9" height="9" rx="2" stroke="currentColor" strokeWidth="1.4"/>
              <path d="M2 11V2h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
          )}
        </button>
      </div>

      {/* ── Balance row ──────────────────────────────────────────────────────── */}
      <div style={{
        color: 'rgba(255,255,255,0.5)', fontSize: 13,
        marginBottom: 16, paddingBottom: 16,
        borderBottom: '1px solid rgba(255,255,255,0.07)',
      }}>
        Balance:{' '}
        <span style={{ color: '#fff', fontWeight: 500 }}>
          {formatBalance(formatted, nativeSymbol)}
        </span>
      </div>

      {/* ── Disconnect ───────────────────────────────────────────────────────── */}
      <button
        onClick={onDisconnect}
        style={{
          width:           '100%',
          padding:         '10px 14px',
          backgroundColor: 'rgba(239,68,68,0.1)',
          border:          '1px solid rgba(239,68,68,0.25)',
          borderRadius:    10,
          color:           '#f87171',
          fontSize:        14,
          fontWeight:      500,
          cursor:          'pointer',
          fontFamily:      'inherit',
          display:         'flex',
          alignItems:      'center',
          justifyContent:  'center',
          gap:             8,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M5 2H2a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h3M9.5 9.5 13 7l-3.5-2.5M5 7h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Disconnect
      </button>
    </div>
  );
}
