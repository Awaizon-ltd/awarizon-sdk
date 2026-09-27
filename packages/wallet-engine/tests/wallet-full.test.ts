/**
 * Comprehensive WalletEngine simulation tests.
 * Covers every public method and edge case not addressed in wallet.test.ts.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WalletEngine } from '../src/wallet';
import {
  WalletNotConnectedError,
  InvalidMnemonicError,
  InvalidPrivateKeyError,
} from '../src/errors';
import { mainnet, polygon, base } from 'viem/chains';
import { createPublicClient, http } from 'viem';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const TEST_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as const;
const TEST_ADDRESS      = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const TEST_MNEMONIC     = 'test test test test test test test test test test test junk';
const EXTERNAL_ADDRESS  = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const MOCK_SIG          = '0xdeadbeef00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001' as const;

function makeEngine(chain = mainnet) {
  const publicClient = createPublicClient({ chain, transport: http() });
  return new WalletEngine({ chain, publicClient });
}

/** Minimal EIP-1193 provider mock */
function makeProvider(address = EXTERNAL_ADDRESS) {
  const listeners: Record<string, ((...a: unknown[]) => void)[]> = {};
  return {
    request: vi.fn(async ({ method }: { method: string }) => {
      if (method === 'eth_requestAccounts') return [address];
      if (method === 'eth_chainId') return '0x1';
      return null;
    }),
    on: vi.fn((event: string, handler: (...a: unknown[]) => void) => {
      (listeners[event] ??= []).push(handler);
    }),
    emit(event: string, ...args: unknown[]) {
      listeners[event]?.forEach(h => h(...args));
    },
  };
}

/** Minimal external WalletClient mock */
function makeExternalClient(
  address = EXTERNAL_ADDRESS,
  chainId = mainnet.id,
  overrides: Record<string, unknown> = {},
) {
  return {
    account:       { address },
    chain:         mainnet,
    getChainId:    vi.fn(async () => chainId),
    signMessage:   vi.fn(async () => MOCK_SIG),
    signTypedData: vi.fn(async () => MOCK_SIG),
    writeContract: vi.fn(),
    ...overrides,
  } as any;
}

// ─── getSigner / getChain / getPublicClient / hasInternalWallet ────────────────

describe('basic accessors', () => {
  it('getSigner() is an alias for getWalletClient()', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    expect(engine.getSigner()).toBe(engine.getWalletClient());
  });

  it('getChain() returns the configured chain', () => {
    const engine = makeEngine(polygon);
    expect(engine.getChain().id).toBe(polygon.id);
  });

  it('getPublicClient() returns the public client', () => {
    const engine = makeEngine();
    expect(engine.getPublicClient()).toBeDefined();
  });

  it('hasInternalWallet() is false with no wallet', () => {
    expect(makeEngine().hasInternalWallet()).toBe(false);
  });

  it('hasInternalWallet() is true after create()', async () => {
    const engine = makeEngine();
    await engine.create();
    expect(engine.hasInternalWallet()).toBe(true);
  });

  it('hasInternalWallet() is true after importPrivateKey()', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    expect(engine.hasInternalWallet()).toBe(true);
  });

  it('hasInternalWallet() is false after disconnect()', async () => {
    const engine = makeEngine();
    await engine.create();
    engine.disconnect();
    expect(engine.hasInternalWallet()).toBe(false);
  });
});

// ─── getConnectorInfo ─────────────────────────────────────────────────────────

