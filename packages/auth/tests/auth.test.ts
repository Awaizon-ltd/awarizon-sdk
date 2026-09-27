import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock viem's recoverMessageAddress before any imports use it
vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return { ...actual, recoverMessageAddress: vi.fn() };
});

import { recoverMessageAddress } from 'viem';
import { generateNonce }                    from '../src/nonce';
import { SiweMessage, parseSiweMessage }   from '../src/message';
import { verifySiweSignature }             from '../src/verify';
import { AwarizonAuth }                    from '../src/auth';
import {
  SiweVerificationError,
  SiweExpiredError,
  SiweDomainMismatchError,
  SiweNonceMismatchError,
  SiweNotBeforeError,
  SiweParseError,
  SiweNoWalletError,
} from '../src/errors';
import type { SiweSession } from '../src/types';

// ─── Shared fixtures ──────────────────────────────────────────────────────────

const WALLET_ADDR = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as `0x${string}`;
const FAKE_SIG    = '0xdeadbeefcafe0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001b' as `0x${string}`;

const BASE_PARAMS = {
  domain:   'myapp.com',
  address:  WALLET_ADDR,
  uri:      'https://myapp.com',
  chainId:  1,
  nonce:    'testnonce123',
  issuedAt: '2024-01-01T00:00:00.000Z',
};

const mockRecover = vi.mocked(recoverMessageAddress);

function makeSdk(address: string = WALLET_ADDR, chainId = 1) {
  return {
    wallet:      { address: vi.fn(() => address) },
    chain:       { id: chainId },
    signMessage: vi.fn(async (_msg: string) => FAKE_SIG),
  };
}

// ─── Error classes ────────────────────────────────────────────────────────────

describe('Error classes', () => {
  it('SiweVerificationError has correct shape', () => {
    const err = new SiweVerificationError('bad sig');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweVerificationError');
    expect(err.code).toBe('SIWE_VERIFICATION_FAILED');
    expect(err.message).toContain('bad sig');
    expect(err.message).toContain('[awarizon/auth]');
  });

  it('SiweExpiredError stores expiredAt', () => {
    const ts  = '2024-01-01T00:00:00.000Z';
    const err = new SiweExpiredError(ts);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweExpiredError');
    expect(err.code).toBe('SIWE_EXPIRED');
    expect(err.expiredAt).toBe(ts);
    expect(err.message).toContain(ts);
  });

  it('SiweDomainMismatchError stores expected and got', () => {
    const err = new SiweDomainMismatchError('myapp.com', 'evilapp.com');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweDomainMismatchError');
    expect(err.code).toBe('SIWE_DOMAIN_MISMATCH');
    expect(err.expected).toBe('myapp.com');
    expect(err.got).toBe('evilapp.com');
    expect(err.message).toContain('"myapp.com"');
    expect(err.message).toContain('"evilapp.com"');
  });

  it('SiweNonceMismatchError stores expected and got', () => {
    const err = new SiweNonceMismatchError('serverNonce', 'msgNonce');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweNonceMismatchError');
    expect(err.code).toBe('SIWE_NONCE_MISMATCH');
    expect(err.expected).toBe('serverNonce');
    expect(err.got).toBe('msgNonce');
    expect(err.message).toContain('"serverNonce"');
    expect(err.message).toContain('"msgNonce"');
  });

  it('SiweNotBeforeError stores notBefore', () => {
    const ts  = '2025-12-31T00:00:00.000Z';
    const err = new SiweNotBeforeError(ts);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweNotBeforeError');
    expect(err.code).toBe('SIWE_NOT_BEFORE');
    expect(err.notBefore).toBe(ts);
    expect(err.message).toContain(ts);
  });

  it('SiweParseError has correct shape', () => {
    const err = new SiweParseError('missing field');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweParseError');
    expect(err.code).toBe('SIWE_PARSE_ERROR');
    expect(err.message).toContain('missing field');
  });

  it('SiweNoWalletError has correct shape', () => {
    const err = new SiweNoWalletError();
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('SiweNoWalletError');
    expect(err.code).toBe('SIWE_NO_WALLET');
    expect(err.message).toContain('No wallet connected');
  });
});

