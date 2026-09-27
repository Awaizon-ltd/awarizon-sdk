import { formatUnits, parseUnits, isAddress as isEvmAddress } from 'viem';
import { EVM_NATIVE, WSOL_MINT } from './constants';
import type { ChainInfo, ChainType, ProviderId, Token } from './types';
import { ProviderRequestError } from './errors';

const SVM_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidAddress(address: string, type: ChainType): boolean {
  return type === 'evm' ? isEvmAddress(address, { strict: false }) : SVM_ADDRESS.test(address);
}

/** Detect what kind of address a user pasted, if any. */
export function detectAddressType(input: string): ChainType | null {
  const s = input.trim();
  if (isEvmAddress(s, { strict: false })) return 'evm';
  if (SVM_ADDRESS.test(s)) return 'svm';
  return null;
}

export function sameAddress(a: string, b: string, type: ChainType): boolean {
  return type === 'evm' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

export function isNativeToken(token: Pick<Token, 'address'>, chain: ChainInfo): boolean {
  if (chain.type === 'svm') return token.address === WSOL_MINT;
  const nativeAddr = chain.nativeCurrency.address;
  if (nativeAddr) return sameAddress(token.address, nativeAddr, 'evm') && !!token.address;
  return sameAddress(token.address, EVM_NATIVE, 'evm') || /^0x0{40}$/i.test(token.address);
}

/** True for gas tokens that are paid as `value` rather than via ERC-20 approve (excludes Celo/Tempo-style token natives). */
export function isValueNative(token: Pick<Token, 'address'>, chain: ChainInfo): boolean {
  return chain.type === 'evm' && !chain.nativeCurrency.address && isNativeToken(token, chain);
}

/** Decimal string → base units, tolerant of empty / partial input. */
export function toBaseUnits(amount: string, decimals: number): string {
  const clean = amount.trim().replace(/,/g, '');
  if (!clean || clean === '.' || Number.isNaN(Number(clean))) return '0';
  const [whole, frac = ''] = clean.split('.');
  return parseUnits(`${whole || '0'}.${frac.slice(0, decimals) || '0'}`, decimals).toString();
}

export function fromBaseUnits(amount: string | bigint, decimals: number): string {
  return formatUnits(BigInt(amount), decimals);
}

/** Human-friendly amount: 4 significant decimals, never scientific notation. */
export function formatAmount(amount: string | bigint, decimals: number, maxFraction = 6): string {
  const s = fromBaseUnits(amount, decimals);
  const [whole, frac = ''] = s.split('.');
  const wholeFmt = BigInt(whole).toLocaleString('en-US');
  if (!frac || /^0+$/.test(frac)) return wholeFmt;
  // Keep enough digits to show something meaningful for tiny amounts
  const firstNonZero = frac.search(/[1-9]/);
  const keep = whole === '0' ? Math.max(firstNonZero + 4, 4) : maxFraction;
  const trimmed = frac.slice(0, Math.min(keep, frac.length)).replace(/0+$/, '');
  return trimmed ? `${wholeFmt}.${trimmed}` : wholeFmt;
}

export function explorerTxLink(chain: ChainInfo | undefined, hash: string): string | undefined {
  if (!chain?.explorerUrl) return undefined;
  return `${chain.explorerUrl.replace(/\/$/, '')}/tx/${hash}`;
}

export async function fetchJson<T>(
  provider: ProviderId,
  url: string,
  init: RequestInit & { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<T> {
  const { fetchImpl = fetch, timeoutMs = 20_000, signal, ...rest } = init;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error('timeout')), timeoutMs);
  const onAbort = () => ctrl.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetchImpl(url, { ...rest, signal: ctrl.signal });
    const text = await res.text();
    let body: any;
    try { body = text ? JSON.parse(text) : {}; } catch { body = { message: text }; }
    if (!res.ok) {
      const msg = body?.message ?? body?.reason ?? body?.error ?? `HTTP ${res.status}`;
      throw new ProviderRequestError(provider, typeof msg === 'string' ? msg : JSON.stringify(msg), res.status, body);
    }
    return body as T;
  } catch (err) {
    if (err instanceof ProviderRequestError) throw err;
    if (signal?.aborted) throw err;
    throw new ProviderRequestError(provider, (err as Error)?.message ?? 'Network error', undefined, err);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); }, { once: true });
  });
}

export function publicKeyToString(pk: string | { toBase58(): string } | null | undefined): string | undefined {
  if (!pk) return undefined;
  return typeof pk === 'string' ? pk : pk.toBase58();
}