describe('getConnectorInfo()', () => {
  it('returns type "none" when no wallet connected', () => {
    expect(makeEngine().getConnectorInfo().type).toBe('none');
  });

  it('returns type "internal" after create()', async () => {
    const engine = makeEngine();
    await engine.create();
    expect(engine.getConnectorInfo().type).toBe('internal');
  });

  it('returns type "internal" after importPrivateKey()', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    expect(engine.getConnectorInfo().type).toBe('internal');
  });

  it('returns type "external" after connectExternal()', () => {
    const engine = makeEngine();
    engine.connectExternal(makeExternalClient());
    expect(engine.getConnectorInfo().type).toBe('external');
  });

  it('includes name and icon metadata from connectExternal()', () => {
    const engine = makeEngine();
    engine.connectExternal(makeExternalClient(), { name: 'MetaMask', icon: 'https://metamask.io/icon.png' });
    const info = engine.getConnectorInfo();
    expect(info.name).toBe('MetaMask');
    expect(info.icon).toBe('https://metamask.io/icon.png');
  });

  it('reverts to "internal" after disconnectExternal()', async () => {
    const engine = makeEngine();
    await engine.create();
    engine.connectExternal(makeExternalClient());
    engine.disconnectExternal();
    expect(engine.getConnectorInfo().type).toBe('internal');
  });

  it('reverts to "none" after full disconnect()', async () => {
    const engine = makeEngine();
    await engine.create();
    engine.disconnect();
    expect(engine.getConnectorInfo().type).toBe('none');
  });
});

// ─── importMnemonic — address index (MetaMask-compatible) ────────────────────

describe('importMnemonic() — addressIndex (m/44\'/60\'/0\'/0/N)', () => {
  it('index 0 derives the canonical hardhat account 0 address (MetaMask Account 1)', async () => {
    const engine = makeEngine();
    const result = await engine.importMnemonic(TEST_MNEMONIC, 0);
    expect(result.address.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
    expect(result.derivationPath).toBe("m/44'/60'/0'/0/0");
  });

  it('index 1 derives MetaMask Account 2 address and correct path', async () => {
    const engine = makeEngine();
    const result = await engine.importMnemonic(TEST_MNEMONIC, 1);
    // Hardhat mnemonic account 1 (MetaMask "Account 2") address
    expect(result.address.toLowerCase()).toBe('0x70997970c51812dc3a010c7d01b50e0d17dc79c8');
    expect(result.derivationPath).toBe("m/44'/60'/0'/0/1");
  });

  it('different indices always derive different addresses', async () => {
    const engine = makeEngine();
    const a = await engine.importMnemonic(TEST_MNEMONIC, 0);
    const b = await engine.importMnemonic(TEST_MNEMONIC, 1);
    expect(a.address.toLowerCase()).not.toBe(b.address.toLowerCase());
  });
});

// ─── importPrivateKey — edge cases ────────────────────────────────────────────

describe('importPrivateKey() — edge cases', () => {
  it('throws InvalidPrivateKeyError for a null value', async () => {
    await expect((makeEngine() as any).importPrivateKey(null)).rejects.toThrow(InvalidPrivateKeyError);
  });

  it('throws InvalidPrivateKeyError for an all-zero key', async () => {
    await expect(
      makeEngine().importPrivateKey('0x0000000000000000000000000000000000000000000000000000000000000000'),
    ).rejects.toThrow(InvalidPrivateKeyError);
  });
});

// ─── signMessage ──────────────────────────────────────────────────────────────

describe('signMessage()', () => {
  it('throws WalletNotConnectedError when no wallet loaded', async () => {
    await expect(makeEngine().signMessage('hello')).rejects.toThrow(WalletNotConnectedError);
  });

  it('signs a plain text message with an internal wallet', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const sig = await engine.signMessage('Hello, Awarizon!');
    expect(sig).toMatch(/^0x[0-9a-fA-F]{130}$/);
  });

  it('signs raw bytes with an internal wallet', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const raw = new Uint8Array(32).fill(0xab);
    const sig = await engine.signMessage({ raw });
    expect(sig).toMatch(/^0x[0-9a-fA-F]{130}$/);
  });

  it('delegates to external wallet signMessage when external is connected', async () => {
    const engine = makeEngine();
    const ext = makeExternalClient();
    engine.connectExternal(ext);
    const sig = await engine.signMessage('external sign');
    expect(ext.signMessage).toHaveBeenCalled();
    expect(sig).toBe(MOCK_SIG);
  });

  it('external wallet takes priority over internal for signMessage', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const ext = makeExternalClient();
    engine.connectExternal(ext);
    await engine.signMessage('priority test');
    expect(ext.signMessage).toHaveBeenCalled();
  });

  it('falls back to internal wallet after disconnectExternal()', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const ext = makeExternalClient();
    engine.connectExternal(ext);
    engine.disconnectExternal();
    // Internal wallet signs — no mock, so the real viem signing runs
    const sig = await engine.signMessage('fallback sign');
    expect(sig).toMatch(/^0x[0-9a-fA-F]{130}$/);
    expect(ext.signMessage).not.toHaveBeenCalled();
  });
});

