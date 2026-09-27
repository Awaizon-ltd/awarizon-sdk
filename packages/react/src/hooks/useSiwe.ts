// ─── @awarizon/react — useSiwe ────────────────────────────────────────────────

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import type { Hex } from 'viem';
import { AwarizonAuth } from '@awarizon/auth';
import type { SiweSession } from '@awarizon/auth';
import { useSDK } from '../context';

// ─── Options ──────────────────────────────────────────────────────────────────

export interface UseSiweOptions {
  /**
   * Your app's domain, e.g. "myapp.com".
   * Embedded in the SIWE message and validated on verify.
   */
  domain: string;
  /**
   * Full URI of the resource, e.g. "https://myapp.com/dashboard".
   */
  uri: string;
  /**
   * Human-readable statement displayed to the user inside their wallet.
   * @example "Sign in to MyApp to access your dashboard."
   */
  statement?: string;
  /**
   * Session validity in seconds. 0 = no expiry field.
   * @default 3600
   */
  expiresIn?: number;
  /**
   * Return a nonce before the user signs.
   * If omitted, a random nonce is generated locally.
   * Fetch server-side when you need replay protection (same signature reusable
   * if leaked) or when you want to tie the nonce to a server session.
   *
   * @example
   * getNonce: () => fetch("/api/auth/nonce").then(r => r.text())
   */
  getNonce?: () => Promise<string>;
  /**
   * Called after the wallet signs the SIWE message.
   * POST `{ message, signature }` to your server here. Your server should:
   *   1. Retrieve the stored nonce for this session
   *   2. Call `verifySiweSignature()` to confirm the signature
   *   3. Invalidate the nonce (one-time use)
   *   4. Return session data (address, expiry, JWT, etc.)
   *
   * Whatever you return is stored as `session.serverData` for your app to use.
   *
   * If omitted, the hook falls back to local (client-side) verification.
   * This is fine for demos but NOT recommended in production — without a server
   * the nonce cannot be stored and replay attacks are possible.
   *
   * @example
   * onVerify: async ({ message, signature }) => {
   *   const res = await fetch("/api/auth/verify", {
   *     method: "POST",
   *     headers: { "Content-Type": "application/json" },
   *     body: JSON.stringify({ message, signature }),
   *   })
   *   if (!res.ok) throw new Error("Server rejected the signature")
   *   return res.json()  // returned value is available as session.serverData
   * }
   */
  onVerify?: (params: { message: string; signature: Hex }) => Promise<unknown> | unknown;
  /**
   * Called when the user signs out via `signOut()`.
   * Use this to clear the server-side session.
   *
   * @example
   * onSignOut: () => fetch("/api/auth/signout", { method: "POST" })
   */
  onSignOut?: () => Promise<void> | void;
}

// ─── Return type ──────────────────────────────────────────────────────────────

