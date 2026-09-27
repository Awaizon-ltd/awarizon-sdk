import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SwapClient, type SwapList } from '@awarizon/swap';
import { SwapWidget } from '../src';

const list: SwapList = JSON.parse(readFileSync(join(__dirname, '../../../token-lists/dist/awarizon.swaplist.json'), 'utf8'));

const lifiQuote = {
  tool: 'across',
  action: {},
  estimate: {
    toAmount: '24950000', toAmountMin: '24800000', fromAmount: '10000000000000000', executionDuration: 45,
    feeCosts: [], gasCosts: [{ amount: '1000', amountUSD: '0.02', token: { symbol: 'ETH', decimals: 18, address: '0x0' } }],
    fromAmountUSD: '25.10', toAmountUSD: '24.95', approvalAddress: '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE',
  },
  includedSteps: [{ type: 'cross', tool: 'across', toolDetails: { name: 'Across' }, action: { fromChainId: 8453, toChainId: 42161 } }],
  transactionRequest: { to: '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE', data: '0x', value: '0x2386f26fc10000' },
};

function makeClient(fetchImpl = vi.fn(async () => new Response(JSON.stringify(lifiQuote)))) {
  return { client: new SwapClient({ assetList: list, fetch: fetchImpl as any }), fetchImpl };
}

afterEach(() => vi.useRealTimers());

describe('<SwapWidget />', () => {
  it('renders defaults from the hosted list and asks for a wallet', async () => {
    const onConnect = vi.fn();
    const { client } = makeClient();
    render(<SwapWidget client={client} defaultFromChainId={8453} defaultToChainId={42161} defaultToToken="USDC" onConnectWallet={onConnect} />);

    await waitFor(() => expect(screen.getByLabelText('Change token (ETH)')).toBeTruthy());
    expect(screen.getByLabelText('Change token (USDC)')).toBeTruthy();
    expect(screen.getByLabelText('Change network (Base)')).toBeTruthy();

    const cta = screen.getByRole('button', { name: 'Connect EVM wallet' });
    fireEvent.click(cta);
    expect(onConnect).toHaveBeenCalledWith('evm');
  });

  it('quotes a cross-chain route and shows the Bridge action once a wallet is connected', async () => {
    const { client, fetchImpl } = makeClient();
    const provider = { request: vi.fn(async ({ method }: { method: string }) => (method === 'eth_accounts' ? ['0x000000000000000000000000000000000000bEEF'] : '0x2105')) };
    render(<SwapWidget client={client} evmProvider={provider} defaultFromChainId={8453} defaultToChainId={42161} defaultToToken="USDC" />);

    await waitFor(() => screen.getByLabelText('Change token (ETH)'));
    fireEvent.change(screen.getByLabelText('Amount to pay'), { target: { value: '0.01' } });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Bridge' })).toBeTruthy(), { timeout: 3000 });
    expect((screen.getByLabelText('Amount to receive') as HTMLInputElement).value).toBe('24.95');
    const url = String(fetchImpl.mock.calls.at(-1)![0]);
    expect(url).toContain('fromAddress=0x000000000000000000000000000000000000bEEF');
    expect(url).toContain('fromAmount=10000000000000000');
  });

  it('searches the token list and switches networks in the picker', async () => {
    const { client } = makeClient();
    render(<SwapWidget client={client} defaultFromChainId={8453} />);
    await waitFor(() => screen.getByLabelText('Change token (ETH)'));

    fireEvent.click(screen.getByLabelText('Change token (ETH)'));
    fireEvent.click(screen.getByRole('tab', { name: /Solana/ }));
    fireEvent.change(screen.getByPlaceholderText(/paste mint address/), { target: { value: 'bonk' } });

    const bonk = await screen.findByRole('button', { name: /BONK/ });
    fireEvent.click(bonk);
    await waitFor(() => expect(screen.getByLabelText('Change token (BONK)')).toBeTruthy());
    expect(screen.getByLabelText('Change network (Solana)')).toBeTruthy();
  });

  it('imports an unlisted token by pasted address after a warning', async () => {
    const mint = 'Gz9XU6bBXy3Dg7qBi5E5ytLf1Q5pd4bj6sRE52ZDpump';
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes('/tokens/v2/search')
        ? new Response(JSON.stringify([{ id: mint, symbol: 'NEWCOIN', name: 'New Coin', decimals: 6, icon: '' }]))
        : new Response(JSON.stringify(lifiQuote)));
    const { client } = makeClient(fetchImpl);
    render(<SwapWidget client={client} defaultFromChainId={501000101} defaultToChainId={501000101} />);
    await waitFor(() => screen.getByLabelText('Change token (SOL)'));

    fireEvent.click(await screen.findByLabelText('Change token (USDC)'));
    fireEvent.change(screen.getByPlaceholderText(/paste mint address/), { target: { value: mint } });
    fireEvent.click(await screen.findByRole('button', { name: /NEWCOIN/ }));

    expect(screen.getByText(/isn't on the Awarizon list/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /I understand, import/ }));
    await waitFor(() => expect(screen.getByLabelText('Change token (NEWCOIN)')).toBeTruthy());
    expect(client.assets.findToken(501000101, mint)?.symbol).toBe('NEWCOIN');
  });

  it('applies slippage from settings to the next quote', async () => {
    const { client, fetchImpl } = makeClient();
    const provider = { request: vi.fn(async ({ method }: { method: string }) => (method === 'eth_accounts' ? ['0x000000000000000000000000000000000000bEEF'] : '0x2105')) };
    render(<SwapWidget client={client} evmProvider={provider} defaultFromChainId={8453} defaultToChainId={42161} defaultToToken="USDC" />);
    await waitFor(() => screen.getByLabelText('Change token (ETH)'));

    fireEvent.click(screen.getByLabelText('Settings'));
    fireEvent.click(screen.getByRole('button', { name: '1%' }));
    fireEvent.click(screen.getByLabelText('Back'));
    await act(async () => { fireEvent.change(screen.getByLabelText('Amount to pay'), { target: { value: '0.01' } }); });

    await waitFor(() => expect(String(fetchImpl.mock.calls.at(-1)?.[0] ?? '')).toContain('slippage=0.01'), { timeout: 3000 });
  });
});
