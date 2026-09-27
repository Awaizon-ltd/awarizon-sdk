import React, { useState, useEffect, useCallback } from 'react';
import type { Address } from 'viem';
import { useWallet }  from '../hooks/useWallet';
import { useSDK } from '../context';
import { ConnectModal } from './ConnectModal';
import { AccountModal } from './AccountModal';
import { getChainName } from './chainIcons';

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * Props passed to the `children` render prop.
 * Use this for full custom UI — you receive state + actions and return your JSX.
 */
export interface ConnectRenderProps {
  isConnected:   boolean;
  isConnecting:  boolean;
  address:       Address | null;
  connectorName: string | undefined;
  /** Opens the ConnectModal (no-op if already connected) */
  connect:       () => void;
  disconnect:    () => void;
}

export interface ConnectButtonProps {
  /**
   * CSS class applied to the button element.
   * When provided, all default button styles are removed.
   */
  className?: string;
  /** Inline style override */
  style?: React.CSSProperties;
  /**
   * Text shown when no wallet is connected.
   * @default "Connect Wallet"
   */
  label?: string;
  /**
   * Full custom render using the render-prop pattern.
   * When provided, `className`, `style`, and `label` are ignored.
   *
   * @example
   * <ConnectButton>
   *   {({ isConnected, address, connect, disconnect }) =>
   *     isConnected
   *       ? <button onClick={disconnect}>{address?.slice(0,6)}…</button>
   *       : <button onClick={connect}>Sign in</button>
   *   }
   * </ConnectButton>
   */
  children?: (props: ConnectRenderProps) => React.ReactNode;
}

// ─── Default button styles ────────────────────────────────────────────────────

const BTN_DISCONNECTED: React.CSSProperties = {
  display:        'inline-flex',
  alignItems:     'center',
  justifyContent: 'center',
  gap:            8,
  padding:        '10px 20px',
  borderRadius:   12,
  border:         'none',
  cursor:         'pointer',
  fontFamily:     'inherit',
  fontSize:       14,
  fontWeight:     600,
  letterSpacing:  '0.01em',
  backgroundColor: '#6d28d9',
  color:           '#ffffff',
  transition:     'opacity 0.15s',
  whiteSpace:     'nowrap',
};

const BTN_CONNECTED: React.CSSProperties = {
  display:        'inline-flex',
  alignItems:     'center',
  justifyContent: 'center',
  gap:            8,
  padding:        '9px 16px',
  borderRadius:   12,
  cursor:         'pointer',
  fontFamily:     'inherit',
  fontSize:       14,
  fontWeight:     500,
  backgroundColor: 'rgba(255,255,255,0.06)',
  color:           '#ffffff',
  border:          '1px solid rgba(255,255,255,0.12)',
  transition:     'background 0.15s',
  whiteSpace:     'nowrap',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function shortAddress(addr: Address): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function ConnectedDot() {
  return (
    <span style={{
      width:           8,
      height:          8,
      borderRadius:    '50%',
      backgroundColor: '#22c55e',
      display:         'inline-block',
      flexShrink:      0,
    }} />
  );
}

function ChevronDown({ open }: { open: boolean }) {
  return (
    <svg
      width="10" height="10" viewBox="0 0 10 10" fill="none"
      style={{ opacity: 0.5, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
    >
      <path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ─── ConnectButton ────────────────────────────────────────────────────────────

/**
 * Built-in connect / account button.
 *
 * - **Disconnected** → shows label → clicks open `<ConnectModal>`
 *   - Lets user pick Browser Wallet (injected) or WalletConnect (QR)
 * - **Connected** → shows short address → clicks open `<AccountModal>` popup
 *   - Shows active chain logo, address (copy), native balance, disconnect
 *
 * Requires `<AwarizonProvider>` in the tree. If `walletConnectProjectId` is not
 * set on the SDK, the WalletConnect option is hidden automatically.
 *
 * @example — zero config
 * ```tsx
 * <ConnectButton />
 * ```
 *
 * @example — Tailwind styling
 * ```tsx
 * <ConnectButton className="rounded-full bg-indigo-600 px-5 py-2 text-white text-sm font-medium" />
 * ```
 *
 * @example — render prop (full control)
 * ```tsx
 * <ConnectButton>
 *   {({ isConnected, address, connect, disconnect }) =>
 *     isConnected
 *       ? <button onClick={disconnect}>{address?.slice(0,6)}…</button>
 *       : <button onClick={connect}>Connect Wallet</button>
 *   }
 * </ConnectButton>
 * ```
 */
const BTN_MISMATCH: React.CSSProperties = {
  display:        'inline-flex',
  alignItems:     'center',
  justifyContent: 'center',
  gap:            6,
  padding:        '9px 16px',
  borderRadius:   12,
  cursor:         'pointer',
  fontFamily:     'inherit',
  fontSize:       13,
  fontWeight:     600,
  backgroundColor: 'rgba(234,179,8,0.12)',
  color:           '#facc15',
  border:          '1px solid rgba(234,179,8,0.3)',
  transition:     'background 0.15s',
  whiteSpace:     'nowrap',
};

export function ConnectButton({
  className,
  style,
  label = 'Connect Wallet',
  children,
}: ConnectButtonProps): React.ReactElement {
  const awarizon = useSDK();
  const { address, isConnected, isLoading, connectorInfo, disconnect, chainId, switchChain, isSwitching } = useWallet();

  const [showConnect, setShowConnect] = useState(false);
  const [showAccount, setShowAccount] = useState(false);

  // Auto-close ConnectModal once the wallet connects
  useEffect(() => {
    if (isConnected && showConnect) {
      setShowConnect(false);
    }
  }, [isConnected, showConnect]);

  const openConnect   = useCallback(() => { setShowConnect(true);  setShowAccount(false); }, []);
  const closeConnect  = useCallback(() => setShowConnect(false), []);
  const toggleAccount = useCallback(() => setShowAccount(v => !v), []);
  const closeAccount  = useCallback(() => setShowAccount(false), []);

  const handleDisconnect = useCallback(() => {
    disconnect();
    setShowAccount(false);
  }, [disconnect]);

  // ── Render prop ────────────────────────────────────────────────────────────
  if (children) {
    return (
      <>
        {children({
          isConnected,
          isConnecting:  isLoading,
          address,
          connectorName: connectorInfo?.name,
          connect:       openConnect,
          disconnect,
        })}
        {showConnect && <ConnectModal onClose={closeConnect} />}
      </>
    );
  }

  // ── Default render ─────────────────────────────────────────────────────────
  const hasCustomStyle = !!(className || style);

  const btnStyle: React.CSSProperties = hasCustomStyle
    ? (style ?? {})
    : isConnected
      ? BTN_CONNECTED
      : BTN_DISCONNECTED;

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>

      <button
        type="button"
        className={className}
        style={btnStyle}
        onClick={isConnected ? toggleAccount : openConnect}
        disabled={isLoading}
        aria-expanded={showAccount}
      >
        {isConnected && !hasCustomStyle && <ConnectedDot />}

        {isConnected
          ? shortAddress(address!)
          : isLoading
            ? 'Connecting…'
            : label}

        {isConnected && !hasCustomStyle && <ChevronDown open={showAccount} />}
      </button>

      {/* Mini account popup */}
      {showAccount && isConnected && address && (
        <AccountModal
          address={address}
          chainId={chainId}
          onClose={closeAccount}
          onDisconnect={handleDisconnect}
        />
      )}

      {/* Full-screen connect modal */}
      {showConnect && <ConnectModal onClose={closeConnect} />}

    </div>
  );
}
