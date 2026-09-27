// ─── @awarizon/auth — Signature Verification ─────────────────────────────────

import { recoverMessageAddress } from 'viem';
import type { Hex } from 'viem';
import { parseSiweMessage } from './message';
import {
  SiweVerificationError,
  SiweExpiredError,
  SiweDomainMismatchError,
  SiweNonceMismatchError,
  SiweNotBeforeError,
} from './errors';
import type { SiweVerifyOptions, SiweVerifyResult } from './types';
import type { SiweMessage } from './message';

/**
 * Verify a SIWE message + signature pair.
 *
 * Works identically in browser, Node.js, Edge runtime, Deno, and Bun —
 * making it safe to call on your server after receiving the signed message
 * from the client.
 *
 * Checks performed (in order):
 * 1. Signature recovery — recovered address must match the claimed address
 * 2. `notBefore` — current time must be after this field if present
 * 3. `expirationTime` — current time must be before this field if present
 * 4. `domain` — must match `options.domain` if provided
 * 5. `nonce` — must match `options.nonce` if provided
 *
 * @throws {SiweParseError}           raw string is not a valid EIP-4361 message
 * @throws {SiweVerificationError}    recovered address doesn't match
 * @throws {SiweNotBeforeError}       session not yet valid
 * @throws {SiweExpiredError}         session has expired
 * @throws {SiweDomainMismatchError}  domain doesn't match expected
 * @throws {SiweNonceMismatchError}   nonce doesn't match expected
 *
 * @example — client-side (no server)
 * ```ts
 * const result = await verifySiweSignature({ message, signature })
 * console.log(result.address) // verified address
 * ```
 *
 * @example — server-side (Next.js API route)
 * ```ts
 * const result = await verifySiweSignature({
 *   message,
 *   signature,
 *   options: { domain: "myapp.com", nonce: req.session.nonce },
 * })
 * req.session.address = result.address
 * ```
 */
export async function verifySiweSignature(params: {
  /** The EIP-4361 message string or SiweMessage instance */
  message: string | SiweMessage;
  /** Hex signature returned by the wallet */
  signature: Hex;
  /** Optional additional validation constraints */
  options?: SiweVerifyOptions;
}): Promise<SiweVerifyResult> {
  const { message, signature, options = {} } = params;

  // Normalize to string
  const msgStr =
    typeof message === 'string'
      ? message
      : (message as { prepare(): string }).prepare();

  // Parse the message to extract all fields including the claimed address
  const fields = parseSiweMessage(msgStr);

  // Recover the actual signer from the signature
  let recovered: string;
  try {
    recovered = await recoverMessageAddress({
      message:   msgStr,
      signature,
    });
  } catch (err) {
    throw new SiweVerificationError(
      `Could not recover signer address: ${(err as Error).message}`,
    );
  }

  // Address match (case-insensitive, both are 0x-prefixed hex)
  if (recovered.toLowerCase() !== fields.address.toLowerCase()) {
    throw new SiweVerificationError(
      `Signature address mismatch. ` +
      `Message claims ${fields.address}, signature recovers to ${recovered}.`,
    );
  }

  const now = options.time ?? new Date();

  // Not-before check
  if (fields.notBefore && new Date(fields.notBefore) > now) {
    throw new SiweNotBeforeError(fields.notBefore);
  }

  // Expiry check
  if (fields.expirationTime && new Date(fields.expirationTime) <= now) {
    throw new SiweExpiredError(fields.expirationTime);
  }

  // Domain check
  if (options.domain && fields.domain !== options.domain) {
    throw new SiweDomainMismatchError(options.domain, fields.domain);
  }

  // Nonce check
  if (options.nonce && fields.nonce !== options.nonce) {
    throw new SiweNonceMismatchError(options.nonce, fields.nonce);
  }

  return {
    address:   recovered,
    chainId:   fields.chainId,
    issuedAt:  fields.issuedAt!,  // parseSiweMessage throws if absent
    expiresAt: fields.expirationTime,
    data:      fields,
  };
}
