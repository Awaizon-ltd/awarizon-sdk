import { useEffect } from 'react';
import type { WalletClient } from 'viem';
import { useSDK } from '../context';

// ─── Options ──────────────────────────────────────────────────────────────────

export interface UseWagmiSyncOptions {
  /**
   * Human-readable name of the connector shown in the UI.
   * e.g. "MetaMask", "Coinbase Wallet", "WalletConnect"
   */
  connectorName?: string;
  /**
   * URL to the connector's icon image. Passed through to ConnectorInfo.
   */
  connectorIcon?: string;
  /**
   * Called once after the wallet is successfully injected into the SDK.
   * Useful for analytics or UI feedback.
   */
  onConnect?: (address: string) => void;
  /**
   * Called after the wallet is removed from the SDK (user disconnected).
   */
  onDisconnect?: () => void;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * One-line integration between wagmi / RainbowKit and the Awarizon SDK.
 *
 * Call this inside a component that is wrapped by both `<WagmiProvider>` and
 * `<AwarizonProvider>`. Pass the result of wagmi's `useWalletClient()` directly
 * — this hook handles the connect/disconnect sync automatically.
 *
 * @example — wagmi
 * ```tsx
 * import { useWalletClient } from "wagmi"
 * import { useWagmiSync } from "@awarizon/react"
 *
 * function App() {
 *   const { data: walletClient } = useWalletClient()
 *   useWagmiSync(walletClient)          // one line — done
 *   // ...
 * }
 * ```
 *
 * @example — RainbowKit (same pattern, just add ConnectButton)
 * ```tsx
 * import { ConnectButton } from "@rainbow-me/rainbowkit"
 * import { useWalletClient } from "wagmi"
 * import { useWagmiSync } from "@awarizon/react"
 *
 * function Navbar() {
 *   const { data: walletClient } = useWalletClient()
 *   useWagmiSync(walletClient, { connectorName: "RainbowKit" })
 *   return <ConnectButton />
 * }
 * ```
 *
 * @param walletClient - The value of `useWalletClient().data` from wagmi.
 *                       Pass `undefined` or `null` to signal a disconnect.
 * @param options      - Optional metadata and lifecycle callbacks.
 */
export function useWagmiSync(
  walletClient: WalletClient | undefined | null,
  options: UseWagmiSyncOptions = {},
): void {
  const awarizon = useSDK();
  const { connectorName, connectorIcon, onConnect, onDisconnect } = options;

  useEffect(() => {
    if (walletClient) {
      awarizon.connectWallet(walletClient, {
        name: connectorName,
        icon: connectorIcon,
      });

      const address = walletClient.account?.address;
      if (address && onConnect) {
        onConnect(address);
      }
    } else {
      awarizon.disconnectWallet();
      if (onDisconnect) {
        onDisconnect();
      }
    }
  // connectorName/Icon/callbacks are primitive/function refs — they won't
  // cause spurious re-syncs since wagmi re-renders control the loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletClient, awarizon]);
}