// ─── signTypedData ────────────────────────────────────────────────────────────

describe('signTypedData()', () => {
  const typedDataParams = {
    domain:      { name: 'Awarizon', version: '1', chainId: 1 },
    types:       { Transfer: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }] },
    primaryType: 'Transfer' as const,
    message:     { to: TEST_ADDRESS, amount: '1000000' },
  };

  it('throws WalletNotConnectedError when no wallet loaded', async () => {
    await expect(makeEngine().signTypedData(typedDataParams)).rejects.toThrow(WalletNotConnectedError);
  });

  it('signs EIP-712 data with an internal wallet', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const sig = await engine.signTypedData(typedDataParams);
    expect(sig).toMatch(/^0x[0-9a-fA-F]{130}$/);
  });

  it('delegates to external wallet signTypedData when external is connected', async () => {
    const engine = makeEngine();
    const ext = makeExternalClient();
    engine.connectExternal(ext);
    const sig = await engine.signTypedData(typedDataParams);
    expect(ext.signTypedData).toHaveBeenCalled();
    expect(sig).toBe(MOCK_SIG);
  });

  it('same message signed by internal wallet is deterministic', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const sig1 = await engine.signTypedData(typedDataParams);
    const sig2 = await engine.signTypedData(typedDataParams);
    expect(sig1).toBe(sig2);
  });
});

// ─── getChainId ───────────────────────────────────────────────────────────────

describe('getChainId()', () => {
  it('returns SDK-configured chain ID for internal wallet', async () => {
    const engine = makeEngine(polygon);
    await engine.create();
    const id = await engine.getChainId();
    expect(id).toBe(polygon.id);
  });

  it('returns SDK chain ID when no wallet is connected', async () => {
    const engine = makeEngine(mainnet);
    const id = await engine.getChainId();
    expect(id).toBe(mainnet.id);
  });

  it('queries external wallet for chain ID when external is connected', async () => {
    const engine = makeEngine(mainnet);
    const ext = makeExternalClient(EXTERNAL_ADDRESS, base.id);
    engine.connectExternal(ext);
    const id = await engine.getChainId();
    expect(id).toBe(base.id);
    expect(ext.getChainId).toHaveBeenCalled();
  });

  it('falls back to SDK chain ID if external getChainId() throws', async () => {
    const engine = makeEngine(mainnet);
    const ext = makeExternalClient(EXTERNAL_ADDRESS, mainnet.id, {
      getChainId: vi.fn().mockRejectedValue(new Error('provider error')),
    });
    engine.connectExternal(ext);
    const id = await engine.getChainId();
    expect(id).toBe(mainnet.id);
  });
});

// ─── isChainMismatch ─────────────────────────────────────────────────────────

describe('isChainMismatch()', () => {
  it('returns false when no external wallet (internal always follows SDK chain)', async () => {
    const engine = makeEngine(mainnet);
    await engine.create();
    expect(await engine.isChainMismatch()).toBe(false);
  });

  it('returns false when no wallet at all', async () => {
    expect(await makeEngine().isChainMismatch()).toBe(false);
  });

  it('returns false when external wallet is on the correct chain', async () => {
    const engine = makeEngine(mainnet);
    engine.connectExternal(makeExternalClient(EXTERNAL_ADDRESS, mainnet.id));
    expect(await engine.isChainMismatch()).toBe(false);
  });

  it('returns true when external wallet is on a different chain', async () => {
    const engine = makeEngine(mainnet);
    // External wallet reports polygon (137) but SDK is mainnet (1)
    engine.connectExternal(makeExternalClient(EXTERNAL_ADDRESS, polygon.id));
    expect(await engine.isChainMismatch()).toBe(true);
  });

  it('returns false after connectExternal resolves with matching chain', async () => {
    const engine = makeEngine(polygon);
    engine.connectExternal(makeExternalClient(EXTERNAL_ADDRESS, polygon.id));
    expect(await engine.isChainMismatch()).toBe(false);
  });
});

