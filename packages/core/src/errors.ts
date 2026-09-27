export class NetworkMismatchError extends Error {
  readonly code = 'NETWORK_MISMATCH' as const;
  readonly expected: string;
  readonly got: string;

  constructor(expected: string | number, got: string | number) {
    super(`[awarizon/web3] Network mismatch: expected chain ID ${expected}, but wallet is on chain ID ${got}`);
    this.name = 'NetworkMismatchError';
    this.expected = String(expected);
    this.got = String(got);
  }
}

export class ProviderError extends Error {
  readonly code = 'PROVIDER_ERROR' as const;

  constructor(message: string) {
    super(`[awarizon/web3] Provider error: ${message}`);
    this.name = 'ProviderError';
  }
}

export class ContractNotLoadedError extends Error {
  readonly code = 'CONTRACT_NOT_LOADED' as const;

  constructor(address: string) {
    super(`[awarizon/web3] Contract at ${address} is not loaded. Call awarizon.contract({ address, abi }) first.`);
    this.name = 'ContractNotLoadedError';
  }
}

export class UnsupportedChainError extends Error {
  readonly code = 'UNSUPPORTED_CHAIN' as const;
  readonly chain: string;

  constructor(chain: string) {
    super(`[awarizon/web3] Unsupported chain: "${chain}". Pass a valid chain name or viem Chain object.`);
    this.name = 'UnsupportedChainError';
    this.chain = chain;
  }
}

export class ApiKeyRequiredError extends Error {
  readonly code = 'API_KEY_REQUIRED' as const;

  constructor() {
    super(
      '[awarizon/web3] An API key is required. Pass apiKey: "awz_live_..." to AwarizonWeb3({ ... }). ' +
      'Get yours at https://awarizon.com/dashboard/api-keys',
    );
    this.name = 'ApiKeyRequiredError';
  }
}

export class InvalidApiKeyError extends Error {
  readonly code = 'INVALID_API_KEY' as const;

  constructor(message = 'Invalid or revoked API key.') {
    super(`[awarizon/web3] ${message}`);
    this.name = 'InvalidApiKeyError';
  }
}
