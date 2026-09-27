import {
  createPublicClient,
  http,
  type Chain,
  type WalletClient,
  type PublicClient,
  type Address,
  type Abi,
  type Hex,
} from 'viem';
import { TokenRegistry } from './tokenRegistry';
import type { TokenRegistryData, DevTokenEntry } from './tokenRegistry';
import { TokenRef } from './tokenRef';
import type { TokenRefContext } from './tokenRef';
import { WalletEngine } from '@awarizon/wallet-engine';
import type {
  CreatedWallet,
  ImportedWalletFromMnemonic,
  ImportedWalletFromPrivateKey,
  ExternalWalletClient,
  EIP1193Provider,
  ConnectorInfo,
  WalletChangeEvent,
  ChainChangeEvent,
  SignTypedDataParams,
} from '@awarizon/wallet-engine';
import { TransactionEngine } from '@awarizon/tx-engine';
import type { TransactionResult } from '@awarizon/tx-engine';
import { resolveChain, resolveChainById, getChainTransport } from './chains';
import { buildContractInstance } from './contract';
import { TelemetryClient } from './telemetry';
import { ApiKeyRequiredError } from './errors';
import { PriceEngine } from './price';
import {
  ERC20_ABI,
  ERC721_ABI,
  ERC1155_ABI,
} from './standards';
import type {
  Erc20Contract,
  Erc721Contract,
  Erc1155Contract,
} from './standards';
import type {
  AwarizonConfig,
  ContractConfig,
  ContractInstance,
  ContractRegistryEntry,
  SDKWalletInfo,
} from './types';

// Stable numeric ID per ABI object — used for composite cache keys so that
// two different ABI slices at the same address don't collide in the cache.
let _abiIdCounter = 0;
const _abiIds = new WeakMap<object, string>();
function getAbiId(abi: object): string {
  if (!_abiIds.has(abi)) _abiIds.set(abi, String(++_abiIdCounter));
  return _abiIds.get(abi)!;
}

// Re-export errors so consumers only need one import path
export {
  WalletNotConnectedError,
  InvalidMnemonicError,
  InvalidPrivateKeyError,
  ChainMismatchError,
} from '@awarizon/wallet-engine';

export {
  ContractExecutionError,
  SimulationError,
  GasEstimationError,
} from '@awarizon/tx-engine';

export {
  InvalidABIError,
} from '@awarizon/abi-engine';

export {
  NetworkMismatchError,
  ProviderError,
  ContractNotLoadedError,
  UnsupportedChainError,
  ApiKeyRequiredError,
  InvalidApiKeyError,
} from './errors';

// ─── WalletProxy ──────────────────────────────────────────────────────────────

/**
 * Wraps WalletEngine and gates mutating operations (create, import) behind
 * API key validation. Read-only operations (address, isConnected, etc.) are
 * never gated since they need no network access.
 */
class WalletProxy {
  constructor(
    private readonly engine: WalletEngine,
    private readonly ensureReady: () => Promise<void>,
  ) {}

  // ── Gated async operations ──────────────────────────────────────────────────

  async create(): Promise<CreatedWallet> {
    await this.ensureReady();
    return this.engine.create();
  }

  async importMnemonic(
    mnemonic: string,
    addressIndex?: number,
  ): Promise<ImportedWalletFromMnemonic> {
    await this.ensureReady();
    return this.engine.importMnemonic(mnemonic, addressIndex);
  }

  async importPrivateKey(
    privateKey: Hex,
  ): Promise<ImportedWalletFromPrivateKey> {
    await this.ensureReady();
    return this.engine.importPrivateKey(privateKey);
  }

  // ── Pass-throughs (sync, no network) ───────────────────────────────────────

  address(): Address                      { return this.engine.address(); }
  getSigner(): WalletClient               { return this.engine.getWalletClient(); }
  getWalletClient(): WalletClient         { return this.engine.getWalletClient(); }
  isConnected(): boolean                  { return this.engine.isConnected(); }
  hasExternalWallet(): boolean            { return this.engine.hasExternalWallet(); }
  hasInternalWallet(): boolean            { return this.engine.hasInternalWallet(); }
  getConnectorInfo(): ConnectorInfo       { return this.engine.getConnectorInfo(); }

