// ─── @awarizon/swap-widget ────────────────────────────────────────────────────
// Drop-in React swap UI over @awarizon/swap.
//
//   <SwapWidget
//     config={{ zeroEx: { baseUrl: "/api/swap/0x" }, integrator: "my-app" }}
//     evmProvider={window.ethereum}
//     solanaWallet={phantom}
//     onConnectWallet={(type) => openConnectModal(type)}
//   />

export { SwapWidget } from './SwapWidget';
export type { SwapWidgetProps } from './SwapWidget';
export { useSwap } from './useSwap';
export type { UseSwapOptions, UseSwapReturn } from './useSwap';
export { useBalance } from './useBalance';

// Re-export the core so apps only need one import
export * from '@awarizon/swap';