// ─── switchChain ─────────────────────────────────────────────────────────────

describe('switchChain()', () => {
  it('updates getChain() to the new chain', async () => {
    const engine = makeEngine(mainnet);
    await engine.switchChain(polygon);
    expect(engine.getChain().id).toBe(polygon.id);
  });

  it('updates getPublicClient() to the new chain', async () => {
    const engine = makeEngine(mainnet);
    const oldClient = engine.getPublicClient();
    await engine.switchChain(polygon);
    expect(engine.getPublicClient()).not.toBe(oldClient);
  });

  it('rebuilds internal wallet client on chain switch', async () => {
    const engine = makeEngine(mainnet);
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const oldSigner = engine.getWalletClient();
    await engine.switchChain(polygon);
    // New client is a different object (rebuilt)
    expect(engine.getWalletClient()).not.toBe(oldSigner);
  });

  it('preserves the wallet address after switchChain()', async () => {
    const engine = makeEngine(mainnet);
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    await engine.switchChain(polygon);
    expect(engine.address().toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
  });

  it('does not affect external wallet on switchChain()', async () => {
    const engine = makeEngine(mainnet);
    const ext = makeExternalClient(EXTERNAL_ADDRESS);
    engine.connectExternal(ext);
    await engine.switchChain(polygon);
    // External client still active and unchanged
    expect(engine.hasExternalWallet()).toBe(true);
    expect(engine.address().toLowerCase()).toBe(EXTERNAL_ADDRESS.toLowerCase());
  });

  it('getChainId() returns new chain ID for internal wallet after switch', async () => {
    const engine = makeEngine(mainnet);
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    await engine.switchChain(polygon);
    expect(await engine.getChainId()).toBe(polygon.id);
  });
});

// ─── onWalletChange ───────────────────────────────────────────────────────────

describe('onWalletChange()', () => {
  it('fires when create() is called', async () => {
    const engine = makeEngine();
    const cb = vi.fn();
    engine.onWalletChange(cb);
    await engine.create();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0].type).toBe('internal');
  });

  it('fires when importPrivateKey() is called', async () => {
    const engine = makeEngine();
    const cb = vi.fn();
    engine.onWalletChange(cb);
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    expect(cb).toHaveBeenCalledOnce();
    expect(cb.mock.calls[0][0].address?.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
  });

  it('fires when importMnemonic() is called', async () => {
    const engine = makeEngine();
    const cb = vi.fn();
    engine.onWalletChange(cb);
    await engine.importMnemonic(TEST_MNEMONIC);
    expect(cb).toHaveBeenCalledOnce();
  });

  it('fires when connectExternal() is called', () => {
    const engine = makeEngine();
    const cb = vi.fn();
    engine.onWalletChange(cb);
    engine.connectExternal(makeExternalClient());
    expect(cb).toHaveBeenCalledOnce();
    expect(cb.mock.calls[0][0].type).toBe('external');
  });

  it('fires when disconnect() is called', async () => {
    const engine = makeEngine();
    const cb = vi.fn();
    await engine.create();
    engine.onWalletChange(cb);
    engine.disconnect();
    expect(cb).toHaveBeenCalledOnce();
    expect(cb.mock.calls[0][0].address).toBeNull();
    expect(cb.mock.calls[0][0].type).toBe('none');
  });

  it('fires when disconnectExternal() is called', async () => {
    const engine = makeEngine();
    await engine.create();
    engine.connectExternal(makeExternalClient());
    const cb = vi.fn();
    engine.onWalletChange(cb);
    engine.disconnectExternal();
    expect(cb).toHaveBeenCalledOnce();
    // Falls back to internal — type should be 'internal'
    expect(cb.mock.calls[0][0].type).toBe('internal');
  });

  it('unsubscribe function stops future events', async () => {
    const engine = makeEngine();
    const cb = vi.fn();
    const unsub = engine.onWalletChange(cb);
    unsub();
    await engine.create();
    expect(cb).not.toHaveBeenCalled();
  });

  it('multiple listeners all receive the event', async () => {
    const engine = makeEngine();
    const cb1 = vi.fn();
    const cb2 = vi.fn();
    engine.onWalletChange(cb1);
    engine.onWalletChange(cb2);
    await engine.create();
    expect(cb1).toHaveBeenCalledOnce();
    expect(cb2).toHaveBeenCalledOnce();
  });

  it('a throwing listener does not prevent other listeners from running', async () => {
    const engine = makeEngine();
    const bad = vi.fn(() => { throw new Error('listener error'); });
    const good = vi.fn();
    engine.onWalletChange(bad);
    engine.onWalletChange(good);
    await engine.create();
    expect(good).toHaveBeenCalledOnce();
  });

  it('event payload includes connector name from connectExternal()', () => {
    const engine = makeEngine();
    const cb = vi.fn();
    engine.onWalletChange(cb);
    engine.connectExternal(makeExternalClient(), { name: 'MetaMask' });
    expect(cb.mock.calls[0][0].name).toBe('MetaMask');
  });
});