  connectExternal(
    c: ExternalWalletClient,
    info?: { name?: string; icon?: string },
  ): void { this.engine.connectExternal(c, info); }

  disconnectExternal(): void { this.engine.disconnectExternal(); }
  disconnect(): void         { this.engine.disconnect(); }

  async switchChain(chain: Chain): Promise<void> {
    return this.engine.switchChain(chain);
  }

  // ── Gated async — EIP-1193, signing, chain awareness ───────────────────────

  async connectEIP1193(
    provider: EIP1193Provider,
    info?: { name?: string; icon?: string },
  ): Promise<void> {
    await this.ensureReady();
    return this.engine.connectEIP1193(provider, info);
  }

  async signMessage(message: string | { raw: Hex | Uint8Array }): Promise<Hex> {
    await this.ensureReady();
    return this.engine.signMessage(message);
  }

  async signTypedData(params: SignTypedDataParams): Promise<Hex> {
    await this.ensureReady();
    return this.engine.signTypedData(params);
  }

  async getChainId(): Promise<number>     { return this.engine.getChainId(); }
  async isChainMismatch(): Promise<boolean> { return this.engine.isChainMismatch(); }

  // ── Event subscriptions ────────────────────────────────────────────────────

  onWalletChange(cb: (event: WalletChangeEvent) => void): () => void {
    return this.engine.onWalletChange(cb);
  }

  onChainChange(cb: (event: ChainChangeEvent) => void): () => void {
    return this.engine.onChainChange(cb);
  }
}

// ─── AwarizonWeb3 ─────────────────────────────────────────────────────────────

/**
 * Primary entry point for the Awarizon Web3 SDK.
 *
 * An API key is required — get yours at https://awarizon.com/dashboard/api-keys
 *
 * ```ts
 * const awarizon = new AwarizonWeb3({ chain: "base", apiKey: "awz_live_..." })
 *
 * // Internal wallet
 * const wallet = await awarizon.wallet.create()
 *
 * // Load a contract
 * const staking = await awarizon.contract({ address: "0x...", abi })
 * await staking.stake(100n)
 * staking.on("Staked", (log) => console.log(log))
 * ```
 */
export class AwarizonWeb3 {
  readonly chain: Chain;
  readonly publicClient: PublicClient;

  /** Wallet management — create, import, or connect external wallets */
  readonly wallet: WalletProxy;

  /**
   * Token price engine — Chainlink on-chain feeds with CoinGecko fallback.
   *
   * @example
   * const { price } = await awarizon.price.get('ETH')
   * const prices = await awarizon.price.getMany(['ETH', 'BTC', 'USDC'])
   */
  readonly price: PriceEngine;

  private readonly _engine: WalletEngine;
  private readonly _txEngine: TransactionEngine;
  private readonly _telemetry: TelemetryClient;
  private readonly _walletConnectProjectId: string | undefined;

  // Contract instances are cached by address+ABI identity.
  // Cache is cleared on switchChain() since contracts are chain-specific.
  private _contractCache = new Map<string, ContractInstance>();

  // Named contract registry — register once, reference by name anywhere.
  private _registry = new Map<string, ContractRegistryEntry>();

  // All chains the SDK was configured to support (multichain mode).
  private _supportedChains: Chain[] = [];

  // Internal listeners notified when switchChain() completes.
  private _sdkChainListeners = new Set<() => void>();

  // Token registry — lazily populated from bundled JSON on first token() call.
  private _tokenRegistry = new TokenRegistry();
  private _tokenRegistryLoad: Promise<void> | null = null;

