import type { Abi, AbiFunction, AbiEvent, Address, PublicClient, Chain } from 'viem';
import { parseABI } from '@awarizon/abi-engine';
import { TransactionEngine } from '@awarizon/tx-engine';
import type { TelemetryClient, TelemetryEventType } from './telemetry';
import type { ContractInstance, EventUnsubscribe } from './types';

// ─── Telemetry helper ─────────────────────────────────────────────────────────

function trackEvent(
  telemetry: TelemetryClient | undefined,
  type: TelemetryEventType,
  chain: Chain | undefined,
  functionName: string | undefined,
  success: boolean,
  start: number,
): void {
  telemetry?.track({
    type,
    chain: chain?.name ?? 'unknown',
    chainId: chain?.id ?? 0,
    functionName,
    success,
    durationMs: Date.now() - start,
    ts: Date.now(),
  });
}

// ─── ContractFactory ──────────────────────────────────────────────────────────

/**
 * Builds a fully dynamic ContractInstance from an address + ABI.
 *
 * Every function in the ABI is attached as a method that routes to read or
 * write based on stateMutability. Telemetry is tracked for every call.
 *
 * The `txEngine` parameter is shared from the parent SDK instance — one engine
 * per SDK, not one per contract.
 */
export function buildContractInstance(
  address: Address,
  abi: Abi,
  publicClient: PublicClient,
  txEngine: TransactionEngine,
  telemetry?: TelemetryClient,
  chain?: Chain,
): ContractInstance {
  // parseABI is memoized by ABI object identity — free on repeat calls
  const parsed = parseABI(abi);

  // O(1) event lookup — built once, used on every .on() call
  const eventsMap = new Map<string, AbiEvent>(parsed.events.map(e => [e.name, e]));

  const instance: Record<string, unknown> = {
    _address: address,
    _abi: abi,
  };

  for (const fn of parsed.readFunctions) {
    instance[fn.name] = buildReadMethod(fn, address, abi, txEngine, telemetry, chain);
  }

  for (const fn of parsed.writeFunctions) {
    instance[fn.name] = buildWriteMethod(fn, address, abi, txEngine, telemetry, chain);
  }

  instance['on'] = buildEventSubscription(address, abi, eventsMap, publicClient);

  instance['estimateGas'] = async (method: string, ...args: unknown[]): Promise<bigint> => {
    const start = Date.now();
    try {
      const estimate = await txEngine.estimateGas({ address, abi, functionName: method, args });
      trackEvent(telemetry, 'contract.gas_estimate', chain, method, true, start);
      return estimate.gas;
    } catch (error) {
      trackEvent(telemetry, 'contract.gas_estimate', chain, method, false, start);
      throw error;
    }
  };

  return instance as ContractInstance;
}

// ─── Read method ──────────────────────────────────────────────────────────────

function buildReadMethod(
  fn: AbiFunction,
  address: Address,
  abi: Abi,
  txEngine: TransactionEngine,
  telemetry: TelemetryClient | undefined,
  chain: Chain | undefined,
): (...args: unknown[]) => Promise<unknown> {
  return async (...args: unknown[]) => {
    const start = Date.now();
    try {
      const result = await txEngine.read({ address, abi, functionName: fn.name, args });
      trackEvent(telemetry, 'contract.read', chain, fn.name, true, start);
      return result;
    } catch (error) {
      trackEvent(telemetry, 'contract.read', chain, fn.name, false, start);
      throw error;
    }
  };
}

// ─── Write method ─────────────────────────────────────────────────────────────

function buildWriteMethod(
  fn: AbiFunction,
  address: Address,
  abi: Abi,
  txEngine: TransactionEngine,
  telemetry: TelemetryClient | undefined,
  chain: Chain | undefined,
): (...args: unknown[]) => Promise<unknown> {
  const isPayable = fn.stateMutability === 'payable';

  return async (...args: unknown[]) => {
    let callArgs = args;
    let value: bigint | undefined;
    let gas: bigint | undefined;

    if (isPayable && args.length > 0) {
      const last = args[args.length - 1];
      if (isPayableOptions(last)) {
        callArgs = args.slice(0, -1);
        value = last.value;
        gas = last.gas;
      }
    }

    const start = Date.now();
    try {
      const result = await txEngine.write({
        address, abi, functionName: fn.name, args: callArgs, value, gas,
      });
      trackEvent(telemetry, 'contract.write', chain, fn.name, true, start);
      return result;
    } catch (error) {
      trackEvent(telemetry, 'contract.write', chain, fn.name, false, start);
      throw error;
    }
  };
}

function isPayableOptions(val: unknown): val is { value?: bigint; gas?: bigint } {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  const hasValue = 'value' in obj && (obj.value === undefined || typeof obj.value === 'bigint');
  const hasGas   = 'gas'   in obj && (obj.gas   === undefined || typeof obj.gas   === 'bigint');
  return hasValue || hasGas;
}

// ─── Event subscription ───────────────────────────────────────────────────────

function buildEventSubscription(
  address: Address,
  abi: Abi,
  eventsMap: Map<string, AbiEvent>,
  publicClient: PublicClient,
): (event: string, callback: (log: unknown) => void, options?: { fromBlock?: bigint }) => EventUnsubscribe {
  // Warn once if the transport is HTTP — events will poll instead of push.
  const transport = (publicClient as unknown as { transport?: { type?: string } }).transport;
  if (transport?.type === 'http') {
    console.warn(
      '[awarizon/web3] Event subscriptions on HTTP transport use polling — ' +
      'events may arrive with a delay. Use a WebSocket RPC for real-time delivery.',
    );
  }

  return (eventName: string, callback: (log: unknown) => void, options?: { fromBlock?: bigint }): EventUnsubscribe => {
    const abiEvent = eventsMap.get(eventName); // O(1)

    if (!abiEvent) {
      const available = [...eventsMap.keys()].join(', ') || 'none';
      throw new Error(
        `[awarizon/web3] Event "${eventName}" not found on contract ${address}.\n` +
        `Available events: ${available}`,
      );
    }

    const unwatch = publicClient.watchContractEvent({
      address,
      abi,
      eventName,
      fromBlock: options?.fromBlock,
      onLogs: (logs) => {
        for (const log of logs) callback(log);
      },
    });

    return unwatch;
  };
}