// ─── onChainChange ────────────────────────────────────────────────────────────

describe('onChainChange()', () => {
  it('fires when switchChain() is called', async () => {
    const engine = makeEngine(mainnet);
    const cb = vi.fn();
    engine.onChainChange(cb);
    await engine.switchChain(polygon);
    expect(cb).toHaveBeenCalledOnce();
    expect(cb.mock.calls[0][0].chainId).toBe(polygon.id);
    expect(cb.mock.calls[0][0].chain.id).toBe(polygon.id);
  });

  it('fires with the correct chain object', async () => {
    const engine = makeEngine(mainnet);
    const cb = vi.fn();
    engine.onChainChange(cb);
    await engine.switchChain(base);
    expect(cb.mock.calls[0][0].chain.name).toBe(base.name);
  });

  it('unsubscribe stops future chain-change events', async () => {
    const engine = makeEngine(mainnet);
    const cb = vi.fn();
    const unsub = engine.onChainChange(cb);
    unsub();
    await engine.switchChain(polygon);
    expect(cb).not.toHaveBeenCalled();
  });

  it('does NOT fire on wallet connect/disconnect — only chain events', async () => {
    const engine = makeEngine();
    const cb = vi.fn();
    engine.onChainChange(cb);
    await engine.create();
    engine.disconnect();
    expect(cb).not.toHaveBeenCalled();
  });
});

// ─── connectEIP1193 ───────────────────────────────────────────────────────────