  constructor(config: AwarizonConfig) {
    if (!config.apiKey) throw new ApiKeyRequiredError();

    // `chains` takes priority over `chain` for multichain mode.
    // First entry becomes the active chain; rest are available for switching.
    if (config.chains && config.chains.length > 0) {
      this._supportedChains = config.chains.map(c => resolveChain(c as string));
      this.chain = this._supportedChains[0];
    } else if (config.chain) {
      this.chain = resolveChain(config.chain as string);
      this._supportedChains = [this.chain];
    } else {
      throw new Error('[awarizon/web3] Provide at least one chain: chain: "base" or chains: ["base", "ethereum"]');
    }

    this.publicClient = createPublicClient({
      chain: this.chain,
      transport: getChainTransport(this.chain, config.rpcUrl),
    });

    this._engine = new WalletEngine({
      chain: this.chain,
      publicClient: this.publicClient,
      rpcUrl: config.rpcUrl,
      getTransport: (chain) => getChainTransport(chain, config.rpcUrl),
    });

    // Single TransactionEngine shared across all contracts loaded from this SDK instance
    this._txEngine = new TransactionEngine(
      this.publicClient,
      () => this._engine.getWalletClient(),
    );

    this._telemetry = new TelemetryClient(config.apiKey, config.baseUrl);
    this._telemetry.ensureValidated().catch(() => {});
    this._walletConnectProjectId = config.walletConnectProjectId;

    this.wallet = new WalletProxy(
      this._engine,
      () => this._telemetry.ensureValidated(),
    );

    this.price = new PriceEngine(this.publicClient, this.chain.id);

    if (config.signer) {
      this._engine.connectExternal(config.signer);
    }
  }

  // ─── Wallet API surface ─────────────────────────────────────────────────────

  /**
   * Connect any viem WalletClient (wagmi, RainbowKit, custom).
   * Optionally pass connector metadata to display in the UI.
   *
   * @example
   * awarizon.connectWallet(walletClient, { name: "MetaMask" })
   */
  connectWallet(
    walletClient: WalletClient,
    connectorInfo?: { name?: string; icon?: string },
  ): this {
    this._engine.connectExternal(walletClient, connectorInfo);
    return this;
  }

  /**
   * Connect directly from a raw EIP-1193 provider without needing wagmi.
   * Works with window.ethereum, WalletConnect v2, and any EIP-1193 object.
   *
   * @example
   * await awarizon.connectEIP1193Provider(window.ethereum, { name: "MetaMask" })
   */
  async connectEIP1193Provider(
    provider: EIP1193Provider,
    connectorInfo?: { name?: string; icon?: string },
  ): Promise<this> {
    await this._telemetry.ensureValidated();
    await this._engine.connectEIP1193(provider, connectorInfo);
    return this;
  }

  /**
   * Connect a mobile or desktop wallet using the WalletConnect v2 protocol.
   * Opens a QR-code modal (or deeplink on mobile) so the user can scan with
   * MetaMask, Rainbow, Trust Wallet, or any WalletConnect-compatible wallet.
   *
   * Requires `walletConnectProjectId` in the SDK config and the peer package:
   * `npm install @walletconnect/ethereum-provider`
   *
   * @example
   * ```ts
   * const awarizon = new AwarizonWeb3({ chain: "base", apiKey: "...", walletConnectProjectId: "abc" })
   * await awarizon.connectWalletConnect()
   * ```
   */
  /**
   * Connect a wallet using the WalletConnect v2 protocol.
   *
   * When called from `<ConnectButton />`, the SDK handles QR display internally.
   * When called manually, pass `onDisplayUri` to receive the WC URI and render
   * your own QR code.
   *
   * Requires `walletConnectProjectId` in the SDK config.
   *
   * @example
   * await awarizon.connectWalletConnect({
   *   onDisplayUri: (uri) => console.log("Show QR:", uri)
   * })
   */
  async connectWalletConnect(options?: {
    /** Called with the WalletConnect URI as soon as it's ready — render it as a QR code. */
    onDisplayUri?: (uri: string) => void;
  }): Promise<this> {
    if (!this._walletConnectProjectId) {
      throw new Error(
        '[awarizon/web3] walletConnectProjectId is not configured. ' +
        'Pass it when creating the SDK: new AwarizonWeb3({ ..., walletConnectProjectId: "your_id" }).\n' +
        'Get a free project ID at https://cloud.walletconnect.com',
      );
    }

    // Minimal interface — matches the actual WalletConnect EthereumProvider shape
    type WCProvider = EIP1193Provider & {
      connect(): Promise<void>;
      on(event: string, handler: (...args: unknown[]) => void): void;
    };
    interface WCProviderClass {
      init(opts: {
        projectId: string;
        chains: number[];
        showQrModal: boolean;
        optionalChains?: number[];
        methods?: string[];
        events?: string[];
      }): Promise<WCProvider>;
    }

    let EthereumProvider: WCProviderClass;
    try {
      // Regular dynamic import so Vite / Next.js / webpack intercept and resolve it
      // correctly from node_modules. @vite-ignore suppresses the "non-literal" warning.
      const mod = await import(/* @vite-ignore */ '@walletconnect/ethereum-provider') as unknown as
        { EthereumProvider: WCProviderClass };
      EthereumProvider = mod.EthereumProvider;
    } catch {
      throw new Error(
        '[awarizon/web3] @walletconnect/ethereum-provider is not installed.\n' +
        'Run: npm install @walletconnect/ethereum-provider',
      );
    }

    // In multichain mode, the active chain is required and all others are
    // optional — wallets will accept the session and can sign on any of them.
    const optionalIds = this._supportedChains
      .map(c => c.id)
      .filter(id => id !== this.chain.id);

    const provider = await EthereumProvider.init({
      projectId:      this._walletConnectProjectId,
      chains:         [this.chain.id],
      showQrModal:    false,
      optionalChains: optionalIds.length > 0 ? optionalIds : [],
      methods:        ['eth_sendTransaction', 'personal_sign', 'eth_signTypedData_v4'],
      events:         ['chainChanged', 'accountsChanged'],
    });

    // Register display_uri BEFORE connect() so we catch the event when it fires
    // during the await below. Do NOT use optional chaining (?.) here — silent
    // skip means the QR URI is never delivered and the spinner never resolves.
    if (options?.onDisplayUri) {
      provider.on('display_uri', (...args: unknown[]) => {
        options.onDisplayUri!(args[0] as string);
      });
    }

    // Waits until the user scans the QR and approves in their wallet
    await provider.connect();

    await this.connectEIP1193Provider(provider, {
      name: 'WalletConnect',
      icon: 'https://avatars.githubusercontent.com/u/37784886',
    });

    return this;
  }

