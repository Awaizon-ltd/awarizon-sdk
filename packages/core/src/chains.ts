import {
  mainnet,
  base,
  baseSepolia,
  polygon,
  polygonAmoy,
  arbitrum,
  arbitrumSepolia,
  optimism,
  optimismSepolia,
  bsc,
  bscTestnet,
  avalanche,
  avalancheFuji,
  sepolia,
  zora,
  linea,
  lineaSepolia,
  scroll,
  mantle,
  celo,
  gnosis,
  fantom,
  moonbeam,
} from 'viem/chains';
import { fallback, http, webSocket, type Transport } from 'viem';
import type { Chain } from 'viem';

// ─── Chain registry (as const → SupportedChain type is derived from keys) ────
//
// Using `as const satisfies Record<string, Chain>` so TypeScript preserves the
// literal key names. `SupportedChain = keyof typeof CHAIN_MAP` becomes a union
// of every string alias the SDK accepts — IDEs autocomplete it when the user
// types `chain: "..."` in their config.

const CHAIN_MAP = {
  // ── Ethereum ─────────────────────────────────────────────────────────────────
  mainnet,
  ethereum:               mainnet,
  eth:                    mainnet,

  // ── Ethereum testnets ─────────────────────────────────────────────────────────
  sepolia,
  'eth-sepolia':          sepolia,

  // ── Base ──────────────────────────────────────────────────────────────────────
  base,
  'base-mainnet':         base,

  // ── Base Sepolia (testnet) ────────────────────────────────────────────────────
  'base-sepolia':         baseSepolia,
  baseSepolia,

  // ── Polygon ───────────────────────────────────────────────────────────────────
  polygon,
  matic:                  polygon,

  // ── Polygon Amoy (testnet) ────────────────────────────────────────────────────
  amoy:                   polygonAmoy,
  'polygon-amoy':         polygonAmoy,
  polygonAmoy,

  // ── Arbitrum ──────────────────────────────────────────────────────────────────
  arbitrum,
  'arbitrum-one':         arbitrum,

  // ── Arbitrum Sepolia (testnet) ────────────────────────────────────────────────
  'arbitrum-sepolia':     arbitrumSepolia,
  arbitrumSepolia,

  // ── Optimism ──────────────────────────────────────────────────────────────────
  optimism,
  op:                     optimism,

  // ── Optimism Sepolia (testnet) ────────────────────────────────────────────────
  'optimism-sepolia':     optimismSepolia,
  optimismSepolia,

  // ── BNB / BSC ─────────────────────────────────────────────────────────────────
  bsc,
  bnb:                    bsc,
  'binance-smart-chain':  bsc,

  // ── BSC testnet ───────────────────────────────────────────────────────────────
  'bsc-testnet':          bscTestnet,
  bscTestnet,

  // ── Avalanche ─────────────────────────────────────────────────────────────────
  avalanche,
  avax:                   avalanche,

  // ── Avalanche Fuji (testnet) ──────────────────────────────────────────────────
  'avalanche-fuji':       avalancheFuji,
  fuji:                   avalancheFuji,
  avalancheFuji,

  // ── Linea ─────────────────────────────────────────────────────────────────────
  linea,

  // ── Linea Sepolia (testnet) ───────────────────────────────────────────────────
  'linea-sepolia':        lineaSepolia,
  lineaSepolia,

  // ── Other L2s ─────────────────────────────────────────────────────────────────
  zora,
  scroll,
  mantle,
  celo,
  gnosis,
  xdai:                   gnosis,
  fantom,
  moonbeam,
} as const satisfies Record<string, Chain>;

/**
 * All chain string identifiers accepted by the SDK.
 *
 * Use this in the `chain` / `chains` config — your IDE will autocomplete every
 * valid alias:
 *
 * ```ts
 * import { AwarizonWeb3 } from "@awarizon/web3"
 *
 * const awarizon = new AwarizonWeb3({
 *   chains: ["base", "ethereum", "polygon"],   // ← autocomplete here
 *   apiKey: "awz_live_...",
 * })
 * ```
 */
export type SupportedChain = keyof typeof CHAIN_MAP;