describe('connectEIP1193()', () => {
  it('calls eth_requestAccounts and sets the returned address', async () => {
    const engine = makeEngine();
    const provider = makeProvider(EXTERNAL_ADDRESS);
    await engine.connectEIP1193(provider);
    expect(provider.request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
    expect(engine.address().toLowerCase()).toBe(EXTERNAL_ADDRESS.toLowerCase());
  });

  it('sets isConnected to true', async () => {
    const engine = makeEngine();
    await engine.connectEIP1193(makeProvider());
    expect(engine.isConnected()).toBe(true);
  });

  it('marks the connection as external', async () => {
    const engine = makeEngine();
    await engine.connectEIP1193(makeProvider());
    expect(engine.hasExternalWallet()).toBe(true);
  });

  it('sets connector name from info parameter', async () => {
    const engine = makeEngine();
    await engine.connectEIP1193(makeProvider(), { name: 'MetaMask' });
    expect(engine.getConnectorInfo().name).toBe('MetaMask');
  });

  it('throws WalletNotConnectedError when provider returns no accounts', async () => {
    const engine = makeEngine();
    const provider = {
      request: vi.fn(async () => []),
      on: vi.fn(),
    };
    await expect(engine.connectEIP1193(provider as any)).rejects.toThrow(WalletNotConnectedError);
  });

  it('registers accountsChanged listener on provider', async () => {
    const engine = makeEngine();
    const provider = makeProvider();
    await engine.connectEIP1193(provider);
    expect(provider.on).toHaveBeenCalledWith('accountsChanged', expect.any(Function));
  });

  it('registers chainChanged listener on provider', async () => {
    const engine = makeEngine();
    const provider = makeProvider();
    await engine.connectEIP1193(provider);
    expect(provider.on).toHaveBeenCalledWith('chainChanged', expect.any(Function));
  });

  it('registers disconnect listener on provider', async () => {
    const engine = makeEngine();
    const provider = makeProvider();
    await engine.connectEIP1193(provider);
    expect(provider.on).toHaveBeenCalledWith('disconnect', expect.any(Function));
  });

  it('accountsChanged with a new address updates the active address', async () => {
    const engine = makeEngine();
    const provider = makeProvider(EXTERNAL_ADDRESS);
    await engine.connectEIP1193(provider);

    const newAddr = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
    provider.emit('accountsChanged', [newAddr]);

    expect(engine.address().toLowerCase()).toBe(newAddr.toLowerCase());
  });

  it('accountsChanged with empty array disconnects the external wallet', async () => {
    const engine = makeEngine();
    const provider = makeProvider();
    await engine.connectEIP1193(provider);
    provider.emit('accountsChanged', []);
    expect(engine.hasExternalWallet()).toBe(false);
  });

  it('disconnect event disconnects the external wallet', async () => {
    const engine = makeEngine();
    const provider = makeProvider();
    await engine.connectEIP1193(provider);
    provider.emit('disconnect');
    expect(engine.hasExternalWallet()).toBe(false);
  });

  it('chainChanged event fires onChainChange listeners', async () => {
    const engine = makeEngine();
    const provider = makeProvider();
    await engine.connectEIP1193(provider);
    const cb = vi.fn();
    engine.onChainChange(cb);
    provider.emit('chainChanged', '0x89');  // polygon chain ID in hex
    expect(cb).toHaveBeenCalledOnce();
  });
});

// ─── Priority — external over internal ───────────────────────────────────────

describe('external vs internal priority', () => {
  it('address() returns external address when both wallets are loaded', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    engine.connectExternal(makeExternalClient(EXTERNAL_ADDRESS));
    expect(engine.address().toLowerCase()).toBe(EXTERNAL_ADDRESS.toLowerCase());
  });

  it('getWalletClient() returns external client when both are loaded', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    const ext = makeExternalClient();
    engine.connectExternal(ext);
    expect(engine.getWalletClient()).toBe(ext);
  });

  it('after disconnectExternal(), internal wallet becomes active', async () => {
    const engine = makeEngine();
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    engine.connectExternal(makeExternalClient(EXTERNAL_ADDRESS));
    engine.disconnectExternal();
    expect(engine.address().toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
  });
});

// ─── Custom getTransport ─────────────────────────────────────────────────────

describe('getTransport config option', () => {
  it('uses the provided getTransport factory when building internal client', async () => {
    const getTransport = vi.fn(() => http());
    const publicClient = createPublicClient({ chain: mainnet, transport: http() });
    const engine = new WalletEngine({ chain: mainnet, publicClient, getTransport });
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    expect(getTransport).toHaveBeenCalledWith(mainnet);
  });

  it('uses getTransport factory when rebuilding client after switchChain()', async () => {
    const getTransport = vi.fn(() => http());
    const publicClient = createPublicClient({ chain: mainnet, transport: http() });
    const engine = new WalletEngine({ chain: mainnet, publicClient, getTransport });
    await engine.importPrivateKey(TEST_PRIVATE_KEY);
    getTransport.mockClear();
    await engine.switchChain(polygon);
    // Called once for publicClient rebuild, once for internal wallet client rebuild
    expect(getTransport).toHaveBeenCalledWith(polygon);
  });
});