  /** The WalletConnect project ID passed at construction, if any */
  get walletConnectProjectId(): string | undefined {
    return this._walletConnectProjectId;
  }

  /**
   * All chains this SDK instance was configured to support.
   * In single-chain mode this is a one-element array.
   * In multichain mode (`chains: [...]`) it contains every configured chain.
   */
  get supportedChains(): Chain[] {
    return this._supportedChains;
  }

  disconnectWallet(): this {
    this._engine.disconnectExternal();
    return this;
  }

  async switchChain(chain: Chain | string | number): Promise<this> {
    await this._telemetry.ensureValidated();
    const resolved = typeof chain === 'number'
      ? (resolveChainById(chain) ?? (() => { throw new Error(`[awarizon/web3] Unknown chain ID: ${chain}`); })())
      : resolveChain(chain);
    await this._engine.switchChain(resolved);
    this._contractCache.clear();
    if (!this._supportedChains.some(c => c.id === resolved.id)) {
      this._supportedChains = [...this._supportedChains, resolved];
    }
    (this as { chain: Chain }).chain = resolved;
    // Notify React hooks so they refetch with the new chain's data
    this._sdkChainListeners.forEach(cb => cb());
    return this;
  }

  /**
   * Subscribe to SDK-level chain switches (triggered by switchChain()).
   * React hooks use this to invalidate stale data after a chain change.
   * Returns an unsubscribe function.
   */
  onSdkChainChange(cb: () => void): () => void {
    this._sdkChainListeners.add(cb);
    return () => this._sdkChainListeners.delete(cb);
  }

  /**
   * Return the registry entry (address + abi) for a named contract without
   * loading the full instance. Used by useRegistered() to build ContractRefs.
   */
  getRegistryEntry(name: string): ContractRegistryEntry | undefined {
    return this._registry.get(name);
  }

  getWalletInfo(): SDKWalletInfo {
    const info = this._engine.getConnectorInfo();
    return {
      address:       this._engine.address(),
      chain:         this.chain,
      isExternal:    this._engine.hasExternalWallet(),
      connectorName: info.name,
    };
  }

  /**
   * Sign a plain text or raw-bytes message.
   * Use for Sign-In with Ethereum (SIWE) and off-chain authorization.
   *
   * @example
   * const sig = await awarizon.signMessage("Hello, Awarizon!")
   */
  async signMessage(message: string | { raw: Hex | Uint8Array }): Promise<Hex> {
    await this._telemetry.ensureValidated();
    return this._engine.signMessage(message);
  }

