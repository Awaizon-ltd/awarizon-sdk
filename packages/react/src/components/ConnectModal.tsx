import React, { useState, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import QRCodeImpl from 'react-qr-code';

// react-qr-code's own ambient types resolve @types/react through an
// unscoped peer lookup that can land on a different copy than this
// package's — recast locally so the DTS build isn't hostage to that.
const QRCode = QRCodeImpl as React.ComponentType<{ value: string; size?: number }>;
import { useSDK } from '../context';
import type { EIP1193Provider } from '@awarizon/web3';

// ─── Constants ────────────────────────────────────────────────────────────────

const WC_API    = 'https://explorer-api.walletconnect.com/v3';
const LS_RECENT = 'awi:recentWallet';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ConnectModalProps {
  onClose: () => void;
}

interface Eip6963Info   { uuid: string; name: string; icon: string; rdns: string; }
interface Eip6963Detail { info: Eip6963Info; provider: EIP1193Provider; }

interface WcWallet {
  id:       string;
  name:     string;
  imageUrl: string;
  homepage: string;
  mobile:   { native: string; universal: string };
  desktop:  { native: string; universal: string };
  app:      { browser: string; ios: string; android: string };
}

type Selected =
  | { type: 'eip6963'; detail: Eip6963Detail }
  | { type: 'wc';      wallet: WcWallet }
  | { type: 'wc-qr' }
  | null;

type RightView = 'info' | 'connecting' | 'qr' | 'get-wallet';

// ─── Hooks ────────────────────────────────────────────────────────────────────

function useBrowserWallets(): Eip6963Detail[] {
  const [wallets, setWallets] = useState<Eip6963Detail[]>([]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const seen = new Set<string>();
    const list: Eip6963Detail[] = [];
    const handler = ((e: CustomEvent<Eip6963Detail>) => {
      const d = e.detail;
      if (!d?.info?.uuid || seen.has(d.info.uuid)) return;
      seen.add(d.info.uuid);
      list.push(d);
      setWallets([...list]);
    }) as EventListener;
    window.addEventListener('eip6963:announceProvider', handler);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    return () => window.removeEventListener('eip6963:announceProvider', handler);
  }, []);
  return wallets;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const isMobileDevice =
  typeof navigator !== 'undefined' &&
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

function buildDeepLink(wallet: WcWallet, uri: string): string {
  const enc = encodeURIComponent(uri);
  // Universal links (https://...) are preferred — work on both iOS and Android
  // Custom scheme links (walletname://...) are a fallback
  if (wallet.mobile.universal)
    return `${wallet.mobile.universal.replace(/\/$/, '')}/wc?uri=${enc}`;
  if (wallet.mobile.native)
    return `${wallet.mobile.native.replace(/\/$/, '')}wc?uri=${enc}`;
  return '';
}

function getRecent(): string {
  try { return localStorage.getItem(LS_RECENT) ?? ''; } catch { return ''; }
}
function saveRecent(name: string): void {
  try { localStorage.setItem(LS_RECENT, name); } catch { /* ignore */ }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchWcWallets(projectId: string): Promise<WcWallet[]> {
  try {
    const res = await fetch(`${WC_API}/wallets?projectId=${projectId}&entries=40&page=1`);
    if (!res.ok) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (await res.json()) as { listings: Record<string, any> };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return Object.values(data.listings).map((w: any) => ({
      id:       String(w.id ?? ''),
      name:     String(w.name ?? ''),
      imageUrl: `${WC_API}/logo/md/${String(w.image_id ?? '')}?projectId=${projectId}`,
      homepage: String(w.homepage ?? ''),
      mobile:   { native: String(w.mobile?.native ?? ''),  universal: String(w.mobile?.universal ?? '') },
      desktop:  { native: String(w.desktop?.native ?? ''), universal: String(w.desktop?.universal ?? '') },
      app:      { browser: String(w.app?.browser ?? ''), ios: String(w.app?.ios ?? ''), android: String(w.app?.android ?? '') },
    }));
  } catch {
    return [];
  }
}

// ─── WalletIcon ───────────────────────────────────────────────────────────────

function WalletIcon({ src, name, size = 40 }: { src: string; name: string; size?: number }) {
  const [err, setErr] = useState(false);
  const radius = Math.round(size * 0.28);
  if (err || !src) {
    return (
      <span style={{
        width: size, height: size, borderRadius: radius, flexShrink: 0,
        background: '#1a1a24', display: 'flex', alignItems: 'center',
        justifyContent: 'center', color: 'rgba(255,255,255,0.3)',
        fontSize: Math.round(size * 0.38), fontWeight: 700,
      }}>
        {name[0] ?? '?'}
      </span>
    );
  }
  return (
    <img
      src={src} alt={name} width={size} height={size}
      style={{ width: size, height: size, borderRadius: radius, flexShrink: 0, display: 'block' }}
      onError={() => setErr(true)}
    />
  );
}

// ─── WcIcon ───────────────────────────────────────────────────────────────────

function WcIcon({ size = 40 }: { size?: number }) {
  const r = Math.round(size * 0.28);
  return (
    <div style={{
      width: size, height: size, borderRadius: r, background: '#0a2045',
      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>
      <svg width={size * 0.62} height={size * 0.38} viewBox="0 0 26 16" fill="none">
        <path d="M5.3 3.47C9.55-.78 16.45-.78 20.7 3.47l.5.49a.5.5 0 0 1 0 .72L19.5 6.3a.26.26 0 0 1-.37 0l-.7-.68c-2.96-2.9-7.76-2.9-10.72 0l-.75.73a.26.26 0 0 1-.37 0L4.87 4.68a.5.5 0 0 1 0-.72l.43-.49ZM23.86 7l1.55 1.52a.5.5 0 0 1 0 .72l-7 6.84a.54.54 0 0 1-.77 0l-4.97-4.86a.14.14 0 0 0-.19 0L7.51 16.08a.54.54 0 0 1-.77 0L-.23 9.24a.5.5 0 0 1 0-.72L1.32 7a.54.54 0 0 1 .77 0l4.97 4.87c.05.05.14.05.19 0l4.97-4.87a.54.54 0 0 1 .77 0l4.97 4.87c.05.05.14.05.19 0L23.09 7a.54.54 0 0 1 .77 0Z" fill="#3B99FC"/>
      </svg>
    </div>
  );
}

// ─── SectionLabel ─────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      padding: '10px 16px 4px',
      color: 'rgba(255,255,255,0.22)',
      fontSize: 10,
      fontWeight: 700,
      fontFamily: 'inherit',
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
    }}>
      {children}
    </div>
  );
}

