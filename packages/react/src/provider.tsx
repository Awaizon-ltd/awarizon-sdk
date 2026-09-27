import React, { type ReactNode, useRef, useMemo, useEffect } from 'react';
import { AwarizonWeb3 } from '@awarizon/web3';
import { AwarizonContext } from './context';
import { tryRestoreSession } from './sessionRestore';

// ─── Props ────────────────────────────────────────────────────────────────────

interface PropsWithInstance {
  /** Pre-configured SDK instance (traditional setup). */
  awarizon: AwarizonWeb3;
  apiKey?: never;
  chain?: never;
  chains?: never;
  walletConnectProjectId?: never;
  rpcUrl?: never;
  /** Auto-reconnect to the last used injected wallet on page load. @default true */
  persistSession?: boolean;
  children: ReactNode;
}

interface PropsInline {
  awarizon?: never;
  /** API key — creates the SDK instance internally. No separate instantiation needed. */
  apiKey: string;
  /** Default chain (single-chain mode). */
  chain?: string;
  /** Supported chains (multichain mode — first is default). */
  chains?: string[];
  walletConnectProjectId?: string;
  rpcUrl?: string;
  /** Auto-reconnect to the last used injected wallet on page load. @default true */
  persistSession?: boolean;
  children: ReactNode;
}

export type AwarizonProviderProps = PropsWithInstance | PropsInline;

// ─── Provider ─────────────────────────────────────────────────────────────────

/**
 * Provides the Awarizon SDK to all child components via React context.
 *
 * **Inline mode** — no separate SDK instantiation required:
 * ```tsx
 * <AwarizonProvider apiKey="awz_live_..." chain="base">
 *   <App />
 * </AwarizonProvider>
 * ```
 *
 * **Instance mode** — traditional setup:
 * ```tsx
 * const awarizon = new AwarizonWeb3({ chain: "base", apiKey: "awz_live_..." })
 * <AwarizonProvider awarizon={awarizon}>
 *   <App />
 * </AwarizonProvider>
 * ```
 */
export function AwarizonProvider(props: AwarizonProviderProps): React.ReactElement {
  // When using inline props, create the SDK instance once and hold it in a ref
  // so it survives re-renders without being reconstructed.
  const inlineRef = useRef<AwarizonWeb3 | null>(null);

  const inlineApiKey = (props as PropsInline).apiKey;

  const sdk = useMemo<AwarizonWeb3 | null>(() => {
    if (props.awarizon) return props.awarizon;

    // `awarizon` was falsy and there's no apiKey to fall back to — this isn't
    // inline mode, it's the common `awarizon={sdk ?? undefined}` mistake of
    // rendering before an async-loaded SDK is ready. Leave the context value
    // falsy so useAwarizon()/useSDK() throw their own clear error, instead of
    // AwarizonWeb3's constructor throwing ApiKeyRequiredError first.
    if (!inlineApiKey) return null;

    // Inline mode — create once
    if (!inlineRef.current) {
      const { apiKey, chain, chains, walletConnectProjectId, rpcUrl } = props as PropsInline;
      inlineRef.current = new AwarizonWeb3({
        apiKey,
        ...(chains && chains.length > 0 ? { chains } : { chain: chain ?? 'ethereum' }),
        walletConnectProjectId,
        rpcUrl,
      });
    }
    return inlineRef.current;
  // Intentionally only react to identity — inline props don't change after mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.awarizon, inlineApiKey]);

  // Silently restore the last injected wallet session on mount
  const persistSession = props.persistSession ?? true;
  useEffect(() => {
    if (persistSession && sdk) tryRestoreSession(sdk).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sdk]);

  return React.createElement(
    // `sdk` is deliberately nullable here — useAwarizon()/useSDK() guard
    // against a falsy `ctx.awarizon` at read time and throw their own error.
    AwarizonContext.Provider,
    { value: { awarizon: sdk as AwarizonWeb3 } },
    props.children,
  );
}
