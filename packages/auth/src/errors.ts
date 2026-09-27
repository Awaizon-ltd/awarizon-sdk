// ─── @awarizon/auth — Errors ──────────────────────────────────────────────────

/** Signature recovery failed or recovered address does not match */
export class SiweVerificationError extends Error {
  readonly code = 'SIWE_VERIFICATION_FAILED' as const;
  constructor(detail: string) {
    super(`[awarizon/auth] SIWE verification failed: ${detail}`);
    this.name = 'SiweVerificationError';
  }
}

/** The message's Expiration Time has passed */
export class SiweExpiredError extends Error {
  readonly code = 'SIWE_EXPIRED' as const;
  readonly expiredAt: string;
  constructor(expiredAt: string) {
    super(`[awarizon/auth] SIWE session expired at ${expiredAt}`);
    this.name = 'SiweExpiredError';
    this.expiredAt = expiredAt;
  }
}

/** The message domain does not match the expected domain */
export class SiweDomainMismatchError extends Error {
  readonly code = 'SIWE_DOMAIN_MISMATCH' as const;
  readonly expected: string;
  readonly got: string;
  constructor(expected: string, got: string) {
    super(
      `[awarizon/auth] Domain mismatch: expected "${expected}", got "${got}". ` +
      `Verify the message was created for this application.`,
    );
    this.name = 'SiweDomainMismatchError';
    this.expected = expected;
    this.got = got;
  }
}

/** The message nonce does not match the expected nonce */
export class SiweNonceMismatchError extends Error {
  readonly code = 'SIWE_NONCE_MISMATCH' as const;
  readonly expected: string;
  readonly got: string;
  constructor(expected: string, got: string) {
    super(
      `[awarizon/auth] Nonce mismatch: expected "${expected}", got "${got}". ` +
      `This may indicate a replay attack.`,
    );
    this.name = 'SiweNonceMismatchError';
    this.expected = expected;
    this.got = got;
  }
}

/** Current time is before the message's Not Before field */
export class SiweNotBeforeError extends Error {
  readonly code = 'SIWE_NOT_BEFORE' as const;
  readonly notBefore: string;
  constructor(notBefore: string) {
    super(`[awarizon/auth] SIWE message is not yet valid. Valid from: ${notBefore}`);
    this.name = 'SiweNotBeforeError';
    this.notBefore = notBefore;
  }
}

/** Raw SIWE message string could not be parsed */
export class SiweParseError extends Error {
  readonly code = 'SIWE_PARSE_ERROR' as const;
  constructor(detail: string) {
    super(`[awarizon/auth] Could not parse SIWE message: ${detail}`);
    this.name = 'SiweParseError';
  }
}

/** No wallet is connected — call wallet.create() or connect one first */
export class SiweNoWalletError extends Error {
  readonly code = 'SIWE_NO_WALLET' as const;
  constructor() {
    super(
      `[awarizon/auth] No wallet connected. ` +
      `Call wallet.create(), wallet.importMnemonic(), or connect an external wallet before signing in.`,
    );
    this.name = 'SiweNoWalletError';
  }
}
