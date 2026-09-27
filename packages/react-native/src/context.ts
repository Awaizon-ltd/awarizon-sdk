import React, { createContext, useContext, type ReactNode } from 'react';
import type { AwarizonWeb3 } from '@awarizon/web3';

// ─── Context ──────────────────────────────────────────────────────────────────

export interface AwarizonContextValue {
  awarizon: AwarizonWeb3;
}

export const AwarizonContext = createContext<AwarizonContextValue | null>(null);

// ─── Hooks ────────────────────────────────────────────────────────────────────

/**
 * Access the AwarizonWeb3 SDK instance.
 * @throws if called outside <AwarizonProvider>.
 */
export function useAwarizon(): AwarizonContextValue {
  const ctx = useContext(AwarizonContext);
  if (!ctx || !ctx.awarizon) {
    throw new Error(
      '[awarizon/react-native] useAwarizon() must be used inside <AwarizonProvider>. ' +
      'Wrap your app root with <AwarizonProvider awarizon={sdk}>.',
    );
  }
  return ctx;
}

/** Shorthand for useAwarizon().awarizon */
export function useSDK(): AwarizonWeb3 {
  return useAwarizon().awarizon;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export interface AwarizonProviderProps {
  awarizon: AwarizonWeb3;
  children: ReactNode;
}

/**
 * Provides the Awarizon SDK to all child components.
 * Place at the root of your Expo / React Native app.
 *
 * @example
 * ```tsx
 * const sdk = new AwarizonWeb3({ chain: 'base', apiKey: process.env.EXPO_PUBLIC_AWARIZON_API_KEY! })
 *
 * export default function RootLayout() {
 *   return (
 *     <AwarizonProvider awarizon={sdk}>
 *       <Stack />
 *     </AwarizonProvider>
 *   )
 * }
 * ```
 */
export function AwarizonProvider({ awarizon, children }: AwarizonProviderProps): React.ReactElement {
  return React.createElement(
    AwarizonContext.Provider,
    { value: { awarizon } },
    children,
  );
}
