import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { Address } from 'viem';

// ─── Mocks ────────────────────────────────────────────────────────────────────

// react-qr-code renders a real SVG that needs a canvas/browser; replace with a
// predictable stub so we can assert the rendered URI without rendering SVG paths.
vi.mock('react-qr-code', () => ({
  default: ({ value }: { value: string }) =>
    React.createElement('div', { 'data-testid': 'qr-code', 'data-value': value }),
}));

import { AwarizonProvider } from '../src/provider';
import { AccountModal }    from '../src/components/AccountModal';
import { ConnectButton }   from '../src/components/ConnectButton';
import { ConnectModal }    from '../src/components/ConnectModal';
import {
  getChainIcon,
  getChainName,
  getChainNativeSymbol,
  CHAIN_ICONS,
  CHAIN_NAMES,
  CHAIN_NATIVE_SYMBOLS,
} from '../src/components/chainIcons';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const WALLET_ADDR = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address;

type WalletEventCb = (event: { address: Address | null; type: string }) => void;

function makeSDK(opts: { connected?: boolean; walletConnectProjectId?: string } = {}): any {
  const { connected = false, walletConnectProjectId } = opts;
  const walletCbs = new Set<WalletEventCb>();

  return {
    chain: {
      id: 1, name: 'Ethereum',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: { default: { http: ['https://eth.rpc'] } },
    },
    wallet: {
      isConnected:      vi.fn(() => connected),
      address:          vi.fn(() => { if (!connected) throw new Error('not connected'); return WALLET_ADDR; }),
      getConnectorInfo: vi.fn(() => ({ type: connected ? 'internal' : 'none', name: connected ? 'Internal' : undefined })),
      getChainId:       vi.fn(() => new Promise(() => {})), // never resolves → no background state update
      onWalletChange:   vi.fn((cb: WalletEventCb) => { walletCbs.add(cb); return () => walletCbs.delete(cb); }),
      onChainChange:    vi.fn(() => () => {}),
      create:           vi.fn(async () => ({ address: WALLET_ADDR, privateKey: '0xabc' as `0x${string}` })),
      importMnemonic:   vi.fn(async () => {}),
      importPrivateKey: vi.fn(async () => {}),
    },
    signMessage:            vi.fn(async () => '0xsig' as `0x${string}`),
    signTypedData:          vi.fn(async () => '0xsig' as `0x${string}`),
    switchChain:            vi.fn(async () => {}),
    onSdkChainChange:       vi.fn(() => () => {}),
    connectWallet:          vi.fn(),
    disconnectWallet:       vi.fn(),
    connectEIP1193Provider: vi.fn(async () => {}),
    connectWalletConnect:   vi.fn(async () => {}),
    walletConnectProjectId,
    publicClient: { getBalance: vi.fn(() => new Promise(() => {})) }, // never resolves → no background state update
    _walletCbs: walletCbs,
  };
}

function makeWrapper(sdk: any) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(AwarizonProvider, { awarizon: sdk }, children);
  };
}

// ─── chainIcons utilities ─────────────────────────────────────────────────────

