/** Hosted list — served by jsDelivr from the SDK repo, so pushing to main updates every app. */
export const DEFAULT_ASSET_LIST_URLS = [
  'https://cdn.jsdelivr.net/gh/Awaizon-ltd/awarizon-sdk-core@main/token-lists/dist/awarizon.swaplist.min.json',
  'https://raw.githubusercontent.com/Awaizon-ltd/awarizon-sdk-core/main/token-lists/dist/awarizon.swaplist.min.json',
];

/** Native gas token sentinel on EVM chains (accepted by 0x and LI.FI). */
export const EVM_NATIVE = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
/** wSOL mint — used in the asset list to represent SOL. Jupiter wraps/unwraps automatically. */
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';
/** LI.FI's identifier for native (unwrapped) SOL. */
export const LIFI_NATIVE_SOL = '11111111111111111111111111111111';
export const SOLANA_CHAIN_ID = 501000101;

export const ZEROX_BASE_URL = 'https://api.0x.org';
export const LIFI_BASE_URL = 'https://li.quest/v1';
export const JUPITER_BASE_URL = 'https://api.jup.ag/swap/v1';
export const JUPITER_LITE_BASE_URL = 'https://lite-api.jup.ag/swap/v1';

/** Placeholder senders so providers return previews before a wallet connects. */
export const PREVIEW_EVM_ADDRESS = '0x000000000000000000000000000000000000dEaD';
// An ordinary (unfunded) wallet key — LI.FI rejects the system program as a recipient
export const PREVIEW_SVM_ADDRESS = 'vUCDNtFvjRQtV8Jdjo3mUH4zp7tdLHvhuXQgrCyd4A7';

export const DEFAULT_SLIPPAGE_BPS = 50;
export const QUOTE_TTL_MS = 30_000;
