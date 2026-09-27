import { createContext, useContext } from 'react';
import type { AwarizonWeb3 } from '@awarizon/web3';

// ─── Context value ────────────────────────────────────────────────────────────

export interface AwarizonContextValue {
  awarizon: AwarizonWeb3;
}

// ─── Context ──────────────────────────────────────────────────────────────────

export const AwarizonContext = createContext<AwarizonContextValue | null>(null);
AwarizonContext.displayName = 'AwarizonContext';

// ─── useAwarizon ──────────────────────────────────────────────────────────────

/**
 * Access the AwarizonWeb3 SDK instance from any component inside
 * `<AwarizonProvider>`.
 *
 * @throws if called outside of an `<AwarizonProvider>`.
 */
export function useAwarizon(): AwarizonContextValue {
  const ctx = useContext(AwarizonContext);
  if (!ctx || !ctx.awarizon) {
    throw new Error(
      '[awarizon/react] useAwarizon() must be used inside <AwarizonProvider>. ' +
      'Wrap your app with <AwarizonProvider awarizon={awarizon}>.',
    );
  }
  return ctx;
}

/**
 * Access the SDK instance directly.
 * Shorthand for `useAwarizon().awarizon`.
 */
export function useSDK(): AwarizonWeb3 {
  return useAwarizon().awarizon;
}
