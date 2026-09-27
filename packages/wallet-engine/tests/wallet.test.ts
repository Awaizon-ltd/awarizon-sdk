import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WalletEngine } from '../src/wallet';
import {
  WalletNotConnectedError,
  InvalidMnemonicError,
  InvalidPrivateKeyError,
} from '../src/errors';
import { mainnet } from 'viem/chains';
import { createPublicClient, http } from 'viem';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const TEST_MNEMONIC =
  'test test test test test test test test test test test junk';

const TEST_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

const TEST_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

function makeEngine() {
  const publicClient = createPublicClient({ chain: mainnet, transport: http() });
  return new WalletEngine({ chain: mainnet, publicClient });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('WalletEngine', () => {
  describe('initial state', () => {
    it('isConnected returns false with no wallet', () => {
      expect(makeEngine().isConnected()).toBe(false);
    });

    it('address() throws WalletNotConnectedError', () => {
      expect(() => makeEngine().address()).toThrow(WalletNotConnectedError);
    });

    it('getWalletClient() throws WalletNotConnectedError', () => {
      expect(() => makeEngine().getWalletClient()).toThrow(WalletNotConnectedError);
    });
  });

  describe('create()', () => {
    it('returns a valid address, 12-word mnemonic, and MetaMask-compatible derivation path', async () => {
      const engine = makeEngine();
      const wallet = await engine.create();

      expect(wallet.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
      expect(wallet.mnemonic.trim().split(/\s+/)).toHaveLength(12);
      expect(wallet.derivationPath).toBe("m/44'/60'/0'/0/0");
    });

    it('sets isConnected to true', async () => {
      const engine = makeEngine();
      await engine.create();
      expect(engine.isConnected()).toBe(true);
    });

    it('creates unique wallets on each call', async () => {
      const engine = makeEngine();
      const a = await engine.create();
      const b = await engine.create();
      expect(a.address).not.toBe(b.address);
      expect(a.mnemonic).not.toBe(b.mnemonic);
    });

    it('the returned address is deterministically derived from the mnemonic', async () => {
      const engine = makeEngine();
      const { address, mnemonic } = await engine.create();
      // Re-import with the same mnemonic and expect the same address
      const reimported = await engine.importMnemonic(mnemonic, 0);
      expect(reimported.address.toLowerCase()).toBe(address.toLowerCase());
    });
  });

  describe('importMnemonic()', () => {
    it('derives the correct address from the Hardhat test mnemonic', async () => {
      const engine = makeEngine();
      const wallet = await engine.importMnemonic(TEST_MNEMONIC);

      expect(wallet.address.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
      expect(wallet.mnemonic).toBe(TEST_MNEMONIC);
    });

    it('throws InvalidMnemonicError for empty string', async () => {
      await expect(makeEngine().importMnemonic('')).rejects.toThrow(InvalidMnemonicError);
    });

    it('throws InvalidMnemonicError for garbage input', async () => {
      await expect(makeEngine().importMnemonic('not a real mnemonic phrase at all here')).rejects.toThrow(
        InvalidMnemonicError,
      );
    });

    it('sets isConnected after import', async () => {
      const engine = makeEngine();
      await engine.importMnemonic(TEST_MNEMONIC);
      expect(engine.isConnected()).toBe(true);
    });
  });

  describe('importPrivateKey()', () => {
    it('derives correct address from known private key', async () => {
      const engine = makeEngine();
      const wallet = await engine.importPrivateKey(TEST_PRIVATE_KEY);

      expect(wallet.address.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
    });

    it('throws InvalidPrivateKeyError for missing 0x prefix', async () => {
      await expect(makeEngine().importPrivateKey('ac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as any)).rejects.toThrow(
        InvalidPrivateKeyError,
      );
    });
  });

  describe('connectExternal()', () => {
    it('uses external wallet over internal', async () => {
      const engine = makeEngine();
      await engine.create();

      const externalAddress = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
      const fakeClient = {
        account: { address: externalAddress },
        chain: mainnet,
      } as any;

      engine.connectExternal(fakeClient);

      expect(engine.address().toLowerCase()).toBe(externalAddress.toLowerCase());
      expect(engine.hasExternalWallet()).toBe(true);
    });

    it('throws TypeError for non-object argument', () => {
      expect(() => makeEngine().connectExternal(null as any)).toThrow(TypeError);
    });
  });

  describe('disconnect()', () => {
    it('clears all wallet state', async () => {
      const engine = makeEngine();
      await engine.create();
      engine.disconnect();
      expect(engine.isConnected()).toBe(false);
    });
  });

  describe('disconnectExternal()', () => {
    it('falls back to internal wallet after external disconnect', async () => {
      const engine = makeEngine();
      const internal = await engine.create();
      const internalAddr = internal.address;

      engine.connectExternal({ account: { address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' } } as any);
      engine.disconnectExternal();

      expect(engine.address().toLowerCase()).toBe(internalAddr.toLowerCase());
    });
  });
});
