// ─── @awarizon/auth — AwarizonAuth class ─────────────────────────────────────

import { SiweMessage } from './message';
import { verifySiweSignature } from './verify';
import { generateNonce } from './nonce';
import { SiweNoWalletError } from './errors';
import type {
  AwarizonAuthConfig,
  SiweVerifyOptions,
  SiweSession,
  SignInResult,
} from './types';

/**
 * Minimal SDK surface required by AwarizonAuth.
 * Structurally compatible with AwarizonWeb3 — no import needed.
 */
interface SdkLike {
  wallet: { address(): string };
  chain:  { id: number };
  signMessage(message: string): Promise<`0x${string}`>;
}

/**
 * High-level SIWE authentication class.
 *
 * Wraps the low-level `SiweMessage` / `verifySiweSignature` utilities with a
 * simple two-step flow:
 *   1. `signIn({ nonce })` — builds the EIP-4361 message and signs it via the
 *      connected wallet. Call on the client.
 *   2. `verify({ message, signature, nonce })` — verifies the signature and
 *      returns a `SiweSession`. Safe to call on client OR server.
 *
 * @example
 * ```ts
 * // Client-side
 * const auth = new AwarizonAuth(awarizon, {
 *   domain:    "myapp.com",
 *   uri:       "https://myapp.com",
 *   statement: "Sign in to MyApp",
 * })
 *
 * // Step 1 — get nonce from server, sign the SIWE message
 * const nonce = await fetch("/api/auth/nonce").then(r => r.text())
 * const { message, signature } = await auth.signIn({ nonce })
 *
 * // Step 2 — send to server for verification
 * await fetch("/api/auth/verify", {
 *   method: "POST",
 *   headers: { "Content-Type": "application/json" },
 *   body: JSON.stringify({ message, signature }),
 * })
 *
 * // --- Server-side (Next.js, Express, etc.) ---
 * const session = await auth.verify({ message, signature, nonce: storedNonce })
 * // session.address is the verified wallet address
 * ```
 */
export class AwarizonAuth {
  private readonly sdk:    SdkLike;
  private readonly config: Required<Omit<AwarizonAuthConfig, 'statement'>> & { statement?: string };

  constructor(sdk: SdkLike, config: AwarizonAuthConfig) {
    this.sdk    = sdk;
    this.config = {
      domain:    config.domain,
      uri:       config.uri,
      statement: config.statement,
      expiresIn: config.expiresIn ?? 3600,
    };
  }

  /**
   * Generate a random nonce for a SIWE message.
   * Prefer fetching nonces from your server in production.
   */
  generateNonce(): string {
    return generateNonce();
  }

  /**
   * Build a SIWE message and prompt the connected wallet to sign it.
   * Call this on the **client** after the user has connected their wallet.
   *
   * @param options.nonce      - A random nonce. Generate server-side in production.
   * @param options.statement  - Overrides the config-level statement for this sign-in.
   * @param options.expiresIn  - Overrides the config-level expiresIn (seconds).
   *
   * @throws {SiweNoWalletError} if no wallet is connected
   *
   * @returns `{ message, signature }` — send this pair to your server for verification
   */
  async signIn(options: {
    nonce: string;
    statement?: string;
    expiresIn?: number;
  }): Promise<SignInResult> {
    let address: string;
    try {
      address = this.sdk.wallet.address();
    } catch {
      throw new SiweNoWalletError();
    }

    const chainId   = this.sdk.chain.id;
    const expiresIn = options.expiresIn ?? this.config.expiresIn;
    const issuedAt  = new Date();

    const expirationTime =
      expiresIn > 0
        ? new Date(issuedAt.getTime() + expiresIn * 1_000).toISOString()
        : undefined;

    const msg = new SiweMessage({
      domain:         this.config.domain,
      address,
      statement:      options.statement ?? this.config.statement,
      uri:            this.config.uri,
      version:        '1',
      chainId,
      nonce:          options.nonce,
      issuedAt:       issuedAt.toISOString(),
      expirationTime,
    });

    const message   = msg.prepare();
    const signature = await this.sdk.signMessage(message);

    return { message, signature };
  }

  /**
   * Verify a SIWE message + signature and return a session object.
   * Works on both **client and server** — call it wherever makes sense for
   * your architecture (usually your server).
   *
   * @throws {SiweParseError}           malformed message
   * @throws {SiweVerificationError}    signature / address mismatch
   * @throws {SiweExpiredError}         session has expired
   * @throws {SiweDomainMismatchError}  domain doesn't match
   * @throws {SiweNonceMismatchError}   nonce doesn't match
   */
  async verify(params: {
    message:   string;
    signature: `0x${string}`;
    /** Nonce you generated server-side. Compared to the nonce in the message. */
    nonce?:    string;
    options?:  Omit<SiweVerifyOptions, 'domain' | 'nonce'>;
  }): Promise<SiweSession> {
    const result = await verifySiweSignature({
      message:   params.message,
      signature: params.signature,
      options:   {
        domain: this.config.domain,
        nonce:  params.nonce,
        ...params.options,
      },
    });

    return {
      address:   result.address,
      chainId:   result.chainId,
      issuedAt:  result.issuedAt,
      expiresAt: result.expiresAt,
      message:   params.message,
      signature: params.signature,
    };
  }

  /** Returns `true` if the session has not yet passed its expiry time */
  isValid(session: SiweSession): boolean {
    if (!session.expiresAt) return true;
    return new Date(session.expiresAt) > new Date();
  }

  /** Returns `true` if the session has passed its expiry time */
  isExpired(session: SiweSession): boolean {
    return !this.isValid(session);
  }
}