// ─── generateNonce ────────────────────────────────────────────────────────────

describe('generateNonce', () => {
  it('returns a 32-character string (16 bytes hex)', () => {
    expect(generateNonce()).toHaveLength(32);
  });

  it('contains only lowercase hex characters', () => {
    expect(generateNonce()).toMatch(/^[0-9a-f]{32}$/);
  });

  it('produces different values on successive calls', () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
  });
});

// ─── SiweMessage ─────────────────────────────────────────────────────────────

describe('SiweMessage', () => {
  describe('constructor', () => {
    it('assigns required fields', () => {
      const msg = new SiweMessage(BASE_PARAMS);
      expect(msg.domain).toBe('myapp.com');
      expect(msg.address).toBe(WALLET_ADDR);
      expect(msg.uri).toBe('https://myapp.com');
      expect(msg.chainId).toBe(1);
      expect(msg.nonce).toBe('testnonce123');
    });

    it('defaults version to "1"', () => {
      expect(new SiweMessage(BASE_PARAMS).version).toBe('1');
    });

    it('accepts a custom version', () => {
      expect(new SiweMessage({ ...BASE_PARAMS, version: '2' }).version).toBe('2');
    });

    it('defaults issuedAt to current time when omitted', () => {
      const before = new Date().toISOString();
      const msg    = new SiweMessage({ ...BASE_PARAMS, issuedAt: undefined });
      const after  = new Date().toISOString();
      expect(msg.issuedAt >= before).toBe(true);
      expect(msg.issuedAt <= after).toBe(true);
    });

    it('uses provided issuedAt', () => {
      expect(new SiweMessage(BASE_PARAMS).issuedAt).toBe('2024-01-01T00:00:00.000Z');
    });

    it('optional fields are undefined when not provided', () => {
      const msg = new SiweMessage(BASE_PARAMS);
      expect(msg.statement).toBeUndefined();
      expect(msg.expirationTime).toBeUndefined();
      expect(msg.notBefore).toBeUndefined();
      expect(msg.requestId).toBeUndefined();
      expect(msg.resources).toBeUndefined();
    });

    it('assigns all optional fields when provided', () => {
      const msg = new SiweMessage({
        ...BASE_PARAMS,
        statement:      'Sign in to MyApp',
        expirationTime: '2025-01-01T00:00:00.000Z',
        notBefore:      '2024-06-01T00:00:00.000Z',
        requestId:      'req-001',
        resources:      ['https://api.myapp.com', 'https://cdn.myapp.com'],
      });
      expect(msg.statement).toBe('Sign in to MyApp');
      expect(msg.expirationTime).toBe('2025-01-01T00:00:00.000Z');
      expect(msg.notBefore).toBe('2024-06-01T00:00:00.000Z');
      expect(msg.requestId).toBe('req-001');
      expect(msg.resources).toEqual(['https://api.myapp.com', 'https://cdn.myapp.com']);
    });
  });

  describe('prepare()', () => {
    it('starts with the EIP-4361 domain header line', () => {
      const out = new SiweMessage(BASE_PARAMS).prepare();
      expect(out).toContain('myapp.com wants you to sign in with your Ethereum account:');
    });

    it('places address on the second line', () => {
      const lines = new SiweMessage(BASE_PARAMS).prepare().split('\n');
      expect(lines[1]).toBe(WALLET_ADDR);
    });

    it('includes all required key-value fields', () => {
      const out = new SiweMessage(BASE_PARAMS).prepare();
      expect(out).toContain('URI: https://myapp.com');
      expect(out).toContain('Version: 1');
      expect(out).toContain('Chain ID: 1');
      expect(out).toContain('Nonce: testnonce123');
      expect(out).toContain('Issued At: 2024-01-01T00:00:00.000Z');
    });

    it('omits statement block when statement is not provided', () => {
      const out = new SiweMessage(BASE_PARAMS).prepare();
      expect(out).not.toContain('Sign in');
    });

    it('includes statement followed by blank line when provided', () => {
      const out = new SiweMessage({ ...BASE_PARAMS, statement: 'Sign in to MyApp' }).prepare();
      expect(out).toContain('Sign in to MyApp\n\nURI:');
    });

    it('includes Expiration Time when provided', () => {
      const out = new SiweMessage({ ...BASE_PARAMS, expirationTime: '2025-01-01T00:00:00.000Z' }).prepare();
      expect(out).toContain('Expiration Time: 2025-01-01T00:00:00.000Z');
    });

    it('omits Expiration Time when not provided', () => {
      const out = new SiweMessage(BASE_PARAMS).prepare();
      expect(out).not.toContain('Expiration Time');
    });

    it('includes Not Before when provided', () => {
      const out = new SiweMessage({ ...BASE_PARAMS, notBefore: '2024-06-01T00:00:00.000Z' }).prepare();
      expect(out).toContain('Not Before: 2024-06-01T00:00:00.000Z');
    });

    it('includes Request ID when provided', () => {
      const out = new SiweMessage({ ...BASE_PARAMS, requestId: 'req-007' }).prepare();
      expect(out).toContain('Request ID: req-007');
    });

    it('includes Resources block with bullet lines', () => {
      const out = new SiweMessage({
        ...BASE_PARAMS,
        resources: ['https://api.myapp.com', 'https://cdn.myapp.com'],
      }).prepare();
      expect(out).toContain('Resources:\n- https://api.myapp.com\n- https://cdn.myapp.com');
    });

    it('omits Resources block when array is empty', () => {
      const out = new SiweMessage({ ...BASE_PARAMS, resources: [] }).prepare();
      expect(out).not.toContain('Resources:');
    });
  });

  describe('toMessage()', () => {
    it('is an alias of prepare()', () => {
      const msg = new SiweMessage(BASE_PARAMS);
      expect(msg.toMessage()).toBe(msg.prepare());
    });
  });

  describe('toParams()', () => {
    it('returns a plain params object matching the constructor input', () => {
      const params = new SiweMessage(BASE_PARAMS).toParams();
      expect(params.domain).toBe('myapp.com');
      expect(params.address).toBe(WALLET_ADDR);
      expect(params.uri).toBe('https://myapp.com');
      expect(params.chainId).toBe(1);
      expect(params.nonce).toBe('testnonce123');
      expect(params.version).toBe('1');
    });

    it('includes optional fields when set', () => {
      const params = new SiweMessage({
        ...BASE_PARAMS,
        statement:      'Hello',
        expirationTime: '2025-01-01T00:00:00.000Z',
        resources:      ['https://a.com'],
      }).toParams();
      expect(params.statement).toBe('Hello');
      expect(params.expirationTime).toBe('2025-01-01T00:00:00.000Z');
      expect(params.resources).toEqual(['https://a.com']);
    });

    it('returns a copy of resources (not the same reference)', () => {
      const resources = ['https://a.com'];
      const msg    = new SiweMessage({ ...BASE_PARAMS, resources });
      const params = msg.toParams();
      params.resources!.push('https://b.com');
      expect(resources).toHaveLength(1);
    });
  });
});

