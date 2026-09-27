import type { ProviderId } from './types';

export class SwapError extends Error {
  constructor(message: string, public readonly code: string, public readonly cause?: unknown) {
    super(message);
    this.name = 'SwapError';
  }
}

export class ProviderRequestError extends SwapError {
  constructor(public readonly provider: ProviderId, message: string, public readonly status?: number, cause?: unknown) {
    super(`[${provider}] ${message}`, 'PROVIDER_ERROR', cause);
    this.name = 'ProviderRequestError';
  }
}

export class NoRouteError extends SwapError {
  constructor(message = 'No route found for this pair') {
    super(message, 'NO_ROUTE');
    this.name = 'NoRouteError';
  }
}

export class TokenNotFoundError extends SwapError {
  constructor(chainId: number, address: string) {
    super(`Token ${address} not found on chain ${chainId}`, 'TOKEN_NOT_FOUND');
    this.name = 'TokenNotFoundError';
  }
}

export class SignerMissingError extends SwapError {
  constructor(kind: 'evm' | 'solana') {
    super(`Connect a ${kind === 'evm' ? 'EVM' : 'Solana'} wallet to continue`, 'SIGNER_MISSING');
    this.name = 'SignerMissingError';
  }
}

export class UserRejectedError extends SwapError {
  constructor(cause?: unknown) {
    super('Request rejected in wallet', 'USER_REJECTED', cause);
    this.name = 'UserRejectedError';
  }
}

/** Normalises wallet errors so callers can distinguish "user said no" from real failures. */
export function toSwapError(err: unknown): SwapError {
  if (err instanceof SwapError) return err;
  const e = err as { code?: number | string; message?: string; shortMessage?: string; name?: string };
  const msg = e?.shortMessage ?? e?.message ?? String(err);
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED' || e?.name === 'UserRejectedRequestError' || /reject|denied|cancel/i.test(msg))
    return new UserRejectedError(err);
  return new SwapError(msg, 'UNKNOWN', err);
}
