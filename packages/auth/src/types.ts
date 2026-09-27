// ─── @awarizon/auth — Types ───────────────────────────────────────────────────

/** Parameters for building a Sign-In with Ethereum (EIP-4361) message */
export interface SiweParams {
  /** Hostname from which the signing request is made, e.g. "myapp.com" */
  domain: string;
  /** Ethereum address performing the signing (0x-prefixed, EIP-55 checksum) */
  address: string;
  /** Human-readable purpose of the signing request */
  statement?: string;
  /** RFC 3986 URI referring to the resource that is the subject of the signing */
  uri: string;
  /** SIWE version. Always "1". */
  version?: string;
  /** EIP-155 chain ID to scope the session to */
  chainId: number;
  /** Random token used to prevent replay attacks. Generate server-side. */
  nonce: string;
  /** ISO 8601 datetime. Defaults to now. */
  issuedAt?: string;
  /** ISO 8601 datetime. Session is invalid after this time. */
  expirationTime?: string;
  /** ISO 8601 datetime. Session is not valid before this time. */
  notBefore?: string;
  /** System-specific identifier for the sign-in request */
  requestId?: string;
  /** List of resources the user consents to */
  resources?: string[];
}

/** Options passed to verifySiweSignature for additional validation */
export interface SiweVerifyOptions {
  /** If set, throws SiweDomainMismatchError when the message domain differs */
  domain?: string;
  /** If set, throws SiweNonceMismatchError when the message nonce differs */
  nonce?: string;
  /**
   * Reference time for expiry and notBefore checks.
   * Defaults to `new Date()` at the moment verify is called.
   */
  time?: Date;
}

/** Returned by verifySiweSignature on success */
export interface SiweVerifyResult {
  /** Cryptographically verified signer address (recovered from signature) */
  address: string;
  /** Chain ID from the message */
  chainId: number;
  /** ISO 8601 string: when the message was issued */
  issuedAt: string;
  /** ISO 8601 string: when the session expires, if set */
  expiresAt?: string;
  /** All parsed SIWE fields */
  data: SiweParams;
}

/** A verified SIWE session, ready to store in memory or a cookie */
export interface SiweSession {
  /** Verified Ethereum address */
  address: string;
  /** Chain ID the user signed on */
  chainId: number;
  /** ISO 8601 when the message was issued */
  issuedAt: string;
  /** ISO 8601 when the session expires, if set */
  expiresAt?: string;
  /** The raw EIP-4361 message that was signed (for audit / re-verification) */
  message: string;
  /** The hex signature produced by the wallet */
  signature: string;
  /**
   * Arbitrary data returned by your server's onVerify handler.
   * Use this to store JWTs, user IDs, roles, or any server-issued session data.
   * Undefined when verification was done locally (no onVerify provided).
   */
  serverData?: unknown;
}

/** Returned by AwarizonAuth.signIn() — send this pair to your server */
export interface SignInResult {
  /** EIP-4361 formatted message */
  message: string;
  /** Hex signature returned by the wallet */
  signature: `0x${string}`;
}

/** Configuration for the AwarizonAuth class */
export interface AwarizonAuthConfig {
  /** Your app's domain, e.g. "myapp.com". Embedded in every SIWE message. */
  domain: string;
  /** Full URI of the resource being requested, e.g. "https://myapp.com" */
  uri: string;
  /** Optional human-readable statement displayed to the user in their wallet */
  statement?: string;
  /**
   * How long (in seconds) signed sessions should be valid.
   * Set 0 to omit the expiry field.
   * @default 3600 (1 hour)
   */
  expiresIn?: number;
}