export interface UseSiweReturn {
  /** True after a successful signIn */
  isAuthenticated: boolean;
  /** Verified Ethereum address, or null if not signed in */
  address: string | null;
  /** Full SIWE session (address, chainId, issuedAt, expiresAt, message, signature) */
  session: SiweSession | null;
  /** True during signIn / signOut async operations */
  isLoading: boolean;
  /** Last error. Cleared on the next signIn attempt. */
  error: Error | null;
  /**
   * Trigger the full SIWE sign-in flow:
   * 1. Calls getNonce()
   * 2. Builds the EIP-4361 message and prompts the wallet to sign it
   * 3. Calls onVerify({ message, signature })
   * 4. Sets isAuthenticated = true and stores the session
   *
   * @throws if the wallet rejects the signature or onVerify throws
   */
  signIn: () => Promise<void>;
  /**
   * Clear the session and call onSignOut().
   * Does NOT disconnect the wallet — call awarizon.disconnectWallet() separately
   * if you also want to disconnect.
   */
  signOut: () => Promise<void>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Complete Sign-In with Ethereum (EIP-4361) authentication flow for React.
 *
 * Works with any connected wallet — MetaMask, WalletConnect, RainbowKit,
 * Coinbase Wallet, or the SDK's built-in wallet.
 *
 * @example — basic (client-only verification)
 * ```tsx
 * const { isAuthenticated, address, signIn, signOut } = useSiwe({
 *   domain: "myapp.com",
 *   uri:    "https://myapp.com",
 * })
 *
 * return isAuthenticated
 *   ? <button onClick={signOut}>Sign out ({address})</button>
 *   : <button onClick={signIn}>Sign in with Ethereum</button>
 * ```
 *
 * @example — production (server-side session)
 * ```tsx
 * const { isAuthenticated, signIn, signOut, isLoading, error } = useSiwe({
 *   domain:    "myapp.com",
 *   uri:       "https://myapp.com",
 *   statement: "Sign in to access your account.",
 *   getNonce:  () => fetch("/api/auth/nonce").then(r => r.text()),
 *   onVerify: async ({ message, signature }) => {
 *     const res = await fetch("/api/auth/verify", {
 *       method: "POST",
 *       headers: { "Content-Type": "application/json" },
 *       body: JSON.stringify({ message, signature }),
 *     })
 *     if (!res.ok) throw new Error("Verification failed")
 *   },
 *   onSignOut: () => fetch("/api/auth/signout", { method: "POST" }),
 * })
 * ```
 */
export function useSiwe(options: UseSiweOptions): UseSiweReturn {
  const awarizon = useSDK();

  const [session,   setSession]   = useState<SiweSession | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error,     setError]     = useState<Error | null>(null);

  // Stable refs for callbacks so signIn/signOut don't change identity
  // when the caller recreates the option objects on every render.
  const getNonceRef  = useRef(options.getNonce);
  const onVerifyRef  = useRef(options.onVerify);
  const onSignOutRef = useRef(options.onSignOut);
  useEffect(() => {
    getNonceRef.current  = options.getNonce;
    onVerifyRef.current  = options.onVerify;
    onSignOutRef.current = options.onSignOut;
  });

  // Memoize the AwarizonAuth instance — only recreates when domain/uri/config changes
  const auth = useMemo(
    () =>
      new AwarizonAuth(awarizon, {
        domain:    options.domain,
        uri:       options.uri,
        statement: options.statement,
        expiresIn: options.expiresIn,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [awarizon, options.domain, options.uri, options.statement, options.expiresIn],
  );

  const signIn = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(null);

    try {
      // 1. Obtain a nonce.
      const nonce = getNonceRef.current
        ? await getNonceRef.current()
        : auth.generateNonce();

      // 2. Build the EIP-4361 message and ask the wallet to sign it.
      const { message, signature } = await auth.signIn({ nonce });

      if (onVerifyRef.current) {
        // 3a. SERVER path ────────────────────────────────────────────────────────
        //     Your server verifies the signature, invalidates the nonce (one-time
        //     use), and returns session data (JWT, userId, roles, etc.).
        //     If this throws, the session is NOT set — user stays logged out.
        const serverData = await onVerifyRef.current({ message, signature });

        // Extract address/chainId/timestamps from the signed message locally.
        // The cryptographic check already happened on the server.
        const parsed = await auth.verify({ message, signature, nonce });
        setSession({ ...parsed, serverData: serverData ?? undefined });
      } else {
        // 3b. CLIENT-ONLY path ───────────────────────────────────────────────────
        //     verifySiweSignature uses elliptic curve math (recoverMessageAddress)
        //     to prove the private key signed this message — equally valid in the
        //     browser. No server needed for pure client-side dApps.
        //     Trade-off: session lives in React state (lost on refresh), and the
        //     same signed message could be reused if leaked. Add a backend when
        //     you need persistent sessions or replay protection.
        const verified = await auth.verify({ message, signature, nonce });
        setSession(verified);
      }
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      throw e;
    } finally {
      setIsLoading(false);
    }
  }, [auth]);

  const signOut = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(null);

    try {
      if (onSignOutRef.current) {
        await onSignOutRef.current();
      }
      setSession(null);
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      throw e;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    isAuthenticated: session !== null,
    address:         session?.address ?? null,
    session,
    isLoading,
    error,
    signIn,
    signOut,
  };
}
