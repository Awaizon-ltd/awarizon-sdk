import { useState } from 'react'
import { usePrices, ConnectButton, TokenIcon, ChainIcon, useWallet, getChainName } from '@awarizon/react'
import { Skeleton }   from './components/ui/Skeleton'
import { NftPage }    from './pages/NftPage'
import { WalletPage } from './pages/WalletPage'

type Page = 'home' | 'nft' | 'wallet'

const NAV: { id: Page; label: string }[] = [
  { id: 'home',   label: 'Markets' },
  { id: 'nft',    label: 'NFT'     },
  { id: 'wallet', label: 'Wallet'  },
]

const TOKENS = [
  { symbol: 'ETH',   name: 'Ethereum' },
  { symbol: 'BTC',   name: 'Bitcoin'  },
  { symbol: 'USDC',  name: 'USD Coin' },
  { symbol: 'BNB',   name: 'BNB'      },
  { symbol: 'HYPE',  name: 'Hyperliquid' },
]

function HomePage() {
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

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const { chainId } = useWallet()
  const displayChainId = chainId ?? 8453
  const chainName = getChainName(displayChainId)

  return (
    <div className="min-h-screen">

      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-zinc-950/70 backdrop-blur-2xl">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-8">

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-yellow-400" />
            <span className="text-sm font-semibold text-white">{'{{project-name}}'}</span>
          </div>

          <nav className="flex items-center">
            {NAV.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setPage(id)}
                className={[
                  'relative px-4 py-2 text-sm font-medium transition-colors',
                  page === id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300',
                ].join(' ')}
              >
                {label}
                {page === id && (
                  <span className="absolute bottom-0 left-4 right-4 h-px bg-yellow-400" />
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 text-xs text-zinc-400 font-medium">
              <ChainIcon chainId={displayChainId} size={16} radiusFraction={0.5} />
              {chainName}
            </div>
            {import.meta.env.VITE_WALLETCONNECT_PROJECT_ID && <ConnectButton />}
          </div>

        </div>
      </header>

      {page === 'home'   && <HomePage />}
      {page === 'nft'    && <NftPage />}
      {page === 'wallet' && <WalletPage />}
    </div>
  )
}
