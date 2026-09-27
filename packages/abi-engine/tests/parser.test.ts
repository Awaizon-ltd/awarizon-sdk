import { describe, it, expect } from 'vitest';
import { parseABI, generateMethodSignature, isWriteFunction, isPayableFunction } from '../src/parser';
import { InvalidABIError } from '../src/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ERC20_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'totalSupply',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'transfer',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'event',
    name: 'Transfer',
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'to', type: 'address', indexed: true },
      { name: 'value', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'Approval',
    inputs: [
      { name: 'owner', type: 'address', indexed: true },
      { name: 'spender', type: 'address', indexed: true },
      { name: 'value', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'constructor',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'name_', type: 'string' }],
  },
] as const;

const STAKING_ABI = [
  {
    type: 'function',
    name: 'stake',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'depositETH',
    stateMutability: 'payable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'getStaked',
    stateMutability: 'pure',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

// ─── parseABI ─────────────────────────────────────────────────────────────────

describe('parseABI', () => {
  it('classifies view functions as read', () => {
    const parsed = parseABI(ERC20_ABI as any);
    expect(parsed.readFunctions.map(f => f.name)).toContain('balanceOf');
    expect(parsed.readFunctions.map(f => f.name)).toContain('totalSupply');
  });

  it('classifies nonpayable functions as write', () => {
    const parsed = parseABI(ERC20_ABI as any);
    expect(parsed.writeFunctions.map(f => f.name)).toContain('transfer');
    expect(parsed.writeFunctions.map(f => f.name)).toContain('approve');
  });

  it('classifies pure functions as read', () => {
    const parsed = parseABI(STAKING_ABI as any);
    expect(parsed.readFunctions.map(f => f.name)).toContain('getStaked');
  });

  it('classifies payable functions in both writeFunctions and payableFunctions', () => {
    const parsed = parseABI(STAKING_ABI as any);
    expect(parsed.writeFunctions.map(f => f.name)).toContain('depositETH');
    expect(parsed.payableFunctions.map(f => f.name)).toContain('depositETH');
  });

  it('collects events', () => {
    const parsed = parseABI(ERC20_ABI as any);
    expect(parsed.events.map(e => e.name)).toEqual(['Transfer', 'Approval']);
  });

  it('captures the constructor', () => {
    const parsed = parseABI(ERC20_ABI as any);
    expect(parsed.constructor).toBeDefined();
    expect(parsed.constructor?.type).toBe('constructor');
  });

  it('throws InvalidABIError for non-array input', () => {
    expect(() => parseABI({} as any)).toThrow(InvalidABIError);
  });

  it('throws InvalidABIError for empty array', () => {
    expect(() => parseABI([] as any)).toThrow(InvalidABIError);
  });

  it('read functions are not in writeFunctions', () => {
    const parsed = parseABI(ERC20_ABI as any);
    const readNames = new Set(parsed.readFunctions.map(f => f.name));
    for (const fn of parsed.writeFunctions) {
      expect(readNames.has(fn.name)).toBe(false);
    }
  });
});

// ─── isWriteFunction / isPayableFunction ─────────────────────────────────────

describe('isWriteFunction', () => {
  it('returns true for nonpayable', () => {
    expect(isWriteFunction(ERC20_ABI[2] as any)).toBe(true);
  });

  it('returns false for view', () => {
    expect(isWriteFunction(ERC20_ABI[0] as any)).toBe(false);
  });
});

describe('isPayableFunction', () => {
  it('returns true for payable', () => {
    expect(isPayableFunction(STAKING_ABI[1] as any)).toBe(true);
  });

  it('returns false for nonpayable', () => {
    expect(isPayableFunction(STAKING_ABI[0] as any)).toBe(false);
  });
});

// ─── generateMethodSignature ──────────────────────────────────────────────────

describe('generateMethodSignature', () => {
  it('produces correct kind for view functions', () => {
    const sig = generateMethodSignature(ERC20_ABI[0] as any);
    expect(sig.kind).toBe('read');
    expect(sig.name).toBe('balanceOf');
  });

  it('produces correct kind for write functions', () => {
    const sig = generateMethodSignature(ERC20_ABI[2] as any);
    expect(sig.kind).toBe('write');
    expect(sig.name).toBe('transfer');
  });

  it('produces correct kind for payable functions', () => {
    const sig = generateMethodSignature(STAKING_ABI[1] as any);
    expect(sig.kind).toBe('payable');
  });

  it('maps parameter names correctly', () => {
    const sig = generateMethodSignature(ERC20_ABI[2] as any);
    expect(sig.params[0].name).toBe('to');
    expect(sig.params[1].name).toBe('amount');
  });

  it('falls back to arg0 when param has no name', () => {
    const fn = {
      type: 'function',
      name: 'noName',
      stateMutability: 'view',
      inputs: [{ name: '', type: 'uint256' }],
      outputs: [{ name: '', type: 'uint256' }],
    };
    const sig = generateMethodSignature(fn as any);
    expect(sig.params[0].name).toBe('arg0');
  });
});