// ─── WalletRow ────────────────────────────────────────────────────────────────

function WalletRow({
  icon, name, sub, selected, recent, onClick, disabled,
}: {
  icon: React.ReactNode; name: string; sub?: string;
  selected?: boolean; recent?: boolean; disabled?: boolean;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        width: '100%', padding: '9px 14px 9px 12px',
        background: selected
          ? 'rgba(234,179,8,0.08)'
          : hovered ? 'rgba(255,255,255,0.04)' : 'transparent',
        border: 'none',
        borderLeft: selected
          ? '2px solid rgba(234,179,8,0.65)'
          : '2px solid transparent',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
        textAlign: 'left',
        transition: 'background 0.1s',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
      disabled={disabled}
    >
      {icon}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{
            color: '#fff', fontSize: 13, fontWeight: 500,
            fontFamily: 'inherit', lineHeight: 1.3,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {name}
          </span>
          {recent && (
            <span style={{
              fontSize: 9, fontWeight: 700, color: '#facc15',
              background: 'rgba(234,179,8,0.14)', padding: '1px 5px',
              borderRadius: 4, letterSpacing: '0.05em', lineHeight: 1.6,
              textTransform: 'uppercase', flexShrink: 0,
            }}>
              Recent
            </span>
          )}
        </span>
        {sub && (
          <span style={{
            color: 'rgba(255,255,255,0.3)', fontSize: 11,
            fontFamily: 'inherit', lineHeight: 1.3, display: 'block',
          }}>
            {sub}
          </span>
        )}
      </span>
      {selected && (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
          <path d="M2.5 7l3.5 3.5 5.5-7" stroke="rgba(234,179,8,0.85)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )}
    </button>
  );
}

// ─── InfoPanel (right default) ────────────────────────────────────────────────

function InfoPanel() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100%', padding: '28px 24px', textAlign: 'center',
    }}>
      <div style={{
        width: 64, height: 64, borderRadius: 18,
        background: 'rgba(234,179,8,0.09)', border: '1px solid rgba(234,179,8,0.18)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18,
      }}>
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <rect x="3" y="9" width="22" height="16" rx="3.5" stroke="#facc15" strokeWidth="1.4"/>
          <path d="M3 14h22" stroke="#facc15" strokeWidth="1.4"/>
          <rect x="17" y="17" width="5" height="4" rx="1.5" fill="#facc15" opacity="0.55"/>
        </svg>
      </div>
      <h3 style={{
        color: '#fff', fontSize: 15, fontWeight: 600,
        fontFamily: 'inherit', margin: '0 0 8px', letterSpacing: '-0.02em',
      }}>
        What is a wallet?
      </h3>
      <p style={{
        color: 'rgba(255,255,255,0.38)', fontSize: 12.5,
        fontFamily: 'inherit', lineHeight: 1.7, margin: '0 0 20px',
      }}>
        Wallets let you send, receive, and store digital assets — and connect to decentralised apps without passwords.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {[
          { icon: '🔑', title: 'Your keys, your crypto', body: 'You control your funds — no bank or middleman.' },
          { icon: '🌐', title: 'One wallet, all of Web3',  body: 'Connect to thousands of apps with a single wallet.' },
        ].map(({ icon, title, body }) => (
          <div key={title} style={{
            display: 'flex', gap: 11, textAlign: 'left',
            background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)',
            borderRadius: 12, padding: '11px 13px',
          }}>
            <span style={{ fontSize: 17, lineHeight: 1, flexShrink: 0, marginTop: 1 }}>{icon}</span>
            <span>
              <div style={{ color: '#fff', fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit', marginBottom: 2 }}>{title}</div>
              <div style={{ color: 'rgba(255,255,255,0.32)', fontSize: 11.5, fontFamily: 'inherit', lineHeight: 1.55 }}>{body}</div>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── ConnectingPanel (right when browser wallet selected) ─────────────────────

function ConnectingPanel({
  name, icon, error, onRetry,
}: {
  name: string; icon: React.ReactNode; error: string | null; onRetry: () => void;
}) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100%', padding: '28px 24px', textAlign: 'center',
    }}>
      <div style={{ position: 'relative', marginBottom: 22 }}>
        {icon}
        {!error && (
          <div style={{
            position: 'absolute', inset: -8, borderRadius: '50%',
            border: '2.5px solid transparent',
            borderTopColor: 'rgba(234,179,8,0.7)',
            animation: 'awi-spin 0.9s linear infinite',
          }} />
        )}
        {error && (
          <div style={{
            position: 'absolute', bottom: -4, right: -4,
            width: 20, height: 20, borderRadius: '50%',
            background: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M2 2l6 6M8 2L2 8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
        )}
      </div>
      <h3 style={{
        color: '#fff', fontSize: 15, fontWeight: 600,
        fontFamily: 'inherit', margin: '0 0 8px', letterSpacing: '-0.02em',
      }}>
        {error ? 'Connection rejected' : `Connecting to ${name}`}
      </h3>
      <p style={{
        color: 'rgba(255,255,255,0.38)', fontSize: 12.5,
        fontFamily: 'inherit', lineHeight: 1.65, margin: '0 0 22px',
        maxWidth: 260,
      }}>
        {error || `Open ${name} and approve the connection request`}
      </p>
      {error && (
        <button
          onClick={onRetry}
          style={{
            padding: '10px 26px', borderRadius: 12, border: 'none',
            background: 'rgba(234,179,8,0.12)', color: '#facc15',
            fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit',
            cursor: 'pointer', letterSpacing: '0.01em',
          }}
        >
          Try Again
        </button>
      )}
    </div>
  );
}

// ─── QRPanel (right when WalletConnect selected) ──────────────────────────────

function QRPanel({
  uri, walletName, walletIcon, deepLink, error, isLoading, onRetry,
}: {
  uri: string | null; walletName: string; walletIcon: React.ReactNode;
  deepLink: string; error: string | null; isLoading: boolean; onRetry: () => void;
}) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100%', padding: '24px 24px', textAlign: 'center',
    }}>
      <h3 style={{
        color: '#fff', fontSize: 14, fontWeight: 600,
        fontFamily: 'inherit', margin: '0 0 18px', letterSpacing: '-0.01em',
      }}>
        {isMobileDevice ? `Open in ${walletName}` : `Scan with ${walletName}`}
      </h3>

      {/* Spinner while URI is generating */}
      {(isLoading || !uri) && !error && (
        <div style={{ width: 232, height: 232, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{
            width: 32, height: 32,
            border: '2.5px solid rgba(255,255,255,0.08)',
            borderTop: '2.5px solid rgba(255,255,255,0.45)',
            borderRadius: '50%', animation: 'awi-spin 0.7s linear infinite',
          }} />
        </div>
      )}

      {/* Desktop QR code with wallet icon overlay */}
      {!isMobileDevice && uri && (
        <div style={{ position: 'relative', display: 'inline-block', marginBottom: 16 }}>
          <div style={{ background: '#fff', padding: 13, borderRadius: 18, lineHeight: 0 }}>
            <QRCode value={uri} size={206} />
          </div>
          {/* Icon overlay in center of QR */}
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            background: '#fff', borderRadius: 10, padding: 4, lineHeight: 0,
          }}>
            {walletIcon}
          </div>
        </div>
      )}

      {/* Mobile: deep link button — uses location.href for reliable deep linking */}
      {isMobileDevice && uri && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', marginBottom: 14 }}>
          {deepLink ? (
            <button
              onClick={() => { window.location.href = deepLink; }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '13px 20px', borderRadius: 13,
                background: 'rgba(234,179,8,0.12)', border: '1px solid rgba(234,179,8,0.25)',
                color: '#facc15', fontSize: 14, fontWeight: 600,
                fontFamily: 'inherit', cursor: 'pointer', letterSpacing: '0.01em',
              }}
            >
              {walletIcon}
              Open {walletName}
            </button>
          ) : (
            <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12, fontFamily: 'inherit', lineHeight: 1.6 }}>
              Copy the connection link and paste it into your wallet app
            </p>
          )}

          {/* Copy URI fallback */}
          <CopyButton text={uri} />
        </div>
      )}

      {error && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <p style={{
            color: '#f87171', fontSize: 12, fontFamily: 'inherit',
            lineHeight: 1.5, margin: 0,
          }}>
            {error}
          </p>
          <button
            onClick={onRetry}
            style={{
              padding: '9px 22px', borderRadius: 11, border: 'none',
              background: 'rgba(234,179,8,0.12)', color: '#facc15',
              fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            Try Again
          </button>
        </div>
      )}

      {!isMobileDevice && uri && !error && (
        <p style={{
          color: 'rgba(255,255,255,0.3)', fontSize: 11.5,
          fontFamily: 'inherit', lineHeight: 1.6, margin: 0,
        }}>
          Scan with your phone&apos;s camera or open your wallet app
        </p>
      )}
    </div>
  );
}

