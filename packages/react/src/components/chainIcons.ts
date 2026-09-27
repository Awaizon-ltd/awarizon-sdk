const CL  = 'https://cryptologos.cc/logos';
const CLI = 'https://logos.cryptologos.io';
const CG  = 'https://assets.coingecko.com/coins/images';
const CGN = 'https://coin-images.coingecko.com/coins/images';

export const CHAIN_LOGO_URIS: Record<number, readonly string[]> = {
  // Ethereum
  1:        [`${CL}/ethereum-eth-logo.png`,       `${CG}/279/small/ethereum.png`],
  5:        [`${CL}/ethereum-eth-logo.png`,       `${CG}/279/small/ethereum.png`],
  11155111: [`${CL}/ethereum-eth-logo.png`,       `${CG}/279/small/ethereum.png`],
  17000:    [`${CL}/ethereum-eth-logo.png`,       `${CG}/279/small/ethereum.png`],
  // BNB Chain
  56:       [`${CL}/bnb-bnb-logo.png`,            `${CG}/825/small/bnb-icon2_2x.png`],
  97:       [`${CL}/bnb-bnb-logo.png`,            `${CG}/825/small/bnb-icon2_2x.png`],
  // Polygon
  137:      [`${CL}/polygon-matic-logo.png`,      `${CG}/4713/small/matic-token-icon.png`],
  80001:    [`${CL}/polygon-matic-logo.png`,      `${CG}/4713/small/matic-token-icon.png`],
  80002:    [`${CL}/polygon-matic-logo.png`,      `${CG}/4713/small/matic-token-icon.png`],
  // Arbitrum
  42161:    [`${CL}/arbitrum-arb-logo.png`,       `${CG}/16547/small/photo_2023-03-29_21.47.00.jpeg`],
  421614:   [`${CL}/arbitrum-arb-logo.png`,       `${CG}/16547/small/photo_2023-03-29_21.47.00.jpeg`],
  // Optimism
  10:       [`${CL}/optimism-op-logo.png`,        `${CG}/25244/small/Optimism.png`],
  11155420: [`${CL}/optimism-op-logo.png`,        `${CG}/25244/small/Optimism.png`],
  // Avalanche
  43114:    [`${CL}/avalanche-avax-logo.png`,     `${CG}/12559/small/Avalanche_Circle_RedWhite_Trans.png`],
  43113:    [`${CL}/avalanche-avax-logo.png`,     `${CG}/12559/small/Avalanche_Circle_RedWhite_Trans.png`],
  // Base  (distinct chain logo; ETH as ultimate fallback)
  8453:     [`${CGN}/33890/small/base_symbol_blue.png`, `${CG}/33890/small/base_symbol_blue.png`, `${CL}/ethereum-eth-logo.png`],
  84532:    [`${CGN}/33890/small/base_symbol_blue.png`, `${CG}/33890/small/base_symbol_blue.png`, `${CL}/ethereum-eth-logo.png`],
  // Ronin
  2020:     [`${CL}/ronin-ron-logo.png`,          `${CG}/20009/small/ronin.jpg`],
  // Sonic
  146:      [`${CL}/sonic-s-logo.png`,            `${CGN}/38750/small/sonic_ftm_logo.jpg`],
  // ZetaChain
  7000:     [`${CL}/zetachain-zeta-logo.png`,     `${CGN}/26718/small/zetachain.jpg`],
  // Berachain
  80094:    [`${CGN}/31617/small/token-berachain.png`],
  // ApeChain
  33139:    [`${CL}/apecoin-ape-logo.png`,        `${CG}/24383/small/apecoin.jpg`],
  // HyperLiquid
  999:      [`${CLI}/hyperliquid-hype-logo.png`,  `${CGN}/50882/small/hyperliquid.jpg`],
};

export const CHAIN_ICONS: Record<number, string> = Object.fromEntries(
  Object.entries(CHAIN_LOGO_URIS).map(([id, urls]) => [Number(id), urls[0]]),
);

export const CHAIN_NAMES: Record<number, string> = {
  1:        'Ethereum',
  5:        'Goerli',
  11155111: 'Sepolia',
  17000:    'Holesky',
  56:       'BNB Chain',
  97:       'BNB Testnet',
  137:      'Polygon',
  80001:    'Mumbai',
  80002:    'Amoy',
  42161:    'Arbitrum One',
  421614:   'Arbitrum Sepolia',
  10:       'Optimism',
  11155420: 'OP Sepolia',
  43114:    'Avalanche',
  43113:    'Fuji',
  8453:     'Base',
  84532:    'Base Sepolia',
  2020:     'Ronin',
  146:      'Sonic',
  7000:     'ZetaChain',
  80094:    'Berachain',
  33139:    'ApeChain',
  999:      'HyperLiquid',
};

export const CHAIN_NATIVE_SYMBOLS: Record<number, string> = {
  1: 'ETH', 5: 'ETH', 11155111: 'ETH', 17000: 'ETH',
  56: 'BNB', 97: 'BNB',
  137: 'POL', 80001: 'POL', 80002: 'POL',
  42161: 'ETH', 421614: 'ETH',
  10: 'ETH', 11155420: 'ETH',
  43114: 'AVAX', 43113: 'AVAX',
  8453: 'ETH', 84532: 'ETH',
  2020: 'RON',
  146: 'S',
  7000: 'ZETA',
  80094: 'BERA',
  33139: 'APE',
  999: 'HYPE',
};

export function getChainIcon(chainId: number): string | undefined {
  return CHAIN_ICONS[chainId];
}

export function getChainName(chainId: number): string {
  return CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;
}

export function getChainNativeSymbol(chainId: number): string {
  return CHAIN_NATIVE_SYMBOLS[chainId] ?? 'ETH';
}
