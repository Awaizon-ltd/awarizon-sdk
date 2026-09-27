import { InvalidApiKeyError } from './errors';

export type TelemetryEventType =
  | 'contract.read'
  | 'contract.write'
  | 'contract.gas_estimate'
  | 'wallet.create'
  | 'wallet.import'
  | 'chain.switch';

export interface TelemetryEvent {
  type: TelemetryEventType;
  chain: string;
  chainId: number;
  functionName?: string;
  success: boolean;
  durationMs: number;
  ts: number;
}

const DEFAULT_BASE_URL    = 'https://awarizon.com';
const FLUSH_INTERVAL_MS   = 10_000;
const MAX_BATCH_SIZE      = 20;
const VALIDATION_TIMEOUT  = 5_000;

// ─── TelemetryClient ──────────────────────────────────────────────────────────

/**
 * Handles SDK-to-Awarizon API communication:
 *   1. Validates the API key on first meaningful operation (5s timeout)
 *   2. Batches usage events and flushes them fire-and-forget
 *   3. Flushes remaining events via sendBeacon on browser page unload
 *
 * All telemetry failures are swallowed — they never surface to the caller.
 * The only hard error is InvalidApiKeyError thrown from ensureValidated().
 */
export class TelemetryClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  private validated = false;
  private validationPromise: Promise<void> | null = null;
  private _retryCount = 0;
  private queue: TelemetryEvent[] = [];
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private unloadListener: (() => void) | null = null;

  constructor(apiKey: string, baseUrl = DEFAULT_BASE_URL) {
    this.apiKey   = apiKey;
    this.baseUrl  = baseUrl.replace(/\/$/, '');
  }

  /**
   * Ensures the API key has been validated against the Awarizon API.
   * Idempotent — safe to call on every operation; only hits the network once.
   * Times out after 5 seconds to avoid hanging in degraded network conditions.
   *
   * @throws {InvalidApiKeyError} if the key is invalid, revoked, or unreachable
   */
  async ensureValidated(): Promise<void> {
    if (this.validated) return;
    if (this.validationPromise) return this.validationPromise;

    this.validationPromise = this._validate().catch((err) => {
      const delay = Math.min(1000 * 2 ** this._retryCount++, 30_000);
      setTimeout(() => { this.validationPromise = null; }, delay);
      throw err;
    });

    return this.validationPromise;
  }

  /**
   * Queue a usage event. Events are batched and sent periodically.
   * Must only be called after ensureValidated() has resolved.
   */
  track(event: TelemetryEvent): void {
    if (!this.validated) return;
    this.queue.push(event);
    if (this.queue.length >= MAX_BATCH_SIZE) this._flush(false);
  }

  /**
   * Flush pending events and stop background timers.
   * Call when tearing down a long-lived SDK instance (e.g. server shutdown).
   */
  async destroy(): Promise<void> {
    this._stopTimers();
    await this._flush(true);
  }

  // ─── Private ─────────────────────────────────────────────────────────────────

  private async _validate(): Promise<void> {
    const controller = new AbortController();
    const timeout    = setTimeout(() => controller.abort(), VALIDATION_TIMEOUT);

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/v1/auth`, {
        method:  'GET',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal:  controller.signal,
      });
    } catch (err) {
      const msg = controller.signal.aborted
        ? `Awarizon API did not respond within ${VALIDATION_TIMEOUT / 1000}s.`
        : `Could not reach Awarizon API: ${(err as Error).message}`;
      throw new InvalidApiKeyError(msg);
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { error?: string };
      throw new InvalidApiKeyError(body.error ?? 'Invalid or revoked API key.');
    }

    this.validated = true;
    this._startTimers();
  }

  private _startTimers(): void {
    // Periodic background flush
    this.flushTimer = setInterval(() => {
      if (this.queue.length > 0) this._flush(false);
    }, FLUSH_INTERVAL_MS);

    // Prevent the interval from blocking Node.js process exit
    const timer = this.flushTimer as unknown as { unref?: () => void };
    if (typeof timer.unref === 'function') timer.unref();

    // Browser page-unload: sendBeacon guarantees delivery even as page closes
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      this.unloadListener = () => this._flushBeacon();
      window.addEventListener('beforeunload', this.unloadListener);
    }
  }

  private _stopTimers(): void {
    if (this.flushTimer !== null) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.unloadListener !== null && typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.unloadListener);
      this.unloadListener = null;
    }
  }

  /**
   * Unified flush. Pass `await = true` for graceful shutdown,
   * `await = false` for fire-and-forget mid-session flushes.
   */
  private _flush(awaited: false): void;
  private _flush(awaited: true): Promise<void>;
  private _flush(awaited: boolean): void | Promise<void> {
    if (this.queue.length === 0) return awaited ? Promise.resolve() : undefined;

    const batch   = this.queue.splice(0, MAX_BATCH_SIZE);
    const promise: Promise<void> = fetch(`${this.baseUrl}/api/v1/usage`, {
      method:  'POST',
      headers: {
        Authorization:  `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events: batch }),
    }).then(() => {}, () => {});

    return awaited ? promise : undefined;
  }

  /** Uses sendBeacon for guaranteed delivery on page unload */
  private _flushBeacon(): void {
    if (this.queue.length === 0 || typeof navigator === 'undefined') return;
    const batch = this.queue.splice(0);
    navigator.sendBeacon(
      `${this.baseUrl}/api/v1/usage`,
      new Blob([JSON.stringify({ events: batch })], { type: 'application/json' }),
    );
  }
}