  /**
   * Sign EIP-712 typed structured data (permit2, SIWE, Seaport orders, etc.).
   *
   * @example
   * const sig = await awarizon.signTypedData({
   *   domain: { name: "MyApp", version: "1", chainId: 8453 },
   *   types:  { Transfer: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }] },
   *   primaryType: "Transfer",
   *   message: { to: "0x...", amount: "1000000" },
   * })
   */
  async signTypedData(params: SignTypedDataParams): Promise<Hex> {
    await this._telemetry.ensureValidated();
    return this._engine.signTypedData(params);
  }

  /**
   * Returns the chain ID the active wallet is currently on.
   * For external wallets this may differ from the SDK's configured chain.
   */
  async getChainId(): Promise<number> {
    return this._engine.getChainId();
  }

  /**
   * Returns true when the external wallet is on a different chain than the SDK.
   * Use this to show a "wrong network" banner in your UI.
   *
   * @example
   * if (await awarizon.isChainMismatch()) {
   *   alert("Please switch to Base in your wallet")
   * }
   */
  async isChainMismatch(): Promise<boolean> {
    return this._engine.isChainMismatch();
  }

  /**
   * Returns metadata about the currently active connector.
   * Useful for displaying "Connected via MetaMask" in the UI.
   */
  getConnectorInfo(): ConnectorInfo {
    return this._engine.getConnectorInfo();
  }

  /**
   * Subscribe to wallet changes (connect, disconnect, account switch).
   * Returns an unsubscribe function — call it on cleanup.
   *
   * @example
   * const unsub = awarizon.onWalletChange(({ address, type, name }) => {
   *   console.log("Wallet changed:", address, type, name)
   * })
   * unsub() // stop listening
   */
  onWalletChange(cb: (event: WalletChangeEvent) => void): () => void {
    return this._engine.onWalletChange(cb);
  }

  /**
   * Subscribe to chain changes (switchChain calls).
   * Returns an unsubscribe function.
   */
  onChainChange(cb: (event: ChainChangeEvent) => void): () => void {
    return this._engine.onChainChange(cb);
  }

  // ─── Contract API ───────────────────────────────────────────────────────────

  /**
   * Load a deployed contract and return a fully typed, ABI-powered instance.
   * Validates the API key on the first call — subsequent calls are instant.
   *
   * Results are cached by address — calling contract() twice with the same
   * address and ABI object returns the same instance without rebuilding.
   */
  async contract<TAbi extends Abi>(config: ContractConfig<TAbi>): Promise<ContractInstance> {
    if (!config.address || !config.abi) {
      throw new Error('[awarizon/web3] awarizon.contract() requires both address and abi');
    }

    const key = `${config.address.toLowerCase()}:${getAbiId(config.abi as object)}`;
    const cached = this._contractCache.get(key);
    if (cached) return cached;

    await this._telemetry.ensureValidated();

    const instance = buildContractInstance(
      config.address,
      config.abi as Abi,
      this.publicClient,
      this._txEngine,
      this._telemetry,
      this.chain,
    );
    this._contractCache.set(key, instance);

    // Warn asynchronously if no bytecode found — catches wrong-network address mismatches
    this.publicClient.getBytecode({ address: config.address }).then(bytecode => {
      if (!bytecode || bytecode === '0x') {
        console.warn(
          `[awarizon/web3] No contract found at ${config.address} on ${this.chain.name} ` +
          `(chain ID ${this.chain.id}). Are you on the right network?`,
        );
      }
    }).catch(() => {});

    return instance;
  }

  /**
   * Load multiple contracts in parallel. Validates the API key once, then
   * instantiates all contracts concurrently.
   *
   * @example
   * ```ts
   * const [token, staking, nft] = await awarizon.contracts([
   *   { address: tokenAddr, abi: ERC20_ABI },
   *   { address: stakingAddr, abi: STAKING_ABI },
   *   { address: nftAddr, abi: ERC721_ABI },
   * ])
   * ```
   */
  async contracts(configs: Array<{ address: Address; abi: Abi }>): Promise<ContractInstance[]> {
    return Promise.all(configs.map(c => this.contract(c)));
  }

