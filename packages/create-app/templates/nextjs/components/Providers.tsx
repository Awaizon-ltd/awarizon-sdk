'use client'

import type { ReactNode } from 'react'
import { AwarizonWeb3 } from '@awarizon/web3'
import { AwarizonProvider } from '@awarizon/react'

// Created once at module level — survives across re-renders without re-instantiation.
// chain: EVM network — base, ethereum, polygon, etc.
// apiKey: from NEXT_PUBLIC_AWARIZON_API_KEY in .env.local
const awarizon = new AwarizonWeb3({
  chain:  'base',
  apiKey: process.env.NEXT_PUBLIC_AWARIZON_API_KEY!,
  walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
})

export function Providers({ children }: { children: ReactNode }) {
  return <AwarizonProvider awarizon={awarizon}>{children}</AwarizonProvider>
}