// ─── parseSiweMessage ─────────────────────────────────────────────────────────

describe('parseSiweMessage', () => {
  it('parses a basic message back to params', () => {
    const raw    = new SiweMessage(BASE_PARAMS).prepare();
    const parsed = parseSiweMessage(raw);
    expect(parsed.domain).toBe('myapp.com');
    expect(parsed.address).toBe(WALLET_ADDR);
    expect(parsed.uri).toBe('https://myapp.com');
    expect(parsed.chainId).toBe(1);
    expect(parsed.nonce).toBe('testnonce123');
    expect(parsed.issuedAt).toBe('2024-01-01T00:00:00.000Z');
  });

  it('round-trips a message with statement', () => {
    const params = { ...BASE_PARAMS, statement: 'Welcome to MyApp' };
    const parsed = parseSiweMessage(new SiweMessage(params).prepare());
    expect(parsed.statement).toBe('Welcome to MyApp');
  });

  it('round-trips expirationTime', () => {
    const params = { ...BASE_PARAMS, expirationTime: '2025-01-01T00:00:00.000Z' };
    const parsed = parseSiweMessage(new SiweMessage(params).prepare());
    expect(parsed.expirationTime).toBe('2025-01-01T00:00:00.000Z');
  });

  it('round-trips notBefore', () => {
    const params = { ...BASE_PARAMS, notBefore: '2024-06-01T00:00:00.000Z' };
    const parsed = parseSiweMessage(new SiweMessage(params).prepare());
    expect(parsed.notBefore).toBe('2024-06-01T00:00:00.000Z');
  });

  it('round-trips requestId', () => {
    const params = { ...BASE_PARAMS, requestId: 'req-42' };
    const parsed = parseSiweMessage(new SiweMessage(params).prepare());
    expect(parsed.requestId).toBe('req-42');
  });

  it('round-trips resources array', () => {
    const params = { ...BASE_PARAMS, resources: ['https://a.com', 'https://b.com'] };
    const parsed = parseSiweMessage(new SiweMessage(params).prepare());
    expect(parsed.resources).toEqual(['https://a.com', 'https://b.com']);
  });

  it('returns undefined resources when none in message', () => {
    const parsed = parseSiweMessage(new SiweMessage(BASE_PARAMS).prepare());
    expect(parsed.resources).toBeUndefined();
  });

  it('throws SiweParseError on malformed header line', () => {
    expect(() => parseSiweMessage('not a valid header\n0x1234567890123456789012345678901234567890\n\nURI: x\nVersion: 1\nChain ID: 1\nNonce: n\nIssued At: t'))
      .toThrow(SiweParseError);
  });

  it('throws SiweParseError on invalid Ethereum address', () => {
    const bad = 'myapp.com wants you to sign in with your Ethereum account:\nnotanaddress\n\nURI: https://x\nVersion: 1\nChain ID: 1\nNonce: n\nIssued At: t';
    expect(() => parseSiweMessage(bad)).toThrow(SiweParseError);
  });

  it('throws SiweParseError when URI field is missing', () => {
    const msg = new SiweMessage(BASE_PARAMS).prepare().replace('URI: https://myapp.com\n', '');
    expect(() => parseSiweMessage(msg)).toThrow(SiweParseError);
  });

  it('throws SiweParseError when Nonce field is missing', () => {
    const msg = new SiweMessage(BASE_PARAMS).prepare().replace(`Nonce: ${BASE_PARAMS.nonce}\n`, '');
    expect(() => parseSiweMessage(msg)).toThrow(SiweParseError);
  });

  it('throws SiweParseError when Chain ID is invalid', () => {
    const msg = new SiweMessage(BASE_PARAMS).prepare().replace('Chain ID: 1', 'Chain ID: abc');
    expect(() => parseSiweMessage(msg)).toThrow(SiweParseError);
  });

  it('throws SiweParseError when Issued At is missing', () => {
    const msg = new SiweMessage(BASE_PARAMS).prepare().replace(`Issued At: ${BASE_PARAMS.issuedAt}`, '');
    expect(() => parseSiweMessage(msg)).toThrow(SiweParseError);
  });
});

