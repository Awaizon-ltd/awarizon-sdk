/**
 * @awarizon/swap/server — keep aggregator API keys off the client.
 *
 * Next.js App Router (app/api/swap/[...path]/route.ts):
 *
 * ```ts
 * import { createSwapProxy } from "@awarizon/swap/server"
 * const proxy = createSwapProxy({ basePath: "/api/swap", zeroExApiKey: process.env.ZEROX_API_KEY })
 * export const GET = proxy
 * export const POST = proxy
 * ```
 *
 * Then point the client at it:
 *
 * ```ts
 * new SwapClient({
 *   zeroEx:  { baseUrl: "/api/swap/0x" },
 *   lifi:    { baseUrl: "/api/swap/lifi" },
 *   jupiter: { baseUrl: "/api/swap/jupiter" },
 * })
 * ```
 */

export interface SwapProxyOptions {
  /** Path prefix the handler is mounted at, e.g. "/api/swap". */
  basePath: string;
  zeroExApiKey?: string;
  lifiApiKey?: string;
  jupiterApiKey?: string;
  /** Restrict browser origins (CORS). Omit to allow same-origin only. */
  allowedOrigins?: string[];
}

interface Upstream {
  /** Maps an allowed sub-path to its upstream URL; anything else is rejected (the proxy is not an open relay). */
  route: (path: string) => string | null;
  headers: () => Record<string, string>;
}

const allowOnly = (base: string, allow: RegExp) => (path: string) => (allow.test(path) ? base + path : null);

export function createSwapProxy(opts: SwapProxyOptions): (req: Request) => Promise<Response> {
  const upstreams: Record<string, Upstream> = {
    '0x': {
      route: allowOnly('https://api.0x.org', /^\/swap\/allowance-holder\/(price|quote)$/),
      headers: () => ({ '0x-version': 'v2', ...(opts.zeroExApiKey ? { '0x-api-key': opts.zeroExApiKey } : {}) }),
    },
    lifi: {
      route: allowOnly('https://li.quest/v1', /^\/(quote|status|token|tokens|chains)$/),
      headers: (): Record<string, string> => (opts.lifiApiKey ? { 'x-lifi-api-key': opts.lifiApiKey } : {}),
    },
    jupiter: {
      route: (path) => {
        const host = opts.jupiterApiKey ? 'https://api.jup.ag' : 'https://lite-api.jup.ag';
        if (/^\/(quote|swap)$/.test(path)) return `${host}/swap/v1${path}`;
        if (path === '/tokens/v2/search') return host + path;
        return null;
      },
      headers: (): Record<string, string> => (opts.jupiterApiKey ? { 'x-api-key': opts.jupiterApiKey } : {}),
    },
  };
  const base = opts.basePath.replace(/\/$/, '');

  return async (req: Request) => {
    const url = new URL(req.url);
    const origin = req.headers.get('origin');
    const cors: Record<string, string> = origin && opts.allowedOrigins?.includes(origin)
      ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', vary: 'origin' }
      : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const rest = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname;
    const [, name, ...parts] = rest.split('/');
    const up = upstreams[name];
    const path = `/${parts.join('/')}`;
    const target = up?.route(path);
    if (!target) return json({ message: 'Not found' }, 404, cors);
    if (req.method !== 'GET' && !(name === 'jupiter' && path === '/swap' && req.method === 'POST'))
      return json({ message: 'Method not allowed' }, 405, cors);

    const res = await fetch(`${target}${url.search}`, {
      method: req.method,
      headers: { accept: 'application/json', ...(req.method === 'POST' ? { 'content-type': 'application/json' } : {}), ...up!.headers() },
      body: req.method === 'POST' ? await req.text() : undefined,
    });
    return new Response(res.body, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store', ...cors },
    });
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}