// ─── CopyButton ───────────────────────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };
  return (
    <button
      onClick={copy}
      style={{
        padding: '10px 20px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)',
        background: 'rgba(255,255,255,0.04)', color: copied ? '#4ade80' : 'rgba(255,255,255,0.45)',
        fontSize: 12.5, fontWeight: 500, fontFamily: 'inherit', cursor: 'pointer',
        letterSpacing: '0.01em', transition: 'color 0.2s',
      }}
    >
      {copied ? '✓ Copied' : 'Copy link'}
    </button>
  );
}

// ─── GetWalletPanel ───────────────────────────────────────────────────────────

function GetWalletPanel({ wallets }: { wallets: WcWallet[] }) {
  const featured = wallets.slice(0, 4);
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100%', padding: '28px 24px', textAlign: 'center',
    }}>
      <div style={{
        width: 56, height: 56, borderRadius: 16,
        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16,
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.35)" strokeWidth="1.4"/>
          <path d="M12 7v10M7 12h10" stroke="rgba(255,255,255,0.35)" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      </div>
      <h3 style={{
        color: '#fff', fontSize: 15, fontWeight: 600,
        fontFamily: 'inherit', margin: '0 0 8px',
      }}>
        Get a Wallet
      </h3>
      <p style={{
        color: 'rgba(255,255,255,0.38)', fontSize: 12.5,
        fontFamily: 'inherit', lineHeight: 1.65, margin: '0 0 20px',
      }}>
        New to crypto? Download a wallet to get started. It&apos;s free and takes less than a minute.
      </p>
      {featured.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%', marginBottom: 18 }}>
          {featured.map((w) => {
            const link = w.app.browser || w.homepage || w.desktop.universal || w.mobile.universal || `https://walletconnect.com/explorer/${w.id}`;
            return (
              <a
                key={w.id} href={link} target="_blank" rel="noopener noreferrer"
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
                  padding: '14px 10px',
                  background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)',
                  borderRadius: 14, textDecoration: 'none',
                  transition: 'background 0.12s',
                }}
              >
                <WalletIcon src={w.imageUrl} name={w.name} size={44} />
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11.5, fontWeight: 500, fontFamily: 'inherit' }}>
                  {w.name}
                </span>
              </a>
            );
          })}
        </div>
      )}
      <a
        href="https://ethereum.org/en/wallets/find-wallet/"
        target="_blank" rel="noopener noreferrer"
        style={{
          color: '#facc15', fontSize: 12.5, fontFamily: 'inherit',
          textDecoration: 'none', fontWeight: 500,
        }}
      >
        Browse all wallets →
      </a>
    </div>
  );
}