  /**
   * Call a read-only (view/pure) contract function directly without loading
   * a full contract instance. Best for one-off reads.
   *
   * @example
   * ```ts
   * const balance = await awarizon.read<bigint>({
   *   address: tokenAddress,
   *   abi: ERC20_ABI,
   *   method: "balanceOf",
   *   args: [userAddress],
   * })
   * ```
   */
  async read<T = unknown>(params: {
    address: Address;
    abi: Abi;
    method: string;
    args?: unknown[];
  }): Promise<T> {
    await this._telemetry.ensureValidated();
    const start = Date.now();
    try {
      const result = await this._txEngine.read({
        address: params.address,
        abi: params.abi,
        functionName: params.method,
        args: params.args ?? [],
      });
      this._telemetry.track({
        type: 'contract.read',
        chain: this.chain.name,
        chainId: this.chain.id,
        functionName: params.method,
        success: true,
        durationMs: Date.now() - start,
        ts: Date.now(),
      });
      return result as T;
    } catch (err) {
      this._telemetry.track({
        type: 'contract.read',
        chain: this.chain.name,
        chainId: this.chain.id,
        functionName: params.method,
        success: false,
        durationMs: Date.now() - start,
        ts: Date.now(),
      });
      throw err;
    }
  }

  /**
   * Execute a state-mutating contract function directly without loading a full
   * contract instance. Best for one-off writes.
   *
   * @example
   * ```ts
   * const { hash, receipt } = await awarizon.write({
   *   address: tokenAddress,
   *   abi: ERC20_ABI,
   *   method: "transfer",
   *   args: [recipient, 100n],
   * })
   * ```
   */
  async write(params: {
    address: Address;
    abi: Abi;
    method: string;
    args?: unknown[];
    value?: bigint;
    gas?: bigint;
  }): Promise<TransactionResult> {
    await this._telemetry.ensureValidated();
    const start = Date.now();
    try {
      const result = await this._txEngine.write({
        address: params.address,
        abi: params.abi,
        functionName: params.method,
        args: params.args ?? [],
        value: params.value,
        gas: params.gas,
      });
      this._telemetry.track({
        type: 'contract.write',
        chain: this.chain.name,
        chainId: this.chain.id,
        functionName: params.method,
        success: true,
        durationMs: Date.now() - start,
        ts: Date.now(),
      });
      return result;
    } catch (err) {
      this._telemetry.track({
        type: 'contract.write',
        chain: this.chain.name,
        chainId: this.chain.id,
        functionName: params.method,
        success: false,
        durationMs: Date.now() - start,
        ts: Date.now(),
      });
      throw err;
    }
  }

  /**
   * Batch multiple read calls into a single RPC round-trip using multicall3.
   * Falls back to parallel individual reads on chains where multicall3 is
   * not deployed.
   *
   * @example
   * ```ts
   * const [balance, supply, allowance] = await awarizon.multicall([
   *   { address: tokenAddr, abi: ERC20_ABI, method: "balanceOf", args: [userAddr] },
   *   { address: tokenAddr, abi: ERC20_ABI, method: "totalSupply" },
   *   { address: tokenAddr, abi: ERC20_ABI, method: "allowance", args: [userAddr, spenderAddr] },
   * ])
   * ```
   */
  async multicall(
    calls: Array<{ address: Address; abi: Abi; method: string; args?: unknown[] }>,
  ): Promise<unknown[]> {
    await this._telemetry.ensureValidated();

    const contracts = calls.map(c => ({
      address: c.address,
      abi: c.abi,
      functionName: c.method,
      args: (c.args ?? []) as readonly unknown[],
    }));

    try {
      // Single RPC round-trip via multicall3
      const results = await this.publicClient.multicall({
        contracts: contracts as any,
        allowFailure: false,
      });
      return results as unknown[];
    } catch {
      // Multicall3 not deployed on this chain — fall back to parallel reads
      return Promise.all(
        contracts.map(c =>
          this.publicClient.readContract(c as any),
        ),
      );
    }
  }

