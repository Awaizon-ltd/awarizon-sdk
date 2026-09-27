import type { AwarizonWeb3 } from '@awarizon/web3';
import type { Abi, Address } from 'viem';

// ─── ReadBatcher ──────────────────────────────────────────────────────────────
//
// Collects all useRead() calls that fire in the same React render tick and
// collapses them into a single multicall RPC round-trip.
//
// Developer writes individual hooks — batching is invisible.

interface PendingRead {
  address:  Address;
  abi:      Abi;
  method:   string;
  args:     unknown[];
  resolve:  (value: unknown) => void;
  reject:   (reason: unknown) => void;
}

class ReadBatcher {
  private readonly sdk: AwarizonWeb3;
  private queue: PendingRead[] = [];
  private scheduled = false;
  // Deduplicates identical in-flight requests across components
  private inFlight = new Map<string, Promise<unknown>>();

  constructor(sdk: AwarizonWeb3) {
    this.sdk = sdk;
  }

  read(address: Address, abi: Abi, method: string, args: unknown[]): Promise<unknown> {
    // If an identical request is already in flight, share the same promise
    const inflightKey = `${address.toLowerCase()}:${method}:${JSON.stringify(args)}`;
    if (this.inFlight.has(inflightKey)) {
      return this.inFlight.get(inflightKey)!;
    }

    const promise = new Promise<unknown>((resolve, reject) => {
      this.queue.push({ address, abi, method, args, resolve, reject });
      if (!this.scheduled) {
        this.scheduled = true;
        // Defer to next microtask so all hooks in the same render are collected
        Promise.resolve().then(() => this._flush());
      }
    });

    this.inFlight.set(inflightKey, promise);
    // .finally() returns its own promise that re-rejects when `promise` does —
    // since nothing else awaits it, an unhandled rejection would surface here
    // even though callers of read() correctly catch the original `promise`.
    promise.finally(() => this.inFlight.delete(inflightKey)).catch(() => {});
    return promise;
  }

  private async _flush(): Promise<void> {
    this.scheduled = false;
    const batch = this.queue.splice(0);
    if (!batch.length) return;

    if (batch.length === 1) {
      // Skip multicall overhead for solitary reads
      const { address, abi, method, args, resolve, reject } = batch[0];
      try {
        const contract = await this.sdk.contract({ address, abi });
        const fn = (contract as Record<string, unknown>)[method];
        if (typeof fn !== 'function') throw new Error(`Method "${method}" not found on ${address}`);
        resolve(await (fn as (...a: unknown[]) => Promise<unknown>)(...args));
      } catch (e) { reject(e); }
      return;
    }

    try {
      const results = await this.sdk.multicall(
        batch.map(b => ({ address: b.address, abi: b.abi, method: b.method, args: b.args })),
      );
      batch.forEach((b, i) => b.resolve(results[i]));
    } catch {
      // Multicall3 not available on this chain — fall back to parallel individual reads
      await Promise.allSettled(
        batch.map(async ({ address, abi, method, args, resolve, reject }) => {
          try {
            const contract = await this.sdk.contract({ address, abi });
            const fn = (contract as Record<string, unknown>)[method];
            if (typeof fn !== 'function') throw new Error(`Method "${method}" not found on ${address}`);
            resolve(await (fn as (...a: unknown[]) => Promise<unknown>)(...args));
          } catch (e) { reject(e); }
        }),
      );
    }
  }
}

// One batcher per SDK instance
const batcherMap = new WeakMap<AwarizonWeb3, ReadBatcher>();

export function getBatcher(sdk: AwarizonWeb3): ReadBatcher {
  if (!batcherMap.has(sdk)) batcherMap.set(sdk, new ReadBatcher(sdk));
  return batcherMap.get(sdk)!;
}