describe('chainIcons utilities', () => {
  describe('getChainIcon', () => {
    it('returns a URL for well-known chain IDs', () => {
      expect(getChainIcon(1)).toContain('ethereum-eth-logo.png');
      expect(getChainIcon(56)).toContain('bnb-bnb-logo.png');
      expect(getChainIcon(137)).toContain('polygon');
      expect(getChainIcon(8453)).toContain('base_symbol_blue.png');
    });

    it('returns undefined for an unknown chain ID', () => {
      expect(getChainIcon(99999)).toBeUndefined();
    });

    it('returns a value for every chain ID present in CHAIN_ICONS', () => {
      for (const id of Object.keys(CHAIN_ICONS).map(Number)) {
        expect(getChainIcon(id)).toBeDefined();
      }
    });
  });

  describe('getChainName', () => {
    it('returns the human-readable name for known chain IDs', () => {
      expect(getChainName(1)).toBe('Ethereum');
      expect(getChainName(137)).toBe('Polygon');
      expect(getChainName(8453)).toBe('Base');
      expect(getChainName(56)).toBe('BNB Chain');
      expect(getChainName(42161)).toBe('Arbitrum One');
    });

    it('returns "Chain N" fallback for unknown IDs', () => {
      expect(getChainName(99999)).toBe('Chain 99999');
      expect(getChainName(0)).toBe('Chain 0');
    });
  });

  describe('getChainNativeSymbol', () => {
    it('returns the correct native token symbol', () => {
      expect(getChainNativeSymbol(1)).toBe('ETH');
      expect(getChainNativeSymbol(56)).toBe('BNB');
      expect(getChainNativeSymbol(137)).toBe('POL');
      expect(getChainNativeSymbol(43114)).toBe('AVAX');
      expect(getChainNativeSymbol(8453)).toBe('ETH');
    });

    it('returns "ETH" for unknown chain IDs', () => {
      expect(getChainNativeSymbol(99999)).toBe('ETH');
    });
  });

  it('CHAIN_ICONS and CHAIN_NAMES cover the same set of chain IDs', () => {
    const iconIds = new Set(Object.keys(CHAIN_ICONS).map(Number));
    const nameIds = new Set(Object.keys(CHAIN_NAMES).map(Number));
    expect(iconIds).toEqual(nameIds);
  });

  it('CHAIN_NATIVE_SYMBOLS covers the same chain IDs as CHAIN_NAMES', () => {
    const nameIds   = new Set(Object.keys(CHAIN_NAMES).map(Number));
    const symbolIds = new Set(Object.keys(CHAIN_NATIVE_SYMBOLS).map(Number));
    expect(symbolIds).toEqual(nameIds);
  });
});

// ─── AccountModal ─────────────────────────────────────────────────────────────