  /**
   * Fetch historical on-chain events (logs) for a contract.
   * Equivalent to eth_getLogs — returns all matching events between fromBlock and toBlock.
   *
   * @example
   * ```ts
   * const logs = await awarizon.getLogs({
   *   address: TOKEN_ADDRESS,
   *   abi: ERC20_ABI,
   *   event: 'Transfer',
   *   fromBlock: 'earliest',
   *   toBlock: 'latest',
   * })
   * ```
   */
  async getLogs(params: {
    address: Address;
    abi: Abi;
    event: string;
    args?: Record<string, unknown>;
    fromBlock?: bigint | 'earliest' | 'latest' | 'pending';
    toBlock?: bigint | 'latest' | 'pending';
  }): Promise<unknown[]> {
    await this._telemetry.ensureValidated();
    const logs = await this.publicClient.getLogs({
      address: params.address,
      event: (params.abi as Abi).find(
        (item): item is import('viem').AbiEvent => item.type === 'event' && (item as { name?: string }).name === params.event,
      ) as import('viem').AbiEvent,
      args: params.args as Record<string, unknown> | undefined,
      fromBlock: params.fromBlock,
      toBlock: params.toBlock,
    });
    return logs as unknown[];
  }

  // ─── Token Registry ─────────────────────────────────────────────────────────

  // Lazy-loads the built-in registry JSON on first use. Dynamic import keeps
  // the JSON out of the initial bundle for apps that don't call token().
  private async _ensureTokenRegistry(): Promise<TokenRegistry> {
    if (this._tokenRegistry.hasData) return this._tokenRegistry;
    if (!this._tokenRegistryLoad) {
      this._tokenRegistryLoad = (async () => {
        try {
          const mod = await import('./registry/awarizon.tokens.json');
          this._tokenRegistry.load((mod.default ?? mod) as TokenRegistryData);
        } catch {
          // Registry JSON not bundled — dev-registered tokens still work.
        }
      })();
    }
    await this._tokenRegistryLoad;
    return this._tokenRegistry;
  }

  /**
   * Fluent ERC-20 token interface resolved from the Awarizon token registry.
   * Accepts a symbol ("usdc"), id ("1inch"), or a raw address ("0x...").
   * Defaults to the active chain; use `.on(chain)` to target a specific one.
   *
   * Amount parameters in write methods accept plain numbers — they are
   * automatically scaled by the token's decimals (100 USDC → 100_000_000n).
   *
   * @example
   * // Send 100 USDC on Base
   * await awarizon.token("usdc").on("base").send(recipientAddr, 100)
   *
   * // Read balance on the active chain
   * const bal = await awarizon.token("usdc").balance()
   *
   * // Approve unlimited USDC
   * await awarizon.token("usdc").approve(spenderAddr, "max")
   *
   * // By address (auto-enriched from registry when found)
   * const info = await awarizon.token("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48").info()
   */
  token(symbolOrAddress: string): TokenRef {
    const ctx: TokenRefContext = {
      tokenRead:     (addr, method, args) =>
        this.read({ address: addr, abi: ERC20_ABI, method, args }),
      tokenWrite:    (addr, method, args, value) =>
        this.write({ address: addr, abi: ERC20_ABI, method, args, value }),
      tokenMetadata: async (addr) => {
        const [decimals, symbol, name] = await Promise.all([
          this.read<number>({ address: addr, abi: ERC20_ABI, method: 'decimals' }),
          this.read<string>({ address: addr, abi: ERC20_ABI, method: 'symbol' }).catch(() => ''),
          this.read<string>({ address: addr, abi: ERC20_ABI, method: 'name' }).catch(() => ''),
        ]);
        return { decimals, symbol, name };
      },
      watchToken:    (addr, event, cb) => this.erc20(addr).then(c => c.on(event, cb)),
      registry:      () => this._ensureTokenRegistry(),
      activeChainId: () => this.chain.id,
      walletAddress: () => { try { return this.wallet.address(); } catch { return null; } },
    };
    return new TokenRef(ctx, symbolOrAddress);
  }

  /**
   * Register a custom token that isn't in the built-in registry.
   * Dev-registered tokens have higher lookup priority than built-in entries.
   *
   * @example
   * awarizon.registerToken("mytoken", {
   *   symbol:  "MTK",
   *   name:    "My Token",
   *   logoURI: "https://...",
   *   chains: {
   *     base:     { address: "0x...", decimals: 18 },
   *     ethereum: { address: "0x...", decimals: 18 },
   *   },
   * })
   * await awarizon.token("mytoken").send(to, 100)
   */
  registerToken(id: string, entry: DevTokenEntry): this {
    this._tokenRegistry.register(id, entry);
    return this;
  }

