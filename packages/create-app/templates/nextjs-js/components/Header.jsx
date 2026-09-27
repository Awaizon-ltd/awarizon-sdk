'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ConnectButton, ChainIcon, useWallet, getChainName } from '@awarizon/react'

const NAV = [
  { href: '/',       label: 'Markets' },
  { href: '/nft',    label: 'NFT'     },
  { href: '/wallet', label: 'Wallet'  },
]

export function Header() {
  const pathname = usePathname()
  const { chainId } = useWallet()
  const displayChainId = chainId ?? 8453
  const chainName = getChainName(displayChainId)

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-zinc-950/70 backdrop-blur-2xl">
      <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-8">

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-yellow-400" />
          <span className="text-sm font-semibold text-white">{'{{project-name}}'}</span>
        </div>

        <nav className="flex items-center">
          {NAV.map(({ href, label }) => {
            const active = pathname === href
            return (
              <Link
                key={href}
                href={href}
                className={[
                  'relative px-4 py-2 text-sm font-medium transition-colors',
                  active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300',
                ].join(' ')}
              >
                {label}
                {active && (
                  <span className="absolute bottom-0 left-4 right-4 h-px bg-yellow-400" />
                )}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 text-xs text-zinc-400 font-medium">
            <ChainIcon chainId={displayChainId} size={16} radiusFraction={0.5} />
            {chainName}
          </div>
          {process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID && <ConnectButton />}
        </div>

      </div>
    </header>
  )
}
