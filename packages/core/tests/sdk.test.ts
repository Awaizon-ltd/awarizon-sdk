import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { AwarizonWeb3 } from '../src/sdk';
import { WalletNotConnectedError } from '@awarizon/wallet-engine';
import { ApiKeyRequiredError, InvalidApiKeyError } from '../src/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'transfer', stateMutability: 'nonpayable',
    inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }] },
  { type: 'function', name: 'totalSupply', stateMutability: 'view',
    inputs: [], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'event', name: 'Transfer',
    inputs: [{ name: 'from', type: 'address', indexed: true },
             { name: 'to', type: 'address', indexed: true },
             { name: 'value', type: 'uint256', indexed: false }] },
] as const;

const STAKING_ABI = [
  { type: 'function', name: 'stake', stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'claim', stateMutability: 'nonpayable', inputs: [], outputs: [] },
  { type: 'function', name: 'getStaked', stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'depositETH', stateMutability: 'payable', inputs: [], outputs: [] },
  { type: 'event', name: 'Staked',
    inputs: [{ name: 'user', type: 'address', indexed: true },
             { name: 'amount', type: 'uint256', indexed: false }] },
] as const;

const CONTRACT_ADDRESS = '0x0000000000000000000000000000000000000001' as const;
const TEST_MNEMONIC = 'test test test test test test test test test test test junk';
const TEST_PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as const;
const TEST_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const TEST_API_KEY = 'awz_live_test_0000000000000000000000000000000000000000';

// ─── Mock viem public client ──────────────────────────────────────────────────

vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return {
    ...actual,
    createPublicClient: vi.fn(() => ({
      readContract: vi.fn().mockResolvedValue(1000n),
      getBytecode: vi.fn().mockResolvedValue('0x1234'),
      simulateContract: vi.fn().mockResolvedValue({
        request: { functionName: 'transfer', args: [], address: CONTRACT_ADDRESS, abi: ERC20_ABI },
      }),
      waitForTransactionReceipt: vi.fn().mockResolvedValue({
        transactionHash: '0xdeadbeef', blockNumber: 1n, status: 'success',
      }),
      estimateContractGas: vi.fn().mockResolvedValue(21000n),
      getGasPrice: vi.fn().mockResolvedValue(1_000_000_000n),
      watchContractEvent: vi.fn().mockReturnValue(() => {}),
    })),
  };
});

// ─── Mock fetch (API key validation + telemetry) ──────────────────────────────

beforeAll(() => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ ok: true }),
  } as Response);
});