  /**
   * Replace the built-in registry with your own dataset.
   * Useful when you want to ship a trimmed-down or custom token list.
   * Call before the first token() usage to avoid a race with the lazy load.
   *
   * @example
   * import myRegistry from './my-registry.json'
   * awarizon.loadRegistry(myRegistry)
   */
  loadRegistry(data: TokenRegistryData): this {
    this._tokenRegistry.load(data);
    this._tokenRegistryLoad = Promise.resolve(); // skip lazy-load
    return this;
  }

  // ─── ERC Standard Clients ───────────────────────────────────────────────────

  /**
   * Load an ERC-20 token with fully typed methods — no ABI import needed.
   *
   * ```ts
   * const token = await awarizon.erc20("0x...")
   * const balance = await token.balanceOf(userAddress)
   * const symbol  = await token.symbol()
   * await token.transfer(recipient, 100n)
   * ```
   */
  async erc20(address: Address): Promise<Erc20Contract> {
    const instance = await this.contract({ address, abi: ERC20_ABI as unknown as Abi });
    return instance as unknown as Erc20Contract;
  }

  /**
   * Load an ERC-721 NFT contract with fully typed methods — no ABI import needed.
   *
   * ```ts
   * const nft   = await awarizon.erc721("0x...")
   * const owner = await nft.ownerOf(1n)
   * const uri   = await nft.tokenURI(1n)
   * await nft.transferFrom(from, to, 1n)
   * ```
   */
  async erc721(address: Address): Promise<Erc721Contract> {
    const instance = await this.contract({ address, abi: ERC721_ABI as unknown as Abi });
    return instance as unknown as Erc721Contract;
  }

  /**
   * Load an ERC-1155 multi-token contract with fully typed methods — no ABI import needed.
   *
   * ```ts
   * const items   = await awarizon.erc1155("0x...")
   * const balance = await items.balanceOf(userAddress, 42n)
   * const uri     = await items.uri(42n)
   * await items.safeTransferFrom(from, to, 42n, 1n, "0x")
   * ```
   */
  async erc1155(address: Address): Promise<Erc1155Contract> {
    const instance = await this.contract({ address, abi: ERC1155_ABI as unknown as Abi });
    return instance as unknown as Erc1155Contract;
  }

  // ─── Named Contract Registry ────────────────────────────────────────────────

  /**
   * Register a contract under a human-readable name.
   * After registering, use `awarizon.use(name)` anywhere instead of repeating
   * address + ABI every time.
   *
   * ```ts
   * awarizon.register("USDC",  { address: "0x...", abi: erc20Abi })
   * awarizon.register("Vault", { address: "0x...", abi: vaultAbi })
   *
   * const usdc  = await awarizon.use("USDC")
   * const vault = await awarizon.use("Vault")
   * ```
   */
  register(name: string, config: ContractRegistryEntry): this {
    this._registry.set(name, config);
    return this;
  }

  /**
   * Retrieve a previously registered contract by name.
   * Throws a descriptive error if the name was never registered.
   *
   * ```ts
   * const usdc = await awarizon.use("USDC")
   * await usdc.transfer(recipient, 100n)
   * ```
   */
  async use(name: string): Promise<ContractInstance> {
    const config = this._registry.get(name);
    if (!config) {
      const registered = [...this._registry.keys()].join(', ') || 'none';
      throw new Error(
        `[awarizon/web3] Contract "${name}" is not registered.\n` +
        `Call awarizon.register("${name}", { address, abi }) first.\n` +
        `Currently registered: ${registered}`,
      );
    }
    return this.contract(config);
  }

  /**
   * Remove a registered contract from the registry.
   *
   * ```ts
   * awarizon.unregister("USDC")
   * ```
   */
  unregister(name: string): this {
    this._registry.delete(name);
    return this;
  }

  /**
   * Return all registered contract names.
   */
  registeredContracts(): string[] {
    return [...this._registry.keys()];
  }

  // ─── Accessors ──────────────────────────────────────────────────────────────

  get chainId(): number {
    return this.chain.id;
  }

  get isConnected(): boolean {
    return this._engine.isConnected();
  }

  /**
   * Flush pending telemetry and stop background timers.
   * Call when tearing down a long-lived SDK instance (e.g. on server shutdown).
   */
  async destroy(): Promise<void> {
    await this._telemetry.destroy();
  }
}