// ─── verifySiweSignature ──────────────────────────────────────────────────────

describe('verifySiweSignature', () => {
  const VALID_MSG = new SiweMessage(BASE_PARAMS).prepare();

  beforeEach(() => { mockRecover.mockReset(); });

  it('returns SiweVerifyResult on happy path', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const result = await verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG });
    expect(result.address).toBe(WALLET_ADDR);
    expect(result.chainId).toBe(1);
    expect(result.issuedAt).toBe('2024-01-01T00:00:00.000Z');
    expect(result.expiresAt).toBeUndefined();
    expect(result.data.nonce).toBe('testnonce123');
  });

  it('accepts a SiweMessage instance instead of a string', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const msgInstance = new SiweMessage(BASE_PARAMS);
    const result = await verifySiweSignature({ message: msgInstance, signature: FAKE_SIG });
    expect(result.address).toBe(WALLET_ADDR);
  });

  it('returns expiresAt when expirationTime is in the message', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const future  = new Date(Date.now() + 3_600_000).toISOString();
    const withExp = new SiweMessage({ ...BASE_PARAMS, expirationTime: future }).prepare();
    const result  = await verifySiweSignature({ message: withExp, signature: FAKE_SIG });
    expect(result.expiresAt).toBe(future);
  });

  it('throws SiweVerificationError when recoverMessageAddress throws', async () => {
    mockRecover.mockRejectedValue(new Error('bad signature bytes'));
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG }),
    ).rejects.toThrow(SiweVerificationError);
  });

  it('throws SiweVerificationError when recovered address does not match message address', async () => {
    mockRecover.mockResolvedValue('0x0000000000000000000000000000000000000001' as `0x${string}`);
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG }),
    ).rejects.toThrow(SiweVerificationError);
  });

  it('throws SiweNotBeforeError when notBefore is in the future', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const msg    = new SiweMessage({ ...BASE_PARAMS, notBefore: future }).prepare();
    await expect(
      verifySiweSignature({ message: msg, signature: FAKE_SIG }),
    ).rejects.toThrow(SiweNotBeforeError);
  });

  it('does NOT throw SiweNotBeforeError when notBefore is in the past', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const past = new Date(Date.now() - 1_000).toISOString();
    const msg  = new SiweMessage({ ...BASE_PARAMS, notBefore: past }).prepare();
    await expect(
      verifySiweSignature({ message: msg, signature: FAKE_SIG }),
    ).resolves.toBeDefined();
  });

  it('throws SiweExpiredError when expirationTime has passed', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const past = new Date(Date.now() - 1_000).toISOString();
    const msg  = new SiweMessage({ ...BASE_PARAMS, expirationTime: past }).prepare();
    await expect(
      verifySiweSignature({ message: msg, signature: FAKE_SIG }),
    ).rejects.toThrow(SiweExpiredError);
  });

  it('does NOT throw SiweExpiredError when expirationTime is in the future', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const msg    = new SiweMessage({ ...BASE_PARAMS, expirationTime: future }).prepare();
    await expect(
      verifySiweSignature({ message: msg, signature: FAKE_SIG }),
    ).resolves.toBeDefined();
  });

  it('throws SiweDomainMismatchError when options.domain differs', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG, options: { domain: 'other.com' } }),
    ).rejects.toThrow(SiweDomainMismatchError);
  });

  it('does NOT throw SiweDomainMismatchError when options.domain matches', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG, options: { domain: 'myapp.com' } }),
    ).resolves.toBeDefined();
  });

  it('throws SiweNonceMismatchError when options.nonce differs', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG, options: { nonce: 'wrongnonce' } }),
    ).rejects.toThrow(SiweNonceMismatchError);
  });

  it('does NOT throw SiweNonceMismatchError when options.nonce matches', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG, options: { nonce: 'testnonce123' } }),
    ).resolves.toBeDefined();
  });

  it('uses options.time for expiry checks instead of new Date()', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    // An "expired" message relative to wall clock
    const past = new Date(Date.now() - 10_000).toISOString();
    const msg  = new SiweMessage({ ...BASE_PARAMS, expirationTime: past }).prepare();
    // But we supply a reference time even further in the past — so it's not expired yet
    const olderTime = new Date(Date.now() - 60_000);
    await expect(
      verifySiweSignature({ message: msg, signature: FAKE_SIG, options: { time: olderTime } }),
    ).resolves.toBeDefined();
  });

  it('domain and nonce checks are skipped when options are not provided', async () => {
    mockRecover.mockResolvedValue(WALLET_ADDR);
    // No domain or nonce in options — should not throw even though we could mismatch
    await expect(
      verifySiweSignature({ message: VALID_MSG, signature: FAKE_SIG }),
    ).resolves.toBeDefined();
  });
});

