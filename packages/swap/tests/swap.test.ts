import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AssetList, SwapClient, detectAddressType, formatAmount, toBaseUnits, type SwapList } from '../src';
import { createSwapProxy } from '../src/server';

const list: SwapList = JSON.parse(
  readFileSync(join(__dirname, '../../../token-lists/dist/awarizon.swaplist.json'), 'utf8'),
);

describe('AssetList', () => {
  const assets = new AssetList({ assetList: list });

  it('exposes enabled mainnet chains only by default', () => {
    const keys = assets.chains().map((c) => c.key);
    expect(keys).toContain('solana');
    expect(keys).toContain('robinhood');
    expect(keys).not.toContain('zora');     // no provider
    expect(keys).not.toContain('sepolia');  // testnet
  });

  it('adds a native token to every chain', () => {
    expect(assets.nativeToken(1)?.symbol).toBe('ETH');
    expect(assets.nativeToken(56)?.symbol).toBe('BNB');
    expect(assets.nativeToken(501000101)?.address).toBe('So11111111111111111111111111111111111111112');
  });

  it('ranks exact symbol matches first', async () => {
    const [first] = await assets.search('usdc', 8453);
    expect(first.symbol).toBe('USDC');
  });

  it('finds listed tokens by pasted address (case-insensitive on EVM)', async () => {
    const r = await assets.search('0x833589FCD6EDB6E08F4C7C32D4F71B54BDA02913', 8453);
    expect(r[0]?.symbol).toBe('USDC');
  });

  it('fetches the hosted list and falls back across URLs', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('nope', { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(list)));
    const a = new AssetList({ assetListUrl: ['https://a.test/list.json', 'https://b.test/list.json'], fetch: fetchMock as any });
    await a.load();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(a.tokens(1).length).toBeGreaterThan(100);
  });
});

describe('utils', () => {
  it('converts amounts', () => {
    expect(toBaseUnits('1.5', 6)).toBe('1500000');
    expect(toBaseUnits('0.1234567', 6)).toBe('123456');
    expect(toBaseUnits('', 18)).toBe('0');
    expect(formatAmount('1234567890', 6)).toBe('1,234.56789');
    expect(formatAmount('1234', 18)).toBe('0.000000000000001234');
  });

  it('detects address types', () => {
    expect(detectAddressType('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913')).toBe('evm');
    expect(detectAddressType('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')).toBe('svm');
    expect(detectAddressType('usdc')).toBeNull();
  });
});

describe('SwapClient routing', () => {
  it('skips 0x without a key and uses LI.FI cross-chain', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({
        tool: 'mayan',
        action: {},
        estimate: { toAmount: '100', toAmountMin: '99', fromAmount: '1000000', executionDuration: 30, feeCosts: [], gasCosts: [] },
        includedSteps: [{ type: 'cross', tool: 'mayan', action: { fromChainId: 8453, toChainId: 1151111081099710 } }],
        transactionRequest: { to: '0x1', data: '0x', value: '0x0' },
      }));
    });
    const swap = new SwapClient({ assetList: list, fetch: fetchMock as any });
    const { best, quotes } = await swap.getQuotes({ fromChainId: 8453, toChainId: 501000101, fromToken: 'USDC', toToken: 'SOL', amount: '1000000' });
    expect(quotes).toHaveLength(1);
    expect(best?.provider).toBe('lifi');
    expect(best?.crossChain).toBe(true);
    expect(best?.steps[0].toChainId).toBe(501000101);
    // SOL maps to LI.FI's native SOL id, not the wSOL mint
    expect(calls[0]).toContain('toToken=11111111111111111111111111111111');
    expect(calls[0]).toContain('toChain=1151111081099710');
  });

  it('queries 0x and LI.FI in parallel for same-chain EVM and picks the larger output', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith('/proxy/0x')) {
        return new Response(JSON.stringify({ liquidityAvailable: true, buyAmount: '2000', minBuyAmount: '1990', sellAmount: '1', route: { fills: [{ source: 'Uniswap_V3', proportionBps: '10000' }] } }));
      }
      return new Response(JSON.stringify({ tool: 'x', estimate: { toAmount: '1500', toAmountMin: '1490' }, includedSteps: [] }));
    });
    const swap = new SwapClient({ assetList: list, fetch: fetchMock as any, zeroEx: { baseUrl: '/proxy/0x' } });
    const { best, quotes } = await swap.getQuotes({ fromChainId: 1, toChainId: 1, fromToken: 'ETH', toToken: 'USDC', amount: '1' });
    expect(quotes.map((q) => q.provider)).toEqual(['zeroEx', 'lifi']);
    expect(best?.indicative).toBe(true);
    expect(best?.steps[0]).toMatchObject({ tool: 'Uniswap_V3', percent: 100 });
  });
});

describe('createSwapProxy', () => {
  const proxy = createSwapProxy({ basePath: '/api/swap', zeroExApiKey: 'secret' });

  it('rejects paths outside the allow-list', async () => {
    const res = await proxy(new Request('https://app.test/api/swap/0x/orderbook/v1'));
    expect(res.status).toBe(404);
  });

  it('forwards allowed requests with the API key attached', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    await proxy(new Request('https://app.test/api/swap/0x/swap/allowance-holder/price?chainId=1'));
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.0x.org/swap/allowance-holder/price?chainId=1');
    expect((init.headers as Record<string, string>)['0x-api-key']).toBe('secret');
    spy.mockRestore();
  });

  it('maps Jupiter token search for address imports', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]'));
    await proxy(new Request('https://app.test/api/swap/jupiter/tokens/v2/search?query=abc'));
    expect(spy.mock.calls[0][0]).toBe('https://lite-api.jup.ag/tokens/v2/search?query=abc');
    spy.mockRestore();
  });
});

// Hits real Jupiter + LI.FI endpoints. Run with SWAP_LIVE=1.
describe.runIf(process.env.SWAP_LIVE)('live providers', () => {
  const swap = new SwapClient({ assetList: list });

  it('Jupiter + LI.FI quote SOL → USDC on Solana', async () => {
    const r = await swap.getQuotes({ fromChainId: 501000101, toChainId: 501000101, fromToken: 'SOL', toToken: 'USDC', amount: '100000000' });
    expect(r.quotes.map((q) => q.provider)).toContain('jupiter');
    expect(BigInt(r.best!.toAmount)).toBeGreaterThan(0n);
  }, 30_000);

  it('LI.FI quotes Base USDC → Solana USDC', async () => {
    const q = await swap.getQuote({ fromChainId: 8453, toChainId: 501000101, fromToken: 'USDC', toToken: 'USDC', amount: '20000000' });
    expect(q.crossChain).toBe(true);
    expect(q.execution.kind).toBe('evm');
  }, 30_000);

  it('resolves an unlisted EVM token on-chain from a pasted address', async () => {
    // WETH on Base isn't in the Uniswap list under this address casing; forces resolution path
    const t = await swap.assets.resolveToken(42161, '0x912CE59144191C1204E64559FE8253a0e49E6548');
    expect(t.symbol).toBe('ARB');
    expect(t.decimals).toBe(18);
  }, 30_000);
});
