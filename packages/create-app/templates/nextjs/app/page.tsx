'use client'

import { usePrices, TokenIcon } from '@awarizon/react'
import { Skeleton } from '@/components/ui/Skeleton'

const TOKENS = [
  { symbol: 'ETH',   name: 'Ethereum' },
  { symbol: 'BTC',   name: 'Bitcoin'  },
  { symbol: 'USDC',  name: 'USD Coin' },
  { symbol: 'BNB',   name: 'BNB'      },
  { symbol: 'HYPE',  name: 'Hyperliquid' },
]

export default function Home() {
  const { prices, isLoading } = usePrices(TOKENS.map(t => t.symbol))

  return (
    <main className="max-w-5xl mx-auto px-6 py-10">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {TOKENS.map(({ symbol, name }) => {
          const price = prices[symbol]?.price
          return (
            <div
              key={symbol}
              className="bg-zinc-900/40 border border-zinc-800/40 rounded-2xl p-5 hover:bg-zinc-900/60 hover:border-zinc-700/50 transition-all cursor-default"
            >
              <div className="mb-4">
                <div className="mb-3">
                  <TokenIcon symbol={symbol} size={40} radiusFraction={0.28} />
                </div>
                <p className="text-[11px] text-zinc-500 font-medium mb-0.5">{symbol}</p>
                <p className="text-xs text-zinc-600">{name}</p>
              </div>
              <div className="text-lg font-semibold text-white tracking-tight">
                {isLoading
                  ? <Skeleton className="h-5 w-20" />
                  : price != null
                    ? `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : '—'}
              </div>
            </div>
          )
        })}
      </div>
    </main>
  )
}
