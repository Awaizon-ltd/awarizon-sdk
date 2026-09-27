// ─── Asset list ───────────────────────────────────────────────────────────────

export type ChainType = 'evm' | 'svm';

export type ProviderId = 'zeroEx' | 'jupiter' | 'lifi';

export interface ChainInfo {
  /** Canonical chain id used throughout the SDK (Solana = 501000101). */
  chainId: number;
  key: string;
  name: string;
  type: ChainType;
  logoURI?: string;
  explorerUrl?: string;
  rpcUrls: string[];
  nativeCurrency: {
    name: string;
    symbol: string;
    decimals: number;
    /** Set when the native asset is itself a token contract (Celo, Tempo, Solana wSOL). */
    address?: string;
    logoURI?: string;
  };
  /** Which aggregators serve this chain, with each provider's own chain id. */
  providers: Partial<Record<ProviderId, { chainId?: number | string }>>;
  testnet?: boolean;
  disabled?: boolean;
}

export interface Token {
  chainId: number;
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  tags?: string[];
}

/** Superset of the Uniswap Token List schema with an extra `chains` array. */
export interface SwapList {
  name: string;
  timestamp: string;
  version: { major: number; minor: number; patch: number };
  schema?: number;
  chains: ChainInfo[];
  tokens: Token[];
}

// ─── Quotes ───────────────────────────────────────────────────────────────────

export interface QuoteRequest {
  fromChainId: number;
  toChainId: number;
  fromToken: string;
  toToken: string;
  /** Base units (wei / lamports) as a decimal string. */
  amount: string;
  /** Sender. Optional for previews; required to execute. */
  fromAddress?: string;
  /** Recipient. Defaults to fromAddress; required when chain types differ. */
  toAddress?: string;
  /** Slippage in basis points (50 = 0.5%). */
  slippageBps?: number;
  /** Restrict to specific providers. */
  providers?: ProviderId[];
  signal?: AbortSignal;
}

export interface FeeCost {
  name: string;
  amount: string;
  token?: Pick<Token, 'symbol' | 'decimals' | 'address'>;
  amountUSD?: number;
  included?: boolean;
}

export interface RouteStep {
  type: 'swap' | 'bridge' | 'fee' | 'other';
  tool: string;
  toolLogoURI?: string;
  fromChainId: number;
  toChainId: number;
  percent?: number;
}

/** Everything a provider needs to turn a quote into a signed transaction. */
export type QuoteExecution =
  | {
      kind: 'evm';
      chainId: number;
      /** Undefined for indicative quotes — refreshed from the provider at execute time. */
      tx?: { to: string; data: string; value: string; gas?: string };
      /** Spender that must be approved for `fromToken` (ERC-20 only). */
      approvalAddress?: string;
    }
  | {
      kind: 'svm';
      /** Base64 serialized VersionedTransaction, when the provider returns one with the quote. */
      serializedTx?: string;
    };

export interface Quote {
  id: string;
  provider: ProviderId;
  request: QuoteRequest;
  fromToken: Token;
  toToken: Token;
  fromAmount: string;
  toAmount: string;
  toAmountMin: string;
  priceImpactPct?: number;
  estimatedDurationSec?: number;
  gasCostUSD?: number;
  fromAmountUSD?: number;
  toAmountUSD?: number;
  fees: FeeCost[];
  steps: RouteStep[];
  crossChain: boolean;
  execution: QuoteExecution;
  /** True when the quote was fetched without a sender and must be refreshed before signing. */
  indicative: boolean;
  expiresAt: number;
  /** Raw provider response for advanced consumers. */
  raw: unknown;
}

export interface QuotesResult {
  best: Quote | null;
  quotes: Quote[];
  errors: { provider: ProviderId; error: Error }[];
}

// ─── Signers ──────────────────────────────────────────────────────────────────

export interface EvmSigner {
  getAddress(): Promise<string>;
  getChainId(): Promise<number>;
  switchChain(chainId: number): Promise<void>;
  sendTransaction(tx: { to: string; data: string; value?: string; gas?: string; chainId: number }): Promise<string>;
}

/** Shape shared by @solana/wallet-adapter, Phantom's `window.solana`, Backpack, etc. */
export interface SolanaSigner {
  publicKey: string | { toBase58(): string } | null;
  signTransaction?<T>(tx: T): Promise<T>;
  signAndSendTransaction?<T>(tx: T): Promise<{ signature: string } | string>;
}

export interface Signers {
  evm?: EvmSigner;
  solana?: SolanaSigner;
}

// ─── Execution ────────────────────────────────────────────────────────────────

export type ExecutionStage =
  | 'preparing'
  | 'switching-chain'
  | 'approving'
  | 'approved'
  | 'signing'
  | 'submitted'
  | 'confirming'
  | 'bridging'
  | 'done'
  | 'failed';

export interface ExecutionUpdate {
  stage: ExecutionStage;
  message: string;
  txHash?: string;
  txLink?: string;
  receivingTxHash?: string;
  receivingTxLink?: string;
}

export interface ExecutionResult {
  status: 'done' | 'failed';
  txHash: string;
  txLink?: string;
  receivingTxHash?: string;
  receivingTxLink?: string;
  toAmount?: string;
}

// ─── Config ───────────────────────────────────────────────────────────────────

export interface IntegratorFee {
  /** Fee in basis points taken from the swap (e.g. 30 = 0.3%). */
  bps: number;
  /** EVM address that receives 0x fees. */
  evmRecipient?: string;
  /** Jupiter referral token account (see Jupiter docs: `feeAccount`). */
  solanaFeeAccount?: string;
}

export interface SwapClientConfig {
  /** One or more URLs for the hosted asset list — tried in order. */
  assetListUrl?: string | string[];
  /** Inline list (skips fetching). Useful for tests and SSR. */
  assetList?: SwapList;
  /** How long a fetched list is considered fresh. Default 1h. */
  assetListTtlMs?: number;

  /** Label sent to LI.FI (`integrator`) — needed for fee collection. */
  integrator?: string;
  fee?: IntegratorFee;

  zeroEx?: { apiKey?: string; baseUrl?: string };
  lifi?: { apiKey?: string; baseUrl?: string };
  jupiter?: { apiKey?: string; baseUrl?: string };

  /** Override RPC URLs per chain id (the asset list's public RPCs are used otherwise). */
  rpcUrls?: Record<number, string>;
  defaultSlippageBps?: number;
  fetch?: typeof fetch;
}