describe('AccountModal', () => {
  const onClose      = vi.fn();
  const onDisconnect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'clipboard', {
      value:        { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
      writable:     true,
    });
  });

  function renderModal(overrides: Partial<{ chainId: number | null }> = {}) {
    const sdk = makeSDK({ connected: true });
    return {
      sdk,
      ...render(
        React.createElement(AccountModal, {
          address:      WALLET_ADDR,
          chainId:      1,
          onClose,
          onDisconnect,
          ...overrides,
        }),
        { wrapper: makeWrapper(sdk) },
      ),
    };
  }

  it('renders the shortened wallet address (first 6 + last 4 chars)', () => {
    renderModal();
    // 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 → 0xf39F...2266
    expect(screen.getByText('0xf39F...2266')).toBeTruthy();
  });

  it('renders the chain name for a known chainId', () => {
    renderModal({ chainId: 1 });
    expect(screen.getByText('Ethereum')).toBeTruthy();
  });

  it('renders "Unknown" when chainId is null', () => {
    renderModal({ chainId: null });
    expect(screen.getByText('Unknown')).toBeTruthy();
  });

  it('falls back to the Ethereum chain icon when chainId is null (ChainIcon defaults to chainId ?? 1)', () => {
    renderModal({ chainId: null });
    const img = screen.getByAltText('Ethereum') as HTMLImageElement;
    expect(img.tagName).toBe('IMG');
    expect(img.src).toContain('ethereum-eth-logo.png');
  });

  it('shows a chain icon <img> for a known chainId', () => {
    renderModal({ chainId: 1 });
    const img = screen.getByAltText('Ethereum') as HTMLImageElement;
    expect(img.tagName).toBe('IMG');
    expect(img.src).toContain('ethereum-eth-logo.png');
  });

  it('calls onDisconnect when the Disconnect button is clicked', () => {
    renderModal();
    fireEvent.click(screen.getByText('Disconnect'));
    expect(onDisconnect).toHaveBeenCalledTimes(1);
  });

  it('calls clipboard.writeText with the full address when copy icon is clicked', async () => {
    renderModal();
    await act(async () => { fireEvent.click(screen.getByTitle('Copy address')); });
    expect((navigator.clipboard as any).writeText).toHaveBeenCalledWith(WALLET_ADDR);
  });

  it('closes on mousedown outside the popup', () => {
    renderModal();
    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does NOT close on mousedown inside the popup', () => {
    renderModal();
    fireEvent.mouseDown(screen.getByText('Disconnect'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows "—" for balance before the async fetch resolves', () => {
    // Default makeSDK has getBalance never-resolving → formatted stays null → "—"
    renderModal();
    expect(screen.getByText('—')).toBeTruthy();
  });

  it('shows the formatted ETH balance once the async fetch resolves', async () => {
    const sdk = makeSDK({ connected: true });
    sdk.publicClient.getBalance = vi.fn(async () => 1_500_000_000_000_000_000n);
    render(
      React.createElement(AccountModal, { address: WALLET_ADDR, chainId: 1, onClose, onDisconnect }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText(/1\.5000 ETH/)).toBeTruthy();
  });

  it('shows the correct native symbol for non-ETH chains', async () => {
    const sdk = makeSDK({ connected: true });
    sdk.publicClient.getBalance = vi.fn(async () => 1_000_000_000_000_000_000n);
    render(
      React.createElement(AccountModal, { address: WALLET_ADDR, chainId: 56, onClose, onDisconnect }),
      { wrapper: makeWrapper(sdk) },
    );
    await act(async () => { await Promise.resolve(); });
    // BNB chain (56) → BNB symbol
    expect(screen.getByText(/1\.0000 BNB/)).toBeTruthy();
  });

  it('balancePollingInterval prop controls the polling passed to useNativeBalance', async () => {
    const sdk = makeSDK({ connected: true });
    let getBalanceCallCount = 0;
    sdk.publicClient.getBalance = vi.fn(async () => {
      getBalanceCallCount++;
      return 500_000_000_000_000_000n;
    });

    render(
      React.createElement(AccountModal, {
        address: WALLET_ADDR, chainId: 1, onClose, onDisconnect,
        balancePollingInterval: 0, // disable polling
      }),
      { wrapper: makeWrapper(sdk) },
    );

    await act(async () => { await Promise.resolve(); });
    const callsAfterMount = getBalanceCallCount; // should be 1 (initial fetch)

    // Wait long enough that a 15s default would still not fire, but confirm
    // zero extra calls since polling is disabled
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(getBalanceCallCount).toBe(callsAfterMount); // no additional polls
  });

  it('chainId=0 is treated as a valid chain (not as null)', () => {
    // Bug fix: `chainId ?` was falsy for 0; changed to `chainId !== null`
    renderModal({ chainId: 0 });
    // getChainName(0) → 'Chain 0' (fallback); NOT 'Unknown'
    expect(screen.getByText('Chain 0')).toBeTruthy();
    expect(screen.queryByText('Unknown')).toBeNull();
  });

  it('copy button shows green checkmark immediately after click', async () => {
    renderModal();
    const copyBtn = screen.getByTitle('Copy address');
    // Before copy: no green stroke in the SVG
    expect(copyBtn.innerHTML).not.toContain('#22c55e');
    await act(async () => { fireEvent.click(copyBtn); });
    // After copy: checkmark path with green stroke
    expect(copyBtn.innerHTML).toContain('#22c55e');
  });

  it('renders the "Balance:" label prefix', () => {
    renderModal();
    expect(screen.getByText(/^Balance:/)).toBeTruthy();
  });
});

// ─── ConnectButton ────────────────────────────────────────────────────────────

describe('ConnectButton', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  // ── Render prop mode ───────────────────────────────────────────────────────

  it('render prop: passes isConnected=false and address=null when disconnected', () => {
    const sdk      = makeSDK({ connected: false });
    const children = vi.fn(() => null);
    render(React.createElement(ConnectButton, { children }), { wrapper: makeWrapper(sdk) });
    expect(children).toHaveBeenCalledWith(expect.objectContaining({
      isConnected: false,
      address:     null,
    }));
  });

  it('render prop: passes isConnected=true and address when connected', () => {
    const sdk      = makeSDK({ connected: true });
    const children = vi.fn(() => null);
    render(React.createElement(ConnectButton, { children }), { wrapper: makeWrapper(sdk) });
    expect(children).toHaveBeenCalledWith(expect.objectContaining({
      isConnected: true,
      address:     WALLET_ADDR,
    }));
  });

  it('render prop: connect() opens the ConnectModal', () => {
    const sdk = makeSDK({ connected: false });
    let openConnect!: () => void;
    render(
      React.createElement(ConnectButton, {
        children: ({ connect }: any) => { openConnect = connect; return null; },
      }),
      { wrapper: makeWrapper(sdk) },
    );
    act(() => { openConnect(); });
    expect(screen.getByLabelText('Close')).toBeTruthy();
  });

  it('render prop: connectorName matches the wallet connector', () => {
    const sdk = makeSDK({ connected: true });
    sdk.wallet.getConnectorInfo.mockReturnValue({ type: 'external', name: 'MetaMask' });
    const children = vi.fn(() => null);
    render(React.createElement(ConnectButton, { children }), { wrapper: makeWrapper(sdk) });
    expect(children).toHaveBeenCalledWith(expect.objectContaining({ connectorName: 'MetaMask' }));
  });

  // ── Default button mode ────────────────────────────────────────────────────

  it('default: shows "Connect Wallet" label when disconnected', () => {
    const sdk = makeSDK({ connected: false });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    expect(screen.getByRole('button', { name: 'Connect Wallet' })).toBeTruthy();
  });

  it('default: shows a custom label when the label prop is set', () => {
    const sdk = makeSDK({ connected: false });
    render(React.createElement(ConnectButton, { label: 'Sign In' }), { wrapper: makeWrapper(sdk) });
    expect(screen.getByText('Sign In')).toBeTruthy();
  });

  it('default: shows the shortened address when connected', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    expect(screen.getByText('0xf39F...2266')).toBeTruthy();
  });

  it('default: has default purple inline background when disconnected and no className', () => {
    const sdk = makeSDK({ connected: false });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    const btn = screen.getByRole('button', { name: 'Connect Wallet' });
    expect(btn.style.backgroundColor).not.toBe('');
  });

  it('default: no inline backgroundColor when custom className is provided', () => {
    const sdk = makeSDK({ connected: false });
    render(
      React.createElement(ConnectButton, { className: 'my-connect-btn' }),
      { wrapper: makeWrapper(sdk) },
    );
    const btn = document.querySelector('.my-connect-btn') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect(btn.style.backgroundColor).toBe('');
  });

  it('default: clicking when disconnected opens the ConnectModal', () => {
    const sdk = makeSDK({ connected: false });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    expect(screen.queryByLabelText('Close')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Wallet' }));
    expect(screen.getByLabelText('Close')).toBeTruthy();
  });

  it('default: clicking when connected opens the AccountModal popup', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    fireEvent.click(screen.getByText('0xf39F...2266'));
    expect(screen.getByText('Disconnect')).toBeTruthy();
  });

  it('default connected: button has aria-expanded=false initially', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    const btn = screen.getByText('0xf39F...2266').closest('button')!;
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('default connected: aria-expanded=true when AccountModal is open', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    const btn = screen.getByText('0xf39F...2266').closest('button')!;
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });

  it('default: clicking the address button again hides the AccountModal', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    const btn = screen.getByText('0xf39F...2266').closest('button')!;
    fireEvent.click(btn); // open
    expect(screen.getByText('Disconnect')).toBeTruthy();
    fireEvent.click(btn); // close
    expect(screen.queryByText('Disconnect')).toBeNull();
  });

  it('ConnectModal auto-closes when the wallet connects via an event', async () => {
    const sdk = makeSDK({ connected: false });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });

    // Open the modal
    fireEvent.click(screen.getByRole('button', { name: 'Connect Wallet' }));
    expect(screen.getByLabelText('Close')).toBeTruthy();

    // Simulate the wallet connecting
    await act(async () => {
      sdk.wallet.isConnected.mockReturnValue(true);
      sdk.wallet.address.mockReturnValue(WALLET_ADDR);
      sdk._walletCbs.forEach((cb: WalletEventCb) =>
        cb({ address: WALLET_ADDR, type: 'internal' }),
      );
    });

    // ConnectModal should have auto-closed
    expect(screen.queryByLabelText('Close')).toBeNull();
    // Button should now show the connected address
    expect(screen.getByText('0xf39F...2266')).toBeTruthy();
  });

  // ── style prop ────────────────────────────────────────────────────────────

  it('default: inline style prop is applied and removes default backgroundColor', () => {
    const sdk = makeSDK({ connected: false });
    render(
      React.createElement(ConnectButton, { style: { color: 'red' } }),
      { wrapper: makeWrapper(sdk) },
    );
    const btn = screen.getByRole('button', { name: 'Connect Wallet' });
    // custom style applied
    expect(btn.style.color).toBe('red');
    // default purple bg stripped (hasCustomStyle=true)
    expect(btn.style.backgroundColor).toBe('');
  });

  // ── ConnectedDot + ChevronDown visibility ─────────────────────────────────

  it('default connected: dot span and chevron svg appear inside the button', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });
    const btn = screen.getByText('0xf39F...2266').closest('button')!;
    // span (dot) + text node + svg (chevron) = 3 child nodes
    expect(btn.childNodes.length).toBe(3);
    expect((btn.childNodes[0] as HTMLElement).tagName).toBe('SPAN');
    expect((btn.childNodes[2] as HTMLElement).tagName).toBe('svg');
  });

  it('default connected: dot and chevron hidden when className is provided', () => {
    const sdk = makeSDK({ connected: true });
    render(
      React.createElement(ConnectButton, { className: 'custom-btn' }),
      { wrapper: makeWrapper(sdk) },
    );
    const btn = document.querySelector('.custom-btn') as HTMLButtonElement;
    // only the text node — dot and chevron suppressed (hasCustomStyle=true)
    expect(btn.childNodes.length).toBe(1);
  });

  // ── handleDisconnect ──────────────────────────────────────────────────────

  it('default connected: clicking Disconnect closes AccountModal and calls disconnectWallet', () => {
    const sdk = makeSDK({ connected: true });
    render(React.createElement(ConnectButton), { wrapper: makeWrapper(sdk) });

    fireEvent.click(screen.getByText('0xf39F...2266'));
    expect(screen.getByText('Disconnect')).toBeTruthy();

    fireEvent.click(screen.getByText('Disconnect'));

    // AccountModal gone (setShowAccount(false) from handleDisconnect)
    expect(screen.queryByText('Disconnect')).toBeNull();
    // disconnectWallet was called
    expect(sdk.disconnectWallet).toHaveBeenCalledTimes(1);
  });

  // ── Render prop depth ─────────────────────────────────────────────────────

  it('render prop: isConnecting is false when no wallet operation is in progress', () => {
    const sdk = makeSDK({ connected: false });
    const children = vi.fn(() => null);
    render(React.createElement(ConnectButton, { children }), { wrapper: makeWrapper(sdk) });
    expect(children).toHaveBeenCalledWith(expect.objectContaining({ isConnecting: false }));
  });

  it('render prop: calling disconnect() invokes disconnectWallet on the SDK', () => {
    const sdk = makeSDK({ connected: true });
    let capturedDisconnect!: () => void;
    render(
      React.createElement(ConnectButton, {
        children: ({ disconnect }: any) => { capturedDisconnect = disconnect; return null; },
      }),
      { wrapper: makeWrapper(sdk) },
    );
    act(() => { capturedDisconnect(); });
    expect(sdk.disconnectWallet).toHaveBeenCalledTimes(1);
  });

  it('render prop: ConnectModal appears after connect() and closes on request', () => {
    const sdk = makeSDK({ connected: false });
    let capturedConnect!: () => void;
    render(
      React.createElement(ConnectButton, {
        children: ({ connect }: any) => { capturedConnect = connect; return null; },
      }),
      { wrapper: makeWrapper(sdk) },
    );
    act(() => { capturedConnect(); });
    // ConnectModal rendered inside the render-prop fragment
    expect(screen.getByLabelText('Close')).toBeTruthy();
    // Closing via the × button dismisses it
    fireEvent.click(screen.getByLabelText('Close'));
    expect(screen.queryByLabelText('Close')).toBeNull();
  });
});

