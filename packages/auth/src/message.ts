// ─── @awarizon/auth — EIP-4361 Message Builder & Parser ──────────────────────

import type { SiweParams } from './types';
import { SiweParseError } from './errors';

/**
 * Builds and parses EIP-4361 Sign-In with Ethereum messages.
 *
 * @example
 * const msg = new SiweMessage({
 *   domain:  "myapp.com",
 *   address: "0x...",
 *   uri:     "https://myapp.com",
 *   chainId: 8453,
 *   nonce:   generateNonce(),
 *   statement: "Sign in to MyApp",
 * })
 * const text = msg.prepare()  // EIP-4361 formatted string — pass to signMessage()
 */
export class SiweMessage {
  readonly domain: string;
  readonly address: string;
  readonly statement: string | undefined;
  readonly uri: string;
  readonly version: string;
  readonly chainId: number;
  readonly nonce: string;
  readonly issuedAt: string;
  readonly expirationTime: string | undefined;
  readonly notBefore: string | undefined;
  readonly requestId: string | undefined;
  readonly resources: readonly string[] | undefined;

  constructor(params: SiweParams) {
    this.domain        = params.domain;
    this.address       = params.address;
    this.statement     = params.statement;
    this.uri           = params.uri;
    this.version       = params.version ?? '1';
    this.chainId       = params.chainId;
    this.nonce         = params.nonce;
    this.issuedAt      = params.issuedAt ?? new Date().toISOString();
    this.expirationTime = params.expirationTime;
    this.notBefore     = params.notBefore;
    this.requestId     = params.requestId;
    this.resources     = params.resources;
  }

  /**
   * Format as an EIP-4361 compliant string.
   * Pass the returned string directly to `wallet.signMessage()` or `awarizon.signMessage()`.
   */
  prepare(): string {
    // Header block
    let msg = `${this.domain} wants you to sign in with your Ethereum account:\n`;
    msg += `${this.address}\n`;
    msg += `\n`;

    // Optional statement — followed by an extra blank line per spec
    if (this.statement) {
      msg += `${this.statement}\n`;
      msg += `\n`;
    }

    // Required fields
    msg += `URI: ${this.uri}\n`;
    msg += `Version: ${this.version}\n`;
    msg += `Chain ID: ${this.chainId}\n`;
    msg += `Nonce: ${this.nonce}\n`;
    msg += `Issued At: ${this.issuedAt}`;

    // Optional fields
    if (this.expirationTime) msg += `\nExpiration Time: ${this.expirationTime}`;
    if (this.notBefore)      msg += `\nNot Before: ${this.notBefore}`;
    if (this.requestId)      msg += `\nRequest ID: ${this.requestId}`;

    if (this.resources && this.resources.length > 0) {
      msg += `\nResources:\n${this.resources.map(r => `- ${r}`).join('\n')}`;
    }

    return msg;
  }

  /** Alias of prepare() */
  toMessage(): string {
    return this.prepare();
  }

  /** Serialize back to a plain params object */
  toParams(): SiweParams {
    return {
      domain:         this.domain,
      address:        this.address,
      statement:      this.statement,
      uri:            this.uri,
      version:        this.version,
      chainId:        this.chainId,
      nonce:          this.nonce,
      issuedAt:       this.issuedAt,
      expirationTime: this.expirationTime,
      notBefore:      this.notBefore,
      requestId:      this.requestId,
      resources:      this.resources ? [...this.resources] : undefined,
    };
  }
}

/**
 * Parse a raw EIP-4361 message string back into a SiweParams object.
 * Useful on the server when you receive the signed message from the client.
 *
 * @throws {SiweParseError} if the string is not a valid EIP-4361 message
 */
export function parseSiweMessage(raw: string): SiweParams {
  const lines = raw.split('\n');
  let i = 0;

  // Line 0: "${domain} wants you to sign in with your Ethereum account:"
  const headerMatch = lines[i++]?.match(/^(.+) wants you to sign in with your Ethereum account:$/);
  if (!headerMatch) {
    throw new SiweParseError('Missing or malformed header line');
  }
  const domain = headerMatch[1];

  // Line 1: Ethereum address
  const address = lines[i++]?.trim();
  if (!address?.match(/^0x[0-9a-fA-F]{40}$/)) {
    throw new SiweParseError(`Invalid Ethereum address on line 2: "${address}"`);
  }

  // Line 2: blank
  i++; // skip blank line

  // Optional statement (not blank and not a known key)
  let statement: string | undefined;
  if (i < lines.length && lines[i] !== '' && !lines[i].startsWith('URI:')) {
    statement = lines[i++];
    i++; // skip blank line after statement
  }

  // Key-value fields + Resources block
  const fields: Record<string, string> = {};
  const resources: string[] = [];
  let inResources = false;

  while (i < lines.length) {
    const line = lines[i++];

    if (line === 'Resources:') {
      inResources = true;
      continue;
    }

    if (inResources) {
      if (line.startsWith('- ')) resources.push(line.slice(2));
      continue;
    }

    const colon = line.indexOf(': ');
    if (colon !== -1) {
      fields[line.slice(0, colon)] = line.slice(colon + 2);
    }
  }

  // Required field validation
  for (const key of ['URI', 'Version', 'Nonce', 'Issued At'] as const) {
    if (!fields[key]) throw new SiweParseError(`Missing required field: "${key}"`);
  }

  const chainId = parseInt(fields['Chain ID'] ?? '', 10);
  if (isNaN(chainId)) throw new SiweParseError('Missing or invalid "Chain ID" field');

  return {
    domain,
    address,
    statement,
    uri:            fields['URI'],
    version:        fields['Version'],
    chainId,
    nonce:          fields['Nonce'],
    issuedAt:       fields['Issued At'],
    expirationTime: fields['Expiration Time'],
    notBefore:      fields['Not Before'],
    requestId:      fields['Request ID'],
    resources:      resources.length > 0 ? resources : undefined,
  };
}