// ─── AwarizonAuth ─────────────────────────────────────────────────────────────

describe('AwarizonAuth', () => {
  const VALID_MSG = new SiweMessage(BASE_PARAMS).prepare();

  beforeEach(() => { mockRecover.mockReset(); });

  describe('generateNonce()', () => {
    it('returns a 32-char hex string', () => {
      const auth = new AwarizonAuth(makeSdk(), { domain: 'myapp.com', uri: 'https://myapp.com' });
      expect(auth.generateNonce()).toMatch(/^[0-9a-f]{32}$/);
    });
  });

  describe('signIn()', () => {
    it('throws SiweNoWalletError when wallet.address() throws', async () => {
      const sdk  = makeSdk();
      sdk.wallet.address.mockImplementation(() => { throw new Error('no wallet'); });
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      await expect(auth.signIn({ nonce: 'n' })).rejects.toThrow(SiweNoWalletError);
    });

    it('returns { message, signature } pair', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const result = await auth.signIn({ nonce: 'testnonce' });
      expect(typeof result.message).toBe('string');
      expect(result.signature).toBe(FAKE_SIG);
    });

    it('message contains config domain', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const { message } = await auth.signIn({ nonce: 'n' });
      expect(message).toContain('myapp.com wants you to sign in with your Ethereum account:');
    });

    it('message contains the wallet address', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const { message } = await auth.signIn({ nonce: 'n' });
      const parsed = parseSiweMessage(message);
      expect(parsed.address).toBe(WALLET_ADDR);
    });

    it('message contains the chain id from sdk.chain', async () => {
      const sdk  = makeSdk(WALLET_ADDR, 8453);
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const { message } = await auth.signIn({ nonce: 'n' });
      const parsed = parseSiweMessage(message);
      expect(parsed.chainId).toBe(8453);
    });

    it('message contains the provided nonce', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const { message } = await auth.signIn({ nonce: 'unique-nonce-42' });
      const parsed = parseSiweMessage(message);
      expect(parsed.nonce).toBe('unique-nonce-42');
    });

    it('sets expirationTime when expiresIn > 0 (default 3600)', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const { message } = await auth.signIn({ nonce: 'n' });
      const parsed = parseSiweMessage(message);
      expect(parsed.expirationTime).toBeDefined();
      const expiry = new Date(parsed.expirationTime!);
      expect(expiry.getTime()).toBeGreaterThan(Date.now());
      expect(expiry.getTime()).toBeLessThan(Date.now() + 3_610_000);
    });

    it('omits expirationTime when config expiresIn is 0', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com', expiresIn: 0 });
      const { message } = await auth.signIn({ nonce: 'n' });
      const parsed = parseSiweMessage(message);
      expect(parsed.expirationTime).toBeUndefined();
    });

    it('per-call expiresIn override is respected', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com', expiresIn: 0 });
      // Config says 0 but per-call overrides to 60s
      const { message } = await auth.signIn({ nonce: 'n', expiresIn: 60 });
      const parsed = parseSiweMessage(message);
      expect(parsed.expirationTime).toBeDefined();
      const expiry = new Date(parsed.expirationTime!);
      expect(expiry.getTime()).toBeLessThan(Date.now() + 65_000);
    });

    it('per-call expiresIn = 0 overrides non-zero config', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com', expiresIn: 3600 });
      const { message } = await auth.signIn({ nonce: 'n', expiresIn: 0 });
      const parsed = parseSiweMessage(message);
      expect(parsed.expirationTime).toBeUndefined();
    });

    it('includes config-level statement when no per-call override', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com', statement: 'Config statement' });
      const { message } = await auth.signIn({ nonce: 'n' });
      const parsed = parseSiweMessage(message);
      expect(parsed.statement).toBe('Config statement');
    });

    it('per-call statement overrides config statement', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com', statement: 'Config statement' });
      const { message } = await auth.signIn({ nonce: 'n', statement: 'Per-call statement' });
      const parsed = parseSiweMessage(message);
      expect(parsed.statement).toBe('Per-call statement');
    });

    it('passes the formatted message to sdk.signMessage', async () => {
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      await auth.signIn({ nonce: 'n' });
      expect(sdk.signMessage).toHaveBeenCalledWith(expect.stringContaining('myapp.com wants you to sign in'));
    });
  });

  describe('verify()', () => {
    it('returns a SiweSession with address, chainId, message, signature', async () => {
      mockRecover.mockResolvedValue(WALLET_ADDR);
      const sdk  = makeSdk();
      const auth = new AwarizonAuth(sdk, { domain: 'myapp.com', uri: 'https://myapp.com' });
      const session = await auth.verify({ message: VALID_MSG, signature: FAKE_SIG });
      expect(session.address).toBe(WALLET_ADDR);
      expect(session.chainId).toBe(1);
      expect(session.message).toBe(VALID_MSG);
      expect(session.signature).toBe(FAKE_SIG);
      expect(session.issuedAt).toBe('2024-01-01T00:00:00.000Z');
    });

    it('forwards config domain to verifySiweSignature (domain mismatch throws)', async () => {
      mockRecover.mockResolvedValue(WALLET_ADDR);
      // Auth configured with different domain than message
      const auth = new AwarizonAuth(makeSdk(), { domain: 'other.com', uri: 'https://other.com' });
      await expect(
        auth.verify({ message: VALID_MSG, signature: FAKE_SIG }),
      ).rejects.toThrow(SiweDomainMismatchError);
    });

    it('forwards nonce to verifySiweSignature (nonce mismatch throws)', async () => {
      mockRecover.mockResolvedValue(WALLET_ADDR);
      const auth = new AwarizonAuth(makeSdk(), { domain: 'myapp.com', uri: 'https://myapp.com' });
      await expect(
        auth.verify({ message: VALID_MSG, signature: FAKE_SIG, nonce: 'wrongnonce' }),
      ).rejects.toThrow(SiweNonceMismatchError);
    });

    it('sets expiresAt from the message expirationTime', async () => {
      mockRecover.mockResolvedValue(WALLET_ADDR);
      const future  = new Date(Date.now() + 3_600_000).toISOString();
      const withExp = new SiweMessage({ ...BASE_PARAMS, expirationTime: future }).prepare();
      const auth    = new AwarizonAuth(makeSdk(), { domain: 'myapp.com', uri: 'https://myapp.com' });
      const session = await auth.verify({ message: withExp, signature: FAKE_SIG });
      expect(session.expiresAt).toBe(future);
    });
  });

  describe('isValid() / isExpired()', () => {
    const auth = new AwarizonAuth(makeSdk(), { domain: 'myapp.com', uri: 'https://myapp.com' });

    const base: SiweSession = {
      address:   WALLET_ADDR,
      chainId:   1,
      issuedAt:  '2024-01-01T00:00:00.000Z',
      message:   VALID_MSG,
      signature: FAKE_SIG,
    };

    it('isValid() returns true when expiresAt is undefined', () => {
      expect(auth.isValid({ ...base, expiresAt: undefined })).toBe(true);
    });

    it('isValid() returns true when expiresAt is in the future', () => {
      const future = new Date(Date.now() + 3_600_000).toISOString();
      expect(auth.isValid({ ...base, expiresAt: future })).toBe(true);
    });

    it('isValid() returns false when expiresAt has passed', () => {
      const past = new Date(Date.now() - 1_000).toISOString();
      expect(auth.isValid({ ...base, expiresAt: past })).toBe(false);
    });

    it('isExpired() returns false when session has no expiry', () => {
      expect(auth.isExpired({ ...base, expiresAt: undefined })).toBe(false);
    });

    it('isExpired() returns false when expiresAt is in the future', () => {
      const future = new Date(Date.now() + 3_600_000).toISOString();
      expect(auth.isExpired({ ...base, expiresAt: future })).toBe(false);
    });

    it('isExpired() returns true when expiresAt has passed', () => {
      const past = new Date(Date.now() - 1_000).toISOString();
      expect(auth.isExpired({ ...base, expiresAt: past })).toBe(true);
    });
  });
});
