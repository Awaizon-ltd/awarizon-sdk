import type { AwarizonWeb3 } from '@awarizon/web3';

// ─── InvalidationBus ──────────────────────────────────────────────────────────
//
// Lets useWriteContract declare which reads should refetch after a confirmed write.
// Reads subscribe by address+method; writes call invalidate() on confirmation.

class InvalidationBus {
  private listeners = new Map<string, Set<() => void>>();

  private key(address: string, method: string): string {
    return `${address.toLowerCase()}:${method}`;
  }

  subscribe(address: string, method: string, cb: () => void): () => void {
    const k = this.key(address, method);
    if (!this.listeners.has(k)) this.listeners.set(k, new Set());
    this.listeners.get(k)!.add(cb);
    return () => this.listeners.get(k)?.delete(cb);
  }

  invalidate(address: string, method: string): void {
    this.listeners.get(this.key(address, method))?.forEach(cb => cb());
  }
}

// One bus per SDK instance
const busMap = new WeakMap<AwarizonWeb3, InvalidationBus>();

export function getBus(sdk: AwarizonWeb3): InvalidationBus {
  if (!busMap.has(sdk)) busMap.set(sdk, new InvalidationBus());
  return busMap.get(sdk)!;
}
