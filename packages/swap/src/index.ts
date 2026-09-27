// ─── @awarizon/swap ───────────────────────────────────────────────────────────
// Multichain + cross-chain swaps: 0x (EVM), Jupiter (Solana) and LI.FI (bridges)
// behind one API. Tokens and chains come from a hosted list loaded at runtime,
// so new assets ship without an SDK release.

export { SwapClient } from './client';
export { AssetList } from './assetList';
export { evmSignerFromEip1193, evmSignerFromViem } from './signers';
export type { ExecuteOptions } from './execute';

export {
  SwapError, ProviderRequestError, NoRouteError, TokenNotFoundError, SignerMissingError, UserRejectedError, toSwapError,
} from './errors';

export {
  DEFAULT_ASSET_LIST_URLS, EVM_NATIVE, WSOL_MINT, SOLANA_CHAIN_ID, DEFAULT_SLIPPAGE_BPS,
} from './constants';

export {
  toBaseUnits, fromBaseUnits, formatAmount, isValidAddress, detectAddressType, isNativeToken, explorerTxLink, sameAddress,
} from './utils';

export type {
  ChainType, ProviderId, ChainInfo, Token, SwapList,
  QuoteRequest, Quote, QuotesResult, QuoteExecution, FeeCost, RouteStep,
  EvmSigner, SolanaSigner, Signers,
  ExecutionStage, ExecutionUpdate, ExecutionResult,
  IntegratorFee, SwapClientConfig,
} from './types';
