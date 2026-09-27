import {
  formatUnits,
  parseUnits,
  formatEther,
  parseEther,
  isAddress,
  type Address,
} from 'viem';

// Re-export viem formatting utilities so SDK consumers never need a second import
export { formatUnits, parseUnits, formatEther, parseEther, isAddress };

/**
 * Shorten an Ethereum address to `0x1234…5678` format.
 * @param chars Number of leading/trailing hex chars to show (default 4)
 */
export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 2 + chars)}…${address.slice(-chars)}`;
}

const EXPLORERS: Record<number, string> = {
  1:        'https://etherscan.io',
  11155111: 'https://sepolia.etherscan.io',
  8453:     'https://basescan.org',
  84532:    'https://sepolia.basescan.org',
  137:      'https://polygonscan.com',
  80002:    'https://amoy.polygonscan.com',
  42161:    'https://arbiscan.io',
  421614:   'https://sepolia.arbiscan.io',
  10:       'https://optimistic.etherscan.io',
  11155420: 'https://sepolia-optimism.etherscan.io',
  56:       'https://bscscan.com',
  97:       'https://testnet.bscscan.com',
  43114:    'https://snowtrace.io',
  43113:    'https://testnet.snowtrace.io',
  59144:    'https://lineascan.build',
  59141:    'https://sepolia.lineascan.build',
  7777777:  'https://explorer.zora.energy',
  534352:   'https://scrollscan.com',
  5000:     'https://mantlescan.info',
  42220:    'https://celoscan.io',
  100:      'https://gnosisscan.io',
};

/**
 * Return the block explorer URL for a transaction hash or address.
 */
export function getExplorerUrl(
  hashOrAddress: string,
  chainId: number,
  type: 'tx' | 'address' | 'token' = 'tx',
): string {
  const base = EXPLORERS[chainId] ?? 'https://etherscan.io';
  return `${base}/${type}/${hashOrAddress}`;
}

/**
 * Format a Unix timestamp (seconds) to a human-readable local date string.
 */
export function formatTimestamp(unixSeconds: number | bigint): string {
  const ms = Number(unixSeconds) * 1000;
  return new Date(ms).toLocaleString();
}

/**
 * Format a raw ERC-20 balance bigint into a human-readable string.
 * Defaults to 18 decimals (ETH/standard ERC-20).
 *
 * @example
 * formatTokenAmount(1000000n, 6)  // → "1.000000" (USDC)
 * formatTokenAmount(1500000000000000000n) // → "1.500000000000000000" (ETH)
 */
export function formatTokenAmount(value: bigint, decimals = 18, precision?: number): string {
  const formatted = formatUnits(value, decimals);
  if (precision == null) return formatted;
  return parseFloat(formatted).toFixed(precision);
}