// Public registry — widened to Record<string, Chain> so runtime lookups remain
// flexible (passing custom aliases, chain objects, etc.).
export const CHAINS: Record<string, Chain> = CHAIN_MAP as Record<string, Chain>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const _chainAliases = Object.keys(CHAINS).sort().join(', ');

/**
 * Resolve a chain string identifier or a viem Chain object to a Chain.
 *
 * @example
 * resolveChain("base")        // → Chain object for Base
 * resolveChain(base)          // → same Chain object, passthrough
 * resolveChain("unknown")     // → throws Error
 */
export function resolveChain(chain: Chain | string): Chain {
  if (typeof chain === 'object' && 'id' in chain) return chain;
  if (typeof chain === 'string') {
    const resolved = CHAINS[chain.toLowerCase()] ?? CHAINS[chain];
    if (!resolved) {
      throw new Error(
        `[awarizon/web3] Unsupported chain: "${chain}".\n` +
        `Available chains: ${_chainAliases}`,
      );
    }
    return resolved;
  }
  throw new TypeError(`[awarizon/web3] chain must be a string or Chain object, got: ${typeof chain}`);
}

/** Returns all unique supported Chain objects (deduped by chain ID). */
export function getSupportedChainIds(): number[] {
  const seen = new Set<number>();
  return Object.values(CHAINS)
    .filter(c => { if (seen.has(c.id)) return false; seen.add(c.id); return true; })
    .map(c => c.id);
}

/**
 * Resolve a chain by its numeric ID. Returns undefined for unknown chains.
 * @example resolveChainById(8453)  // → base Chain object
 */
export function resolveChainById(id: number): Chain | undefined {
  return Object.values(CHAINS).find(c => c.id === id);
}

// ─── Chain block times ────────────────────────────────────────────────────────
//
// Approximate average block time in milliseconds per chain.
// Used by useRead() to set a sensible default pollingInterval when none is given.

export const CHAIN_BLOCK_TIMES: Record<number, number> = {
  1:      12_000,  // Ethereum mainnet
  11155111: 12_000, // Sepolia
  8453:    2_000,  // Base
  84532:   2_000,  // Base Sepolia
  137:     2_000,  // Polygon
  80002:   2_000,  // Polygon Amoy
  42161:   300,    // Arbitrum One
  421614:  300,    // Arbitrum Sepolia
  10:      2_000,  // Optimism
  11155420: 2_000, // Optimism Sepolia
  56:      3_000,  // BSC
  97:      3_000,  // BSC Testnet
  43114:   2_000,  // Avalanche C-Chain
  43113:   2_000,  // Avalanche Fuji
  59144:   2_000,  // Linea
  59141:   2_000,  // Linea Sepolia
  7777777: 2_000,  // Zora
  534352:  3_000,  // Scroll
  5000:    2_000,  // Mantle
  42220:   5_000,  // Celo
  100:     5_000,  // Gnosis
  250:     2_000,  // Fantom
  1284:    12_000, // Moonbeam
};

// ─── Fallback RPC registry ────────────────────────────────────────────────────

const FALLBACK_RPCS: Record<number, string> = {
  5000:  'https://mantle-mainnet.public.blastapi.io',
  42220: 'https://celo.drpc.org',
  100:   'https://gnosis.drpc.org',
  250:   'https://rpc.fantom.network',
  1284:  'https://moonbeam.drpc.org',
};

/**
 * Build the viem Transport for a chain.
 * Uses a fallback transport for chains with unreliable default RPCs.
 */
export function getChainTransport(chain: Chain, rpcUrlOverride?: string): Transport {
  if (rpcUrlOverride) {
    // Detect WebSocket URL and use WS transport for real-time event delivery
    if (rpcUrlOverride.startsWith('ws://') || rpcUrlOverride.startsWith('wss://')) {
      return webSocket(rpcUrlOverride);
    }
    return http(rpcUrlOverride);
  }
  const fallbackUrl = FALLBACK_RPCS[chain.id];
  if (fallbackUrl) {
    return fallback([http(chain.rpcUrls.default.http[0]), http(fallbackUrl)]);
  }
  return http();
}