// ─── ConnectModal ─────────────────────────────────────────────────────────────

describe('ConnectModal', () => {
  const onClose = vi.fn();

  // The component discovers wallets via EIP-6963 (window announce/request
  // events), not by sniffing window.ethereum.isMetaMask/isRabby/etc — that
  // whole brand-flag-detection approach was replaced. This dispatches a
  // fake wallet announcement the same way a real extension would.
  function announceEip6963(name: string, provider: Record<string, unknown> = {}) {
    const detail = {
      info:     { uuid: `uuid-${name}`, name, icon: `https://example.com/${name}.png`, rdns: `com.${name}` },
      provider: { request: vi.fn(), ...provider },
    };
    fireEvent(window, new CustomEvent('eip6963:announceProvider', { detail }));
    return detail;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'ethereum', {
      value:        undefined,
      configurable: true,
      writable:     true,
    });
    window.innerWidth = 1024; // desktop layout by default
  });

  function renderModal(sdk = makeSDK()) {
    return {
      sdk,
      ...render(
        React.createElement(ConnectModal, { onClose }),
        { wrapper: makeWrapper(sdk) },
      ),
    };
  }

  it('shows "Connect Wallet" as the initial modal title', () => {
    renderModal();
    expect(screen.getByText('Connect Wallet')).toBeTruthy();
  });

  it('close button (×) calls onClose', () => {
    renderModal();
    fireEvent.click(screen.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking the backdrop calls onClose', () => {
    // The component portals to document.body, so the backdrop is the
    // role="dialog" element itself (it carries the onClick), not container.firstChild.
    renderModal();
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking inside the card does NOT call onClose (stopPropagation)', () => {
    renderModal();
    fireEvent.click(screen.getByText('Connect Wallet'));
    expect(onClose).not.toHaveBeenCalled();
  });

  // ── Injected wallet discovery (EIP-6963) ──────────────────────────────────

  it('shows no "Installed" section when no wallet has announced itself', () => {
    renderModal();
    expect(screen.queryByText('Installed')).toBeNull();
  });

  it('lists an announced wallet under "Installed" with its own self-reported name', () => {
    renderModal();
    act(() => { announceEip6963('Rabby'); });
    expect(screen.getByText('Installed')).toBeTruthy();
    expect(screen.getByText('Rabby')).toBeTruthy();
    expect(screen.getByText('Browser extension')).toBeTruthy();
    const btn = screen.getByText('Rabby').closest('button') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
  });

  it('calls connectEIP1193Provider and onClose when an announced wallet is selected', async () => {
    const { sdk } = renderModal();
    const detail = announceEip6963('MetaMask');
    act(() => {}); // flush the announce-triggered state update

    await act(async () => {
      fireEvent.click(screen.getByText('MetaMask').closest('button')!);
    });
    expect(sdk.connectEIP1193Provider).toHaveBeenCalledWith(detail.provider, { name: 'MetaMask' });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the error message when connectEIP1193Provider throws', async () => {
    const sdk = makeSDK();
    sdk.connectEIP1193Provider = vi.fn(async () => { throw new Error('User rejected request'); });
    render(React.createElement(ConnectModal, { onClose }), { wrapper: makeWrapper(sdk) });
    act(() => { announceEip6963('MetaMask'); });

    await act(async () => {
      fireEvent.click(screen.getByText('MetaMask').closest('button')!);
    });
    expect(screen.getByText('User rejected request')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  // ── WalletConnect ──────────────────────────────────────────────────────────

  it('does NOT show the WalletConnect button when walletConnectProjectId is unset', () => {
    renderModal(makeSDK({ walletConnectProjectId: undefined }));
    expect(screen.queryByText('WalletConnect')).toBeNull();
  });

  it('shows the WalletConnect button when walletConnectProjectId is set', () => {
    renderModal(makeSDK({ walletConnectProjectId: 'test-proj-id' }));
    expect(screen.getByText('WalletConnect')).toBeTruthy();
  });

  it('clicking WalletConnect switches to the QR view', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    // onDisplayUri is called synchronously inside the Promise constructor
    sdk.connectWalletConnect = vi.fn(({ onDisplayUri }: any) => {
      onDisplayUri('wc:test-uri-abc123');
      return new Promise(() => {}); // stays pending — user is scanning
    });
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
      await Promise.resolve();
      await Promise.resolve();
    });

    // Generic WC entry (no specific wallet selected) → walletName falls back to 'your wallet'
    expect(screen.getByText('Scan with your wallet')).toBeTruthy();
  });

  it('QR view shows the QR code with the WalletConnect URI', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    sdk.connectWalletConnect = vi.fn(({ onDisplayUri }: any) => {
      onDisplayUri('wc:test-uri-abc123');
      return new Promise(() => {});
    });
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
      await Promise.resolve();
      await Promise.resolve();
    });

    const qr = screen.getByTestId('qr-code');
    expect(qr.getAttribute('data-value')).toBe('wc:test-uri-abc123');
  });

  it('Back button (narrow/mobile layout) returns from the QR detail view to the wallet list', async () => {
    // The Back button only exists in the narrow layout — desktop shows the
    // wallet list and detail panel side by side with nothing to "go back" from.
    window.innerWidth = 400;
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    sdk.connectWalletConnect = vi.fn(({ onDisplayUri }: any) => {
      onDisplayUri('wc:test-uri');
      return new Promise(() => {});
    });
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText('Scan with your wallet')).toBeTruthy();
    expect(screen.queryByText('WalletConnect')).toBeNull(); // list view hidden in detail mode

    fireEvent.click(screen.getByText('Back'));
    expect(screen.getByText('WalletConnect')).toBeTruthy(); // back to the wallet list
    expect(screen.queryByText('Scan with your wallet')).toBeNull();
  });

  it('WalletConnect error is shown and view reverts to select when connect rejects', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    sdk.connectWalletConnect = vi.fn(async () => {
      throw new Error('WalletConnect session rejected');
    });
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
    });

    expect(screen.getByText('WalletConnect session rejected')).toBeTruthy();
    // Should have reverted to select view
    expect(screen.getByText('Connect Wallet')).toBeTruthy();
  });

  // ── isConnecting state ─────────────────────────────────────────────────────

  it('the selected wallet button is disabled while a connection is in progress', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    sdk.connectEIP1193Provider = vi.fn(() => new Promise(() => {})); // never resolves
    render(React.createElement(ConnectModal, { onClose }), { wrapper: makeWrapper(sdk) });
    act(() => { announceEip6963('MetaMask'); });

    const metamaskBtn = screen.getByText('MetaMask').closest('button') as HTMLButtonElement;
    expect(metamaskBtn.disabled).toBe(false);

    await act(async () => { fireEvent.click(metamaskBtn); });

    expect(metamaskBtn.disabled).toBe(true); // isConnecting=true
  });

  it('WalletConnect button is also disabled while an injected connection is in progress', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    sdk.connectEIP1193Provider = vi.fn(() => new Promise(() => {}));
    render(React.createElement(ConnectModal, { onClose }), { wrapper: makeWrapper(sdk) });
    act(() => { announceEip6963('MetaMask'); });

    await act(async () => {
      fireEvent.click(screen.getByText('MetaMask').closest('button')!);
    });

    const wcBtn = screen.getByText('WalletConnect').closest('button') as HTMLButtonElement;
    expect(wcBtn.disabled).toBe(true); // disabled={isConnecting}
  });

  // ── WC QR view: spinner ────────────────────────────────────────────────────

  it('shows spinner (no QR code) in QR view while waiting for the WC URI', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    // Never calls onDisplayUri → wcUri stays null
    sdk.connectWalletConnect = vi.fn(() => new Promise(() => {}));
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
      await Promise.resolve();
    });

    expect(screen.getByText('Scan with your wallet')).toBeTruthy(); // in QR view
    expect(screen.queryByTestId('qr-code')).toBeNull();             // no URI → spinner showing instead
  });

  // ── WC success path ────────────────────────────────────────────────────────

  it('onClose is NOT called when WC resolves after the user clicked Back (phantom-close fix)', async () => {
    window.innerWidth = 400; // Back button only exists in the narrow layout
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    let resolveWC!: () => void;
    sdk.connectWalletConnect = vi.fn(({ onDisplayUri }: any) => {
      onDisplayUri('wc:test-uri');
      return new Promise<void>((resolve) => { resolveWC = resolve; });
    });
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
      await Promise.resolve();
      await Promise.resolve();
    });

    // User goes back — cancels the WC session from the UI perspective
    fireEvent.click(screen.getByText('Back'));
    expect(screen.getByText('WalletConnect')).toBeTruthy(); // back to the wallet list

    // WC promise resolves anyway (phone completed the scan after user clicked Back)
    await act(async () => { resolveWC(); });

    // onClose must NOT have been called — user explicitly went back
    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls onClose when WalletConnect session promise resolves (user connected)', async () => {
    const sdk = makeSDK({ walletConnectProjectId: 'test-proj-id' });
    let resolveWC!: () => void;
    sdk.connectWalletConnect = vi.fn(({ onDisplayUri }: any) => {
      onDisplayUri('wc:test-uri');
      return new Promise<void>((resolve) => { resolveWC = resolve; });
    });
    renderModal(sdk);

    await act(async () => {
      fireEvent.click(screen.getByText('WalletConnect'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onClose).not.toHaveBeenCalled(); // still waiting

    // User scans + connects → promise resolves
    await act(async () => { resolveWC(); });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
