// ─── Token Metadata Library ───────────────────────────────────────────────────
// Pre-built image URLs for common EVM tokens (~55 entries).
// Primary:        CryptoLogos.cc / CryptoLogos.io  (fast CDN, no API key)
// Secondary:      CoinGecko assets CDN             (comprehensive, always works)
// Final fallback: colored letter avatar            (no network needed)
//
// logoURIs are tried in order; onError in TokenIcon advances to the next URL.

export interface TokenMeta {
  symbol:      string;
  name:        string;
  coingeckoId: string;
  color:       string;
  decimals:    number;
  logoURIs:    readonly string[];
}

// CDN base URLs
const CL  = 'https://cryptologos.cc/logos';          // cryptologos.cc  (most tokens)
const CLI = 'https://logos.cryptologos.io';           // cryptologos.io  (newer tokens)
const CG  = 'https://assets.coingecko.com/coins/images';
const CGN = 'https://coin-images.coingecko.com/coins/images'; // newer CoinGecko CDN

export const TOKEN_METADATA: Readonly<Record<string, TokenMeta>> = {

  // ── Native / Major ──────────────────────────────────────────────────────────

  ETH: {
    symbol: 'ETH', name: 'Ethereum', coingeckoId: 'ethereum',
    color: '#627EEA', decimals: 18,
    logoURIs: [`${CL}/ethereum-eth-logo.png`, `${CG}/279/small/ethereum.png`],
  },

  BTC: {
    symbol: 'BTC', name: 'Bitcoin', coingeckoId: 'bitcoin',
    color: '#F7931A', decimals: 8,
    logoURIs: [`${CL}/bitcoin-btc-logo.png`, `${CG}/1/small/bitcoin.png`],
  },

  BNB: {
    symbol: 'BNB', name: 'BNB', coingeckoId: 'binancecoin',
    color: '#F3BA2F', decimals: 18,
    logoURIs: [`${CL}/bnb-bnb-logo.png`, `${CG}/825/small/bnb-icon2_2x.png`],
  },

  // Polygon — rebranded from MATIC to POL in 2024
  POL: {
    symbol: 'POL', name: 'Polygon', coingeckoId: 'matic-network',
    color: '#8247E5', decimals: 18,
    logoURIs: [`${CG}/4713/small/matic-token-icon.png`],
  },

  // Keep MATIC as alias for wallets/DEXs still using the old ticker
  MATIC: {
    symbol: 'MATIC', name: 'Polygon (MATIC)', coingeckoId: 'matic-network',
    color: '#8247E5', decimals: 18,
    logoURIs: [`${CG}/4713/small/matic-token-icon.png`],
  },

  AVAX: {
    symbol: 'AVAX', name: 'Avalanche', coingeckoId: 'avalanche-2',
    color: '#E84142', decimals: 18,
    logoURIs: [`${CG}/12559/small/Avalanche_Circle_RedWhite_Trans.png`],
  },

  FTM: {
    symbol: 'FTM', name: 'Fantom', coingeckoId: 'fantom',
    color: '#1969FF', decimals: 18,
    logoURIs: [`${CG}/4001/small/fantom.png`],
  },

  SOL: {
    symbol: 'SOL', name: 'Solana', coingeckoId: 'solana',
    color: '#9945FF', decimals: 9,
    logoURIs: [`${CG}/4128/small/solana.png`],
  },

  // ── Hyperliquid ──────────────────────────────────────────────────────────────

  HYPE: {
    symbol: 'HYPE', name: 'Hyperliquid', coingeckoId: 'hyperliquid',
    color: '#00E5BF', decimals: 8,
    logoURIs: [
      `${CLI}/hyperliquid-hype-logo.png`,
      `${CGN}/50882/small/hyperliquid.jpg`,
    ],
  },

  // ── Stablecoins ──────────────────────────────────────────────────────────────

  USDC: {
    symbol: 'USDC', name: 'USD Coin', coingeckoId: 'usd-coin',
    color: '#2775CA', decimals: 6,
    logoURIs: [`${CG}/6319/small/usdc.png`],
  },

  USDT: {
    symbol: 'USDT', name: 'Tether', coingeckoId: 'tether',
    color: '#26A17B', decimals: 6,
    logoURIs: [`${CG}/325/small/Tether.png`],
  },

  DAI: {
    symbol: 'DAI', name: 'Dai', coingeckoId: 'dai',
    color: '#F5AC37', decimals: 18,
    logoURIs: [`${CL}/multi-collateral-dai-dai-logo.png`, `${CG}/9956/small/Badge_Dai.png`],
  },

  USDE: {
    symbol: 'USDE', name: 'Ethena USDe', coingeckoId: 'ethena-usde',
    color: '#1A1A2E', decimals: 18,
    logoURIs: [`${CGN}/33613/small/USDE.png`],
  },

  PYUSD: {
    symbol: 'PYUSD', name: 'PayPal USD', coingeckoId: 'paypal-usd',
    color: '#003087', decimals: 6,
    logoURIs: [`${CGN}/32891/small/pyusd.png`],
  },

  FRAX: {
    symbol: 'FRAX', name: 'Frax', coingeckoId: 'frax',
    color: '#000000', decimals: 18,
    logoURIs: [`${CG}/13422/small/FRAX_icon.png`],
  },

  LUSD: {
    symbol: 'LUSD', name: 'Liquity USD', coingeckoId: 'liquity-usd',
    color: '#745DDF', decimals: 18,
    logoURIs: [`${CG}/14666/small/Group_3.png`],
  },

  // ── Staked / Wrapped ─────────────────────────────────────────────────────────

  WETH: {
    symbol: 'WETH', name: 'Wrapped Ether', coingeckoId: 'weth',
    color: '#627EEA', decimals: 18,
    logoURIs: [`${CG}/2518/small/weth.png`],
  },

  WBTC: {
    symbol: 'WBTC', name: 'Wrapped Bitcoin', coingeckoId: 'wrapped-bitcoin',
    color: '#F09242', decimals: 8,
    logoURIs: [`${CG}/7598/small/wrapped_bitcoin_wbtc.png`],
  },

  STETH: {
    symbol: 'STETH', name: 'Lido Staked ETH', coingeckoId: 'staked-ether',
    color: '#00A3FF', decimals: 18,
    logoURIs: [`${CG}/13442/small/steth_logo.png`],
  },

  CBETH: {
    symbol: 'CBETH', name: 'Coinbase Staked ETH', coingeckoId: 'coinbase-wrapped-staked-eth',
    color: '#0052FF', decimals: 18,
    logoURIs: [`${CGN}/27008/small/cbeth.png`],
  },

  RETH: {
    symbol: 'RETH', name: 'Rocket Pool ETH', coingeckoId: 'rocket-pool-eth',
    color: '#E8711A', decimals: 18,
    logoURIs: [`${CG}/20764/small/reth.png`],
  },

  // ── L2 Tokens ────────────────────────────────────────────────────────────────

  ARB: {
    symbol: 'ARB', name: 'Arbitrum', coingeckoId: 'arbitrum',
    color: '#12AAFF', decimals: 18,
    logoURIs: [`${CG}/16547/small/photo_2023-03-29_21.47.00.jpeg`],
  },

  OP: {
    symbol: 'OP', name: 'Optimism', coingeckoId: 'optimism',
    color: '#FF0420', decimals: 18,
    logoURIs: [`${CG}/25244/small/Optimism.png`],
  },

  ZK: {
    symbol: 'ZK', name: 'zkSync', coingeckoId: 'zksync',
    color: '#8C8DFC', decimals: 18,
    logoURIs: [`${CGN}/35997/small/ZK-2-GOLD.jpeg`],
  },

  STRK: {
    symbol: 'STRK', name: 'Starknet', coingeckoId: 'starknet',
    color: '#EC796B', decimals: 18,
    logoURIs: [`${CGN}/26433/small/starknet.png`],
  },

  IMX: {
    symbol: 'IMX', name: 'Immutable X', coingeckoId: 'immutable-x',
    color: '#1BAFF1', decimals: 18,
    logoURIs: [`${CG}/17233/small/immutableX-symbol-BLK-RGB.png`],
  },

  METIS: {
    symbol: 'METIS', name: 'Metis', coingeckoId: 'metis-token',
    color: '#00D1FF', decimals: 18,
    logoURIs: [`${CG}/15395/small/METIS.png`],
  },

  // ── DeFi Blue Chips ──────────────────────────────────────────────────────────

  LINK: {
    symbol: 'LINK', name: 'Chainlink', coingeckoId: 'chainlink',
    color: '#2A5ADA', decimals: 18,
    logoURIs: [`${CL}/chainlink-link-logo.png`, `${CG}/877/small/chainlink-new-logo.png`],
  },

  UNI: {
    symbol: 'UNI', name: 'Uniswap', coingeckoId: 'uniswap',
    color: '#FF007A', decimals: 18,
    logoURIs: [`${CL}/uniswap-uni-logo.png`, `${CG}/12504/small/uniswap-logo.png`],
  },

  AAVE: {
    symbol: 'AAVE', name: 'Aave', coingeckoId: 'aave',
    color: '#B6509E', decimals: 18,
    logoURIs: [`${CL}/aave-aave-logo.png`, `${CG}/12645/small/AAVE.png`],
  },

  MKR: {
    symbol: 'MKR', name: 'Maker', coingeckoId: 'maker',
    color: '#1AAB9B', decimals: 18,
    logoURIs: [`${CG}/1364/small/Mark_Maker.png`],
  },

  SNX: {
    symbol: 'SNX', name: 'Synthetix', coingeckoId: 'havven',
    color: '#00D1FF', decimals: 18,
    logoURIs: [`${CG}/3406/small/SNX.png`],
  },

  CRV: {
    symbol: 'CRV', name: 'Curve DAO', coingeckoId: 'curve-dao-token',
    color: '#F7931A', decimals: 18,
    logoURIs: [`${CG}/12124/small/Curve.png`],
  },

  LDO: {
    symbol: 'LDO', name: 'Lido DAO', coingeckoId: 'lido-dao',
    color: '#00A3FF', decimals: 18,
    logoURIs: [`${CG}/13573/small/Lido_DAO.png`],
  },

  RPL: {
    symbol: 'RPL', name: 'Rocket Pool', coingeckoId: 'rocket-pool',
    color: '#E8711A', decimals: 18,
    logoURIs: [`${CG}/2090/small/rocket_pool_(RPL).png`],
  },

  BAL: {
    symbol: 'BAL', name: 'Balancer', coingeckoId: 'balancer',
    color: '#1E1E1E', decimals: 18,
    logoURIs: [`${CL}/balancer-bal-logo.png`, `${CG}/5728/small/Balancer.png`],
  },

  COMP: {
    symbol: 'COMP', name: 'Compound', coingeckoId: 'compound-governance-token',
    color: '#00D395', decimals: 18,
    logoURIs: [`${CL}/compound-comp-logo.png`, `${CG}/10775/small/COMP.png`],
  },

  YFI: {
    symbol: 'YFI', name: 'Yearn Finance', coingeckoId: 'yearn-finance',
    color: '#0657F9', decimals: 18,
    logoURIs: [`${CL}/yearn-finance-yfi-logo.png`, `${CG}/11849/small/yfi-192x192.png`],
  },

  SUSHI: {
    symbol: 'SUSHI', name: 'SushiSwap', coingeckoId: 'sushi',
    color: '#FA52A0', decimals: 18,
    logoURIs: [`${CG}/12271/small/512x512_Logo_no_chop.png`],
  },

  '1INCH': {
    symbol: '1INCH', name: '1inch', coingeckoId: '1inch',
    color: '#D82122', decimals: 18,
    logoURIs: [`${CL}/1inch-1inch-logo.png`, `${CG}/13469/small/1inch-token.png`],
  },

  PENDLE: {
    symbol: 'PENDLE', name: 'Pendle', coingeckoId: 'pendle',
    color: '#4B96FF', decimals: 18,
    logoURIs: [`${CGN}/29220/small/pendle-thumbnail-square-blue-transparent.png`],
  },

  GRT: {
    symbol: 'GRT', name: 'The Graph', coingeckoId: 'the-graph',
    color: '#6646EC', decimals: 18,
    logoURIs: [`${CG}/13397/small/Graph_Token.png`],
  },

  ENS: {
    symbol: 'ENS', name: 'ENS', coingeckoId: 'ethereum-name-service',
    color: '#5284FF', decimals: 18,
    logoURIs: [`${CG}/19785/small/acatxTm8_400x400.jpg`],
  },

  CVX: {
    symbol: 'CVX', name: 'Convex Finance', coingeckoId: 'convex-finance',
    color: '#3A3A3A', decimals: 18,
    logoURIs: [`${CL}/convex-finance-cvx-logo.png`, `${CG}/15585/small/convex.png`],
  },

  GMX: {
    symbol: 'GMX', name: 'GMX', coingeckoId: 'gmx',
    color: '#2D42FC', decimals: 18,
    logoURIs: [`${CG}/18323/small/Screenshot_2022-10-20_at_00.47.12.png`],
  },

  DYDX: {
    symbol: 'DYDX', name: 'dYdX', coingeckoId: 'dydx-chain',
    color: '#6966FF', decimals: 18,
    logoURIs: [`${CGN}/37552/small/dydx.jpg`],
  },

  ENA: {
    symbol: 'ENA', name: 'Ethena', coingeckoId: 'ethena',
    color: '#1A1A2E', decimals: 18,
    logoURIs: [`${CGN}/36530/small/ethena.png`],
  },

  // ── Meme / Culture tokens ─────────────────────────────────────────────────────

  SHIB: {
    symbol: 'SHIB', name: 'Shiba Inu', coingeckoId: 'shiba-inu',
    color: '#FFA409', decimals: 18,
    logoURIs: [`${CG}/11939/small/shiba.png`],
  },

  DOGE: {
    symbol: 'DOGE', name: 'Dogecoin', coingeckoId: 'dogecoin',
    color: '#C2A633', decimals: 8,
    logoURIs: [`${CL}/dogecoin-doge-logo.png`, `${CG}/5/small/dogecoin.png`],
  },

  PEPE: {
    symbol: 'PEPE', name: 'Pepe', coingeckoId: 'pepe',
    color: '#4CAF50', decimals: 18,
    logoURIs: [`${CGN}/29850/small/pepe-token.jpeg`],
  },

  WLD: {
    symbol: 'WLD', name: 'Worldcoin', coingeckoId: 'worldcoin-wld',
    color: '#000000', decimals: 18,
    logoURIs: [`${CGN}/31069/small/worldcoin.jpeg`],
  },

  APE: {
    symbol: 'APE', name: 'ApeCoin', coingeckoId: 'apecoin',
    color: '#0054F7', decimals: 18,
    logoURIs: [`${CG}/24383/small/APE.jpg`],
  },

  BLUR: {
    symbol: 'BLUR', name: 'Blur', coingeckoId: 'blur',
    color: '#FF6700', decimals: 18,
    logoURIs: [`${CGN}/28453/small/blur.png`],
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Count of tokens in the static library. */
export const TOKEN_METADATA_COUNT = Object.keys(TOKEN_METADATA).length;

/** Returns the first logo URI for the given symbol, or empty string if unknown. */
export function getTokenLogo(symbol: string, index = 0): string {
  return TOKEN_METADATA[symbol]?.logoURIs[index] ?? '';
}

/** Returns the brand color for a token, or a neutral fallback. */
export function getTokenColor(symbol: string): string {
  return TOKEN_METADATA[symbol]?.color ?? '#4B5563';
}

/** Returns metadata for a token, or undefined if not in the library. */
export function getTokenMeta(symbol: string): TokenMeta | undefined {
  return TOKEN_METADATA[symbol];
}
