import type { AwarizonWeb3 } from '@awarizon/web3';

const SESSION_KEY = 'awarizon:session';

interface StoredSession {
  connector: 'injected' | 'walletconnect';
  address: string;
  chainId: number;
  savedAt: number;
}

export function saveSession(connector: 'injected' | 'walletconnect', address: string, chainId: number): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const session: StoredSession = { connector, address, chainId, savedAt: Date.now() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch { /* storage unavailable */ }
}

export function clearSession(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SESSION_KEY);
  } catch { /* storage unavailable */ }
}

function loadSession(): StoredSession | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as StoredSession;
    // Discard sessions older than 7 days
    if (Date.now() - session.savedAt > 7 * 24 * 60 * 60 * 1000) {
      clearSession();
      return null;
    }
    return session;
  } catch { return null; }
}

/**
 * Attempt to silently restore the previous wallet session on page load.
 * Only restores injected wallets (MetaMask, etc.) — WalletConnect requires
 * explicit re-connection due to its own session management.
 */
export async function tryRestoreSession(sdk: AwarizonWeb3): Promise<void> {
  const session = loadSession();
  if (!session || session.connector !== 'injected') return;

  const ethereum = (typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>).ethereum : null) as {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  } | null;

  if (!ethereum) return;

  try {
    // Check if wallet is still authorised (no user prompt)
    const accounts = await ethereum.request({ method: 'eth_accounts' }) as string[];
    if (!accounts || !accounts[0]) return;

    // Use viem to create a wallet client from the injected provider
    const { createWalletClient, custom } = await import('viem');
    const walletClient = createWalletClient({
      chain: sdk.chain,
      transport: custom(ethereum as Parameters<typeof custom>[0]),
    });

    sdk.connectWallet(walletClient, { name: 'Browser Wallet' });
  } catch { /* silent — don't disrupt the page if restore fails */ }
}
