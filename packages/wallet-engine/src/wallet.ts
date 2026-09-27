import {
  createWalletClient,
  createPublicClient,
  http,
  custom,
  type WalletClient,
  type PublicClient,
  type Chain,
  type Address,
  type Hex,
  type Account,
} from 'viem';
import { privateKeyToAccount, mnemonicToAccount } from 'viem/accounts';
import { generateMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';

// BIP-44 path for Ethereum — same as MetaMask, Phantom, Ledger Live, Trust Wallet
const ETH_PATH = (addressIndex: number) => `m/44'/60'/0'/0/${addressIndex}` as const;
import {
  WalletNotConnectedError,
  InvalidMnemonicError,
  InvalidPrivateKeyError,
} from './errors';
import type {
  WalletEngineConfig,
  CreatedWallet,
  ImportedWalletFromMnemonic,
  ImportedWalletFromPrivateKey,
  ExternalWalletClient,
  EIP1193Provider,
  ConnectorInfo,
  WalletChangeEvent,
  ChainChangeEvent,
  SignTypedDataParams,
} from './types';

type WalletChangeCallback = (event: WalletChangeEvent) => void;
type ChainChangeCallback  = (event: ChainChangeEvent)  => void;

// ─── WalletEngine ─────────────────────────────────────────────────────────────

/**
 * Manages both internally-generated wallets and externally-injected signers
 * (wagmi, WalletConnect, EIP-1193 providers, raw viem WalletClients).
 *
 * Priority order when resolving the active signer:
 *   1. External wallet client (highest priority)
 *   2. Internal wallet client (private key / mnemonic import)
 *
 * Events:
 *   onWalletChange — fires whenever the active wallet address changes
 *   onChainChange  — fires whenever switchChain() is called
 */
export class WalletEngine {
  private config: WalletEngineConfig;
  private internalClient: WalletClient | null = null;
  private externalClient: ExternalWalletClient | null = null;
  private _connectorInfo: ConnectorInfo | null = null;
  private _walletListeners = new Set<WalletChangeCallback>();
  private _chainListeners  = new Set<ChainChangeCallback>();

  constructor(config: WalletEngineConfig) {
    this.config = config;
  }

  // ─── Internal wallet creation ──────────────────────────────────────────────

  async create(): Promise<CreatedWallet> {
    // Generate a 12-word BIP-39 mnemonic (128-bit entropy) — same as MetaMask "Create Wallet"
    const mnemonic = generateMnemonic(wordlist, 128);
    const path     = ETH_PATH(0);
    const account  = mnemonicToAccount(mnemonic, { accountIndex: 0, addressIndex: 0 });

    this.internalClient = this._buildInternalClient(account);
    this._connectorInfo = { type: 'internal' };
    this._emitWalletChange();
    return { address: account.address, mnemonic, derivationPath: path };
  }

  /**
   * Import a wallet from a BIP-39 mnemonic phrase.
   *
   * `addressIndex` maps to MetaMask's account switcher:
   *   0 → Account 1  (m/44'/60'/0'/0/0)
   *   1 → Account 2  (m/44'/60'/0'/0/1)
   *   N → Account N+1
   */
  async importMnemonic(
    mnemonic: string,
    addressIndex = 0,
  ): Promise<ImportedWalletFromMnemonic> {
    if (!mnemonic || typeof mnemonic !== 'string') throw new InvalidMnemonicError();

    // Validate the phrase before attempting derivation
    if (!validateMnemonic(mnemonic, wordlist)) {
      throw new InvalidMnemonicError(
        `Invalid BIP-39 mnemonic: ${mnemonic.split(' ').slice(0, 2).join(' ')}…`,
      );
    }

    let account: Account;
    try {
      // MetaMask / Phantom EVM path: m/44'/60'/0'/0/addressIndex
      account = mnemonicToAccount(mnemonic, { accountIndex: 0, addressIndex });
    } catch {
      throw new InvalidMnemonicError(
        `Could not derive account from mnemonic: ${mnemonic.slice(0, 8)}…`,
      );
    }

    this.internalClient = this._buildInternalClient(account);
    this._connectorInfo = { type: 'internal' };
    this._emitWalletChange();
    const path = ETH_PATH(addressIndex);
    return { address: account.address, mnemonic, derivationPath: path };
  }

  async importPrivateKey(privateKey: Hex): Promise<ImportedWalletFromPrivateKey> {
    if (!privateKey || !privateKey.startsWith('0x')) {
      throw new InvalidPrivateKeyError('Private key must be a 0x-prefixed hex string.');
    }

    let account: Account;
    try {
      account = privateKeyToAccount(privateKey);
    } catch {
      throw new InvalidPrivateKeyError();
    }

    this.internalClient = this._buildInternalClient(account);
    this._connectorInfo = { type: 'internal' };
    this._emitWalletChange();
    return { address: account.address };
  }

  // ─── External wallet integration ───────────────────────────────────────────

  /**
   * Connect any viem WalletClient (wagmi, RainbowKit, custom).
   * Optionally pass connector metadata to display in the UI.
   *
   * External wallets always take priority over internal wallets.
   */
  connectExternal(
    walletClient: ExternalWalletClient,
    info?: { name?: string; icon?: string },
  ): void {
    if (!walletClient || typeof walletClient !== 'object') {
      throw new TypeError('[wallet-engine] connectExternal: expected a viem WalletClient');
    }
    this.externalClient = walletClient;
    this._connectorInfo = { type: 'external', ...info };
    this._emitWalletChange();
  }

  /**
   * Connect directly from a raw EIP-1193 provider (window.ethereum, WalletConnect, etc.)
   * without needing wagmi or any wrapper. Calls eth_requestAccounts internally.
   *
   * @param provider - Any object implementing the EIP-1193 interface
   * @param info     - Optional connector metadata (name, icon)
   */
  async connectEIP1193(
    provider: EIP1193Provider,
    info?: { name?: string; icon?: string },
  ): Promise<void> {
    const accounts = (await provider.request({
      method: 'eth_requestAccounts',
    })) as Address[];

    const account = accounts[0];
    if (!account) {
      throw new WalletNotConnectedError(
        'No accounts returned by EIP-1193 provider. ' +
        'The user may have rejected the connection request.',
      );
    }

    const walletClient = createWalletClient({
      account,
      chain: this.config.chain,
      transport: custom(provider as Parameters<typeof custom>[0]),
    });

    this.connectExternal(walletClient, info);

    // ── Live provider event subscriptions ──────────────────────────────────────
    // These keep SDK state in sync when the user switches accounts or networks
    // in their wallet (MetaMask, WalletConnect, etc.) without our code asking.

    provider.on?.('accountsChanged', (...args: unknown[]) => {
      const newAccounts = args[0] as string[];
      if (!newAccounts || newAccounts.length === 0) {
        // User disconnected or locked their wallet
        this.disconnectExternal();
        return;
      }
      // Rebuild walletClient with the new primary account
      const updated = createWalletClient({
        account: newAccounts[0] as Address,
        chain:   this.config.chain,
        transport: custom(provider as Parameters<typeof custom>[0]),
      });
      this.connectExternal(updated, info);
    });

    provider.on?.('chainChanged', (..._args: unknown[]) => {
      // External wallet switched networks — emit so useWallet can re-check mismatch
      this._emitChainChange();
    });

    provider.on?.('disconnect', (..._args: unknown[]) => {
      this.disconnectExternal();
    });
  }

  /** Remove the external wallet. Falls back to internal wallet if one is loaded. */
  disconnectExternal(): void {
    this.externalClient = null;
    this._connectorInfo = this.internalClient ? { type: 'internal' } : null;
    this._emitWalletChange();
  }

  /** Remove all wallet state — both internal and external. */
  disconnect(): void {
    this.internalClient = null;
    this.externalClient = null;
    this._connectorInfo = null;
    this._emitWalletChange();
  }

  // ─── Chain management ──────────────────────────────────────────────────────

  async switchChain(chain: Chain): Promise<void> {
    this.config.chain = chain;
    this.config.publicClient = createPublicClient({
      chain,
      transport: this._resolveTransport(chain),
    });

    if (this.internalClient?.account) {
      this.internalClient = this._buildInternalClient(this.internalClient.account);
    }

    this._emitChainChange();
  }

  // ─── Signing ───────────────────────────────────────────────────────────────

  /**
   * Sign a plain text or raw-bytes message with the active wallet.
   * Supports Sign-In with Ethereum (SIWE) and off-chain auth flows.
   *
   * @param message - A UTF-8 string or `{ raw: Hex | Uint8Array }` for raw bytes
   */
  async signMessage(message: string | { raw: Hex | Uint8Array }): Promise<Hex> {
    const client = this.externalClient ?? this.internalClient;
    if (!client) throw new WalletNotConnectedError();

    const account = client.account;
    if (!account) {
      throw new WalletNotConnectedError(
        'No account set on wallet client. ' +
        'The wallet may need to be unlocked or reconnected.',
      );
    }

    return (client.signMessage as (args: unknown) => Promise<Hex>)({
      account,
      message,
    });
  }

  /**
   * Sign EIP-712 typed structured data (permit2, SIWE, Seaport, etc.).
   *
   * @param params - domain, types, primaryType, and message fields per EIP-712
   */
  async signTypedData(params: SignTypedDataParams): Promise<Hex> {
    const client = this.externalClient ?? this.internalClient;
    if (!client) throw new WalletNotConnectedError();

    const account = client.account;
    if (!account) {
      throw new WalletNotConnectedError(
        'No account set on wallet client. ' +
        'The wallet may need to be unlocked or reconnected.',
      );
    }

    return (client.signTypedData as (args: unknown) => Promise<Hex>)({
      account,
      ...params,
    });
  }

  // ─── Chain awareness ───────────────────────────────────────────────────────

  /**
   * Returns the chain ID the active wallet is currently on.
   * For external wallets this queries the wallet directly (may differ from SDK config).
   * For internal wallets this always returns the SDK-configured chain ID.
   */
  async getChainId(): Promise<number> {
    if (this.externalClient) {
      try {
        return await this.externalClient.getChainId();
      } catch {
        return this.config.chain.id;
      }
    }
    return this.config.chain.id;
  }

  /**
   * Returns true if the external wallet is on a different chain than the SDK.
   * Always false for internal wallets (they follow the SDK chain automatically).
   */
  async isChainMismatch(): Promise<boolean> {
    if (!this.externalClient) return false;
    const activeChainId = await this.getChainId();
    return activeChainId !== this.config.chain.id;
  }

  // ─── Event listeners ───────────────────────────────────────────────────────

  /**
   * Subscribe to wallet changes (connect, disconnect, account switch).
   * Returns an unsubscribe function — call it to stop listening.
   *
   * @example
   * const unsub = engine.onWalletChange(({ address, type }) => {
   *   console.log('wallet changed:', address, type)
   * })
   * unsub() // stop listening
   */
  onWalletChange(cb: WalletChangeCallback): () => void {
    this._walletListeners.add(cb);
    return () => this._walletListeners.delete(cb);
  }

  /**
   * Subscribe to chain changes (switchChain calls).
   * Returns an unsubscribe function — call it to stop listening.
   */
  onChainChange(cb: ChainChangeCallback): () => void {
    this._chainListeners.add(cb);
    return () => this._chainListeners.delete(cb);
  }

  // ─── Accessors ─────────────────────────────────────────────────────────────

  getWalletClient(): WalletClient {
    const client = this.externalClient ?? this.internalClient;
    if (!client) throw new WalletNotConnectedError();
    return client;
  }

  getSigner(): WalletClient {
    return this.getWalletClient();
  }

  address(): Address {
    const client = this.externalClient ?? this.internalClient;
    const addr   = client?.account?.address;
    if (!addr) throw new WalletNotConnectedError();
    return addr;
  }

  getChain(): Chain {
    return this.config.chain;
  }

  getPublicClient(): PublicClient {
    return this.config.publicClient;
  }

  isConnected(): boolean {
    return !!(this.externalClient ?? this.internalClient);
  }

  hasExternalWallet(): boolean {
    return this.externalClient !== null;
  }

  hasInternalWallet(): boolean {
    return this.internalClient !== null;
  }

  /**
   * Returns metadata about the currently active connector.
   * Useful for displaying "Connected via MetaMask" in the UI.
   */
  getConnectorInfo(): ConnectorInfo {
    if (this._connectorInfo) return this._connectorInfo;
    if (this.externalClient)  return { type: 'external' };
    if (this.internalClient)  return { type: 'internal' };
    return { type: 'none' };
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private _resolveTransport(chain: Chain) {
    return this.config.getTransport
      ? this.config.getTransport(chain)
      : http(this.config.rpcUrl);
  }

  private _buildInternalClient(account: Account): WalletClient {
    return createWalletClient({
      account,
      chain: this.config.chain,
      transport: this._resolveTransport(this.config.chain),
    });
  }

  private _emitWalletChange(): void {
    let addr: Address | null = null;
    try { addr = this.address(); } catch { /* disconnected */ }

    const event: WalletChangeEvent = {
      address: addr,
      type:    this.externalClient ? 'external' : this.internalClient ? 'internal' : 'none',
      name:    this._connectorInfo?.name,
    };

    this._walletListeners.forEach(cb => {
      try { cb(event); } catch { /* isolate listener errors */ }
    });
  }

  private _emitChainChange(): void {
    const event: ChainChangeEvent = {
      chainId: this.config.chain.id,
      chain:   this.config.chain,
    };

    this._chainListeners.forEach(cb => {
      try { cb(event); } catch { /* isolate listener errors */ }
    });
  }
}