beforeEach(() => {
  vi.clearAllMocks();
  (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ ok: true }),
  } as Response);
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('AwarizonWeb3', () => {

  // ── API key enforcement ─────────────────────────────────────────────────────

  describe('api key', () => {
    it('throws ApiKeyRequiredError when apiKey is missing', () => {
      expect(() => new AwarizonWeb3({ chain: 'base' } as any)).toThrow(ApiKeyRequiredError);
    });

    it('throws ApiKeyRequiredError when apiKey is empty string', () => {
      expect(() => new AwarizonWeb3({ chain: 'base', apiKey: '' })).toThrow(ApiKeyRequiredError);
    });

    it('constructs successfully with a valid apiKey', () => {
      expect(() => new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY })).not.toThrow();
    });

    it('throws InvalidApiKeyError when validation returns 401', async () => {
      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Invalid or revoked API key.' }),
      } as Response);
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: 'awz_live_bad' });
      await expect(awarizon.wallet.create()).rejects.toThrow(InvalidApiKeyError);
    });
  });

  // ── Initialisation ──────────────────────────────────────────────────────────

  describe('initialization', () => {
    it('initializes with chain string', () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      expect(awarizon.chain.id).toBe(8453);
    });

    it('initializes with mainnet chain object', async () => {
      const { mainnet } = await import('viem/chains');
      const awarizon = new AwarizonWeb3({ chain: mainnet, apiKey: TEST_API_KEY });
      expect(awarizon.chain.id).toBe(1);
    });

    it('throws for unsupported chain string', () => {
      expect(() => new AwarizonWeb3({ chain: 'not-a-real-chain', apiKey: TEST_API_KEY })).toThrow();
    });

    it('isConnected is false by default', () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      expect(awarizon.isConnected).toBe(false);
    });

    it('connects signer from config', () => {
      const fakeSigner = { account: { address: TEST_ADDRESS } } as any;
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY, signer: fakeSigner });
      expect(awarizon.isConnected).toBe(true);
    });

    it('exposes chainId getter', () => {
      const awarizon = new AwarizonWeb3({ chain: 'mainnet', apiKey: TEST_API_KEY });
      expect(awarizon.chainId).toBe(1);
    });
  });

  // ── Wallet ──────────────────────────────────────────────────────────────────

  describe('wallet', () => {
    it('create() returns address and mnemonic', async () => {
      // CreatedWallet is { address, mnemonic, derivationPath } — a fresh wallet
      // is recovered via its 12-word mnemonic, not a raw private key.
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const wallet = await awarizon.wallet.create();
      expect(wallet.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
      expect(wallet.mnemonic.split(' ')).toHaveLength(12);
    });

    it('isConnected is true after wallet create', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await awarizon.wallet.create();
      expect(awarizon.isConnected).toBe(true);
    });

    it('importMnemonic() derives correct address', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const imported = await awarizon.wallet.importMnemonic(TEST_MNEMONIC);
      expect(imported.address.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
    });

    it('importPrivateKey() derives correct address', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const imported = await awarizon.wallet.importPrivateKey(TEST_PRIVATE_KEY);
      expect(imported.address.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
    });

    it('connectWallet() sets external signer', () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const fakeSigner = { account: { address: TEST_ADDRESS } } as any;
      awarizon.connectWallet(fakeSigner);
      expect(awarizon.wallet.hasExternalWallet()).toBe(true);
    });

    it('disconnectWallet() removes external signer', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await awarizon.wallet.create();
      const fakeSigner = { account: { address: TEST_ADDRESS } } as any;
      awarizon.connectWallet(fakeSigner);
      awarizon.disconnectWallet();
      expect(awarizon.wallet.hasExternalWallet()).toBe(false);
    });

    it('address() returns connected wallet address', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await awarizon.wallet.importPrivateKey(TEST_PRIVATE_KEY);
      expect(awarizon.wallet.address().toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
    });

    it('address() throws WalletNotConnectedError when no wallet', () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      expect(() => awarizon.wallet.address()).toThrow(WalletNotConnectedError);
    });

    it('getWalletInfo() returns full info', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const fakeSigner = { account: { address: TEST_ADDRESS } } as any;
      awarizon.connectWallet(fakeSigner);
      const info = awarizon.getWalletInfo();
      expect(info.address.toLowerCase()).toBe(TEST_ADDRESS.toLowerCase());
      expect(info.isExternal).toBe(true);
    });
  });

  // ── Contract loading ─────────────────────────────────────────────────────────

  describe('contract()', () => {
    it('returns a ContractInstance', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      expect(token).toBeDefined();
      expect(token._address).toBe(CONTRACT_ADDRESS);
    });

    it('validates API key exactly once across multiple contract() calls', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
    });

    it('generates read methods from ABI', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      expect(typeof (token as any).balanceOf).toBe('function');
      expect(typeof (token as any).totalSupply).toBe('function');
    });

    it('generates write methods from ABI', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      expect(typeof (token as any).transfer).toBe('function');
    });

    it('generated read method calls publicClient.readContract', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      const balance = await (token as any).balanceOf(TEST_ADDRESS);
      expect(balance).toBe(1000n);
    });

    it('generates event subscription via on()', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      expect(typeof token.on).toBe('function');
      const unsub = token.on('Transfer', () => {});
      expect(typeof unsub).toBe('function');
    });

    it('on() throws for non-existent event', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      expect(() => token.on('NotAnEvent', () => {})).toThrow();
    });

    it('generates all staking methods', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await awarizon.wallet.importPrivateKey(TEST_PRIVATE_KEY);
      const staking = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: STAKING_ABI as any });
      expect(typeof (staking as any).stake).toBe('function');
      expect(typeof (staking as any).claim).toBe('function');
      expect(typeof (staking as any).getStaked).toBe('function');
      expect(typeof (staking as any).depositETH).toBe('function');
    });

    it('estimateGas returns a bigint', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await awarizon.wallet.importPrivateKey(TEST_PRIVATE_KEY);
      const token = await awarizon.contract({ address: CONTRACT_ADDRESS, abi: ERC20_ABI as any });
      const gas = await token.estimateGas('transfer', TEST_ADDRESS, 100n);
      expect(typeof gas).toBe('bigint');
    });

    it('throws if address is missing', async () => {
      const awarizon = new AwarizonWeb3({ chain: 'base', apiKey: TEST_API_KEY });
      await expect(
        awarizon.contract({ address: '' as any, abi: ERC20_ABI as any })
      ).rejects.toThrow();
    });
  });

  // ── Chain utilities ──────────────────────────────────────────────────────────

  describe('chain resolution', () => {
    it('resolves multiple chain aliases', () => {
      const aliases = ['base', 'ethereum', 'polygon', 'arbitrum', 'optimism', 'sepolia'];
      for (const alias of aliases) {
        expect(() => new AwarizonWeb3({ chain: alias, apiKey: TEST_API_KEY })).not.toThrow();
      }
    });
  });
});