// ─── ConnectModal ─────────────────────────────────────────────────────────────

export function ConnectModal({ onClose }: ConnectModalProps): React.ReactPortal | null {
  const awarizon = useSDK();

  const [mounted,      setMounted]      = useState(false);
  const [selected,     setSelected]     = useState<Selected>(null);
  const [wcUri,        setWcUri]        = useState<string | null>(null);
  const [wcConnecting, setWcConnecting] = useState(false);   // WC provider is initializing
  const [error,        setError]        = useState<string | null>(null);
  const [eip6963Busy,  setEip6963Busy]  = useState(false);   // browser extension is connecting
  const [eip6963Error, setEip6963Error] = useState<string | null>(null);
  const [wcWallets,    setWcWallets]    = useState<WcWallet[]>([]);
  const [rightView,    setRightView]    = useState<RightView>('info');
  const [isNarrow,     setIsNarrow]     = useState(false);
  const [mobileView,   setMobileView]   = useState<'list' | 'detail'>('list');
  // Retry counter — incrementing it re-runs the WC init effect
  const [wcRetry,      setWcRetry]      = useState(0);

  const wcCancelled = useRef(false);
  const eip6963     = useBrowserWallets();
  const hasWC       = !!awarizon.walletConnectProjectId;
  const recentName  = getRecent();

  // Mount + narrow detection
  useEffect(() => {
    setMounted(true);
    setIsNarrow(window.innerWidth < 600);
  }, []);

  // Inject spin keyframe once
  useEffect(() => {
    if (document.getElementById('awi-modal-styles')) return;
    const el = document.createElement('style');
    el.id = 'awi-modal-styles';
    el.textContent = '@keyframes awi-spin { to { transform: rotate(360deg); } }';
    document.head.appendChild(el);
  }, []);

  // Escape key
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  // Fetch WC explorer wallets
  useEffect(() => {
    if (!hasWC) return;
    const pid = awarizon.walletConnectProjectId!;
    fetchWcWallets(pid).then(setWcWallets);
  }, [hasWC, awarizon.walletConnectProjectId]);

  // ── Eager WC session start ────────────────────────────────────────────────
  // Start the WalletConnect session as soon as the modal opens (not on wallet
  // click), so the URI is ready before the user selects a wallet — giving
  // instant QR display and reliable mobile deep links.

  useEffect(() => {
    if (!hasWC) return;
    wcCancelled.current = false;
    setWcUri(null);
    setError(null);
    setWcConnecting(true);

    awarizon
      .connectWalletConnect({
        onDisplayUri: (uri) => {
          if (wcCancelled.current) return;
          setWcUri(uri);
          setWcConnecting(false);
        },
      })
      .then(() => {
        // User scanned + approved in their wallet — close modal
        if (!wcCancelled.current) onClose();
      })
      .catch((err) => {
        if (!wcCancelled.current) {
          setError(err instanceof Error ? err.message : 'WalletConnect failed');
          setWcConnecting(false);
        }
      });

    return () => {
      wcCancelled.current = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasWC, awarizon, wcRetry]);   // wcRetry allows user to restart the session

  // ── Connect via browser extension (EIP-6963) ──────────────────────────────

  const connectEip6963 = useCallback(async (detail: Eip6963Detail) => {
    // Cancel the pending WC session so its callbacks don't fire
    wcCancelled.current = true;
    setSelected({ type: 'eip6963', detail });
    setRightView('connecting');
    setMobileView('detail');
    setEip6963Error(null);
    setEip6963Busy(true);
    saveRecent(detail.info.name);
    try {
      await awarizon.connectEIP1193Provider(detail.provider, { name: detail.info.name });
      onClose();
    } catch (err) {
      setEip6963Error(err instanceof Error ? err.message : 'Connection rejected');
      setEip6963Busy(false);
    }
  }, [awarizon, onClose]);

  // ── Select a WC wallet from the registry (show QR + deep link) ───────────

  const connectWcWallet = useCallback((wallet: WcWallet) => {
    wcCancelled.current = false; // re-engaging the still-pending WC session
    setSelected({ type: 'wc', wallet });
    setRightView('qr');
    setMobileView('detail');
    setError(null);
    saveRecent(wallet.name);
    // Mobile: deep link opens the specific wallet app.
    // We use window.location.href (not window.open) because:
    //   • Deep link schemes require direct navigation, not popup
    //   • window.open with _blank is blocked by mobile browsers when called
    //     outside a synchronous user-gesture context
    if (isMobileDevice && wcUri) {
      const link = buildDeepLink(wallet, wcUri);
      if (link) window.location.href = link;
    }
  }, [wcUri]);

  // ── Generic WC QR (any wallet can scan) ──────────────────────────────────

  const connectWcGeneric = useCallback(() => {
    wcCancelled.current = false; // re-engaging the still-pending WC session
    setSelected({ type: 'wc-qr' });
    setRightView('qr');
    setMobileView('detail');
    setError(null);
  }, []);

  // ── Back (mobile) / deselect ─────────────────────────────────────────────

  const handleBack = useCallback(() => {
    // If the user backs out of the WalletConnect view, stop the pending
    // session from auto-closing the modal later on — otherwise a QR the
    // user already navigated away from can still silently close the modal
    // if it happens to get approved afterwards ("phantom close").
    if (selected?.type === 'wc' || selected?.type === 'wc-qr') {
      wcCancelled.current = true;
    }
    setMobileView('list');
    setSelected(null);
    setRightView('info');
    setEip6963Error(null);
  }, [selected]);

  // ── Retry handlers ────────────────────────────────────────────────────────

  const retryEip6963 = useCallback(() => {
    if (selected?.type === 'eip6963') connectEip6963(selected.detail);
  }, [selected, connectEip6963]);

  const retryWc = useCallback(() => {
    setWcUri(null);
    setError(null);
    setWcConnecting(true);
    setWcRetry((n) => n + 1);   // triggers the eager-init effect to re-run
  }, []);

  // ── Right panel content ───────────────────────────────────────────────────

  let rightContent: React.ReactNode;

  if (rightView === 'get-wallet') {
    rightContent = <GetWalletPanel wallets={wcWallets} />;

  } else if (rightView === 'connecting' && selected?.type === 'eip6963') {
    rightContent = (
      <ConnectingPanel
        name={selected.detail.info.name}
        icon={<WalletIcon src={selected.detail.info.icon} name={selected.detail.info.name} size={72} />}
        error={eip6963Error}
        onRetry={retryEip6963}
      />
    );

  } else if (rightView === 'qr') {
    const wcWallet   = selected?.type === 'wc' ? selected.wallet : null;
    const walletName = wcWallet?.name ?? 'your wallet';
    const deepLink   = wcWallet && wcUri ? buildDeepLink(wcWallet, wcUri) : '';
    const icon       = wcWallet
      ? <WalletIcon src={wcWallet.imageUrl} name={wcWallet.name} size={36} />
      : <WcIcon size={36} />;

    rightContent = (
      <QRPanel
        uri={wcUri}
        walletName={walletName}
        walletIcon={icon}
        deepLink={deepLink}
        error={error}
        isLoading={wcConnecting}
        onRetry={retryWc}
      />
    );

  } else {
    rightContent = <InfoPanel />;
  }

  // ── Left panel ────────────────────────────────────────────────────────────

  const isConnecting = eip6963Busy;

  const leftPanel = (
    <div style={{
      width: isNarrow ? '100%' : 280,
      flexShrink: 0,
      display: 'flex',
      flexDirection: 'column',
      overflowY: 'auto',
      background: '#0d0d13',
      borderRadius: isNarrow ? 24 : '24px 0 0 24px',
      maxHeight: isNarrow ? '80vh' : undefined,
    }}>
      {/* Header */}
      <div style={{
        padding: '20px 16px 10px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0, borderBottom: '1px solid rgba(255,255,255,0.05)',
      }}>
        <span style={{
          color: '#fff', fontSize: 15.5, fontWeight: 700,
          fontFamily: 'inherit', letterSpacing: '-0.02em',
        }}>
          Connect Wallet
        </span>
        <button
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.05)', border: 'none',
            cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
            width: 28, height: 28, borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 0,
          }}
          aria-label="Close"
        >
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
            <path d="M1.5 1.5l10 10M11.5 1.5l-10 10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
          </svg>
        </button>
      </div>

      {/* Installed (EIP-6963) */}
      {eip6963.length > 0 && (
        <>
          <SectionLabel>Installed</SectionLabel>
          {eip6963.map((d) => (
            <WalletRow
              key={d.info.uuid}
              icon={<WalletIcon src={d.info.icon} name={d.info.name} />}
              name={d.info.name}
              sub="Browser extension"
              selected={selected?.type === 'eip6963' && selected.detail.info.uuid === d.info.uuid}
              recent={d.info.name === recentName}
              onClick={() => connectEip6963(d)}
              disabled={isConnecting}
            />
          ))}
        </>
      )}

      {/* Popular wallets from WC explorer */}
      {hasWC && wcWallets.length > 0 && (
        <>
          <SectionLabel>Popular</SectionLabel>
          {wcWallets.map((w) => (
            <WalletRow
              key={w.id}
              icon={<WalletIcon src={w.imageUrl} name={w.name} />}
              name={w.name}
              sub={isMobileDevice ? 'Mobile wallet' : 'Mobile & desktop'}
              selected={selected?.type === 'wc' && selected.wallet.id === w.id}
              recent={w.name === recentName}
              onClick={() => connectWcWallet(w)}
              disabled={isConnecting}
            />
          ))}
        </>
      )}

      {/* Separator + generic WC */}
      {hasWC && (
        <>
          <div style={{ height: 1, background: 'rgba(255,255,255,0.05)', margin: '6px 0' }} />
          <WalletRow
            icon={<WcIcon />}
            name="WalletConnect"
            sub="Scan QR with any compatible wallet"
            selected={selected?.type === 'wc-qr'}
            onClick={connectWcGeneric}
            disabled={isConnecting}
          />
        </>
      )}

      {/* Get a Wallet */}
      <div style={{ marginTop: 'auto', padding: '10px 12px 14px', flexShrink: 0 }}>
        <button
          onClick={() => {
            setSelected(null);
            setRightView('get-wallet');
            setMobileView('detail');
          }}
          style={{
            width: '100%', display: 'flex', alignItems: 'center',
            justifyContent: 'center', gap: 7,
            padding: '9px 0', border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: 11, background: 'none',
            color: 'rgba(255,255,255,0.35)', fontSize: 12.5,
            fontFamily: 'inherit', fontWeight: 500, cursor: 'pointer',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
            <circle cx="6.5" cy="6.5" r="5.5" stroke="currentColor" strokeWidth="1.2"/>
            <path d="M6.5 4v5M4 6.5h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
          </svg>
          Get a Wallet
        </button>
      </div>
    </div>
  );

  // ── Full modal ────────────────────────────────────────────────────────────

  const modal = (
    <div
      style={{
        position: 'fixed', inset: 0,
        backgroundColor: 'rgba(0,0,0,0.75)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 999999,
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      } as React.CSSProperties}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Connect wallet"
    >
      <div
        style={{
          display: 'flex',
          flexDirection: isNarrow ? 'column' : 'row',
          width: isNarrow ? 'calc(100vw - 28px)' : 740,
          maxWidth: 'calc(100vw - 28px)',
          height: isNarrow ? 'auto' : 528,
          maxHeight: 'calc(100vh - 40px)',
          borderRadius: 24,
          overflow: 'hidden',
          boxShadow: '0 32px 80px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.07)',
          background: '#0d0d13',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {isNarrow ? (
          /* Mobile: toggle between list and detail */
          mobileView === 'list' ? (
            leftPanel
          ) : (
            <div style={{
              background: '#111119', borderRadius: 24,
              display: 'flex', flexDirection: 'column',
            }}>
              <div style={{ padding: '14px 16px 0', flexShrink: 0 }}>
                <button
                  onClick={handleBack}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'rgba(255,255,255,0.4)',
                    display: 'flex', alignItems: 'center', gap: 6,
                    fontSize: 12.5, fontFamily: 'inherit', padding: 0,
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                    <path d="M8.5 2L3.5 6.5l5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Back
                </button>
              </div>
              <div style={{ minHeight: 380 }}>{rightContent}</div>
            </div>
          )
        ) : (
          /* Desktop: two columns */
          <>
            {leftPanel}
            <div style={{ width: 1, background: 'rgba(255,255,255,0.06)', flexShrink: 0 }} />
            <div style={{
              flex: 1, background: '#111119',
              display: 'flex', flexDirection: 'column',
              overflow: 'hidden', borderRadius: '0 24px 24px 0',
            }}>
              {rightContent}
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(modal, document.body);
}
