'use client'

import { useWallet, useNativeBalance, usePrices, ConnectButton, TokenIcon, ChainIcon, getChainNativeSymbol, getChainName } from '@awarizon/react'
import { Badge }    from '@/components/ui/Badge'
import { Card }     from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'

const ASSETS = [
  { symbol: 'ETH',  name: 'Ethereum'    },
  { symbol: 'BTC',  name: 'Bitcoin'     },
  { symbol: 'USDC', name: 'USD Coin'    },
  { symbol: 'BNB',  name: 'BNB'         },
  { symbol: 'HYPE', name: 'Hyperliquid' },
]

function DataRow({ label, value, loading }: { label: string; value?: string; loading: boolean }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-zinc-800/50 last:border-0">
      <span className="font-mono text-[10px] text-zinc-600 uppercase tracking-widest">{label}</span>
      {loading
        ? <Skeleton className="h-3.5 w-32" />
        : <span className="font-mono text-xs text-zinc-300">{value ?? '—'}</span>}
    </div>
  )
}

export default function WalletPage() {
  const { address, isConnected, chainId, connectorInfo } = useWallet()
  const nativeSymbol = chainId != null ? getChainNativeSymbol(chainId) : 'ETH'
  const { formatted: nativeBalance, isLoading: balanceLoading } = useNativeBalance(
    address ?? undefined,
    12_000,
  )
  const { prices, isLoading: pricesLoading } = usePrices(ASSETS.map(a => a.symbol))

  const ethFiatValue =
    nativeBalance != null && prices['ETH']?.price != null
      ? `$${(parseFloat(nativeBalance) * prices['ETH'].price).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
      : undefined

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">

      {/* ── Hero ───────────────────────────────────────── */}
      <div className="mb-10">
        <Badge variant="outline" className="mb-5">Portfolio</Badge>
        <h1 className="text-4xl font-bold tracking-tight text-white mb-3">Wallet</h1>
        <p className="text-zinc-400 text-base max-w-lg leading-relaxed">
          Live balance and portfolio data via{' '}
          <code className="font-mono text-[11px] text-yellow-400/80">useWallet</code>,{' '}
          <code className="font-mono text-[11px] text-yellow-400/80">useNativeBalance</code>, and{' '}
          <code className="font-mono text-[11px] text-yellow-400/80">usePrices</code>.
        </p>
      </div>

      {!isConnected ? (
        <Card className="py-12 flex flex-col items-center text-center">
          <p className="font-mono text-[10px] tracking-widest text-zinc-600 uppercase mb-3">
            No Wallet Connected
          </p>
          <p className="text-zinc-400 text-sm mb-6 max-w-sm leading-relaxed">
            Connect a wallet to view your address, native balance, and real-time portfolio value.
          </p>
          <ConnectButton />
        </Card>
      ) : (
        <>
          {/* ── Account ──────────────────────────────────── */}
          <Card className="mb-4">
            <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-4">Account</p>
            <DataRow label="Address"   value={address ?? undefined}                          loading={false} />
            <DataRow label="Chain"     value={chainId != null ? getChainName(chainId) : undefined} loading={false} />
            <DataRow label="Connector" value={connectorInfo?.name ?? connectorInfo?.type}    loading={false} />
          </Card>

          {/* ── Balance ──────────────────────────────────── */}
          <Card className="mb-4">
            <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-3">Balance</p>
            <div className="flex items-center gap-3 py-2">
              {chainId != null
                ? <ChainIcon chainId={chainId} size={36} radiusFraction={0.5} />
                : <TokenIcon symbol={nativeSymbol} size={36} radiusFraction={0.5} />
              }
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white">{nativeSymbol}</p>
                <p className="text-xs text-zinc-500">{chainId != null ? getChainName(chainId) : 'Native'}</p>
              </div>
              <div className="text-right">
                {balanceLoading
                  ? <Skeleton className="h-4 w-28" />
                  : <>
                      <p className="text-sm font-medium text-white">
                        {nativeBalance != null ? `${parseFloat(nativeBalance).toFixed(6)} ${nativeSymbol}` : '—'}
                      </p>
                      {ethFiatValue && (
                        <p className="text-xs text-zinc-500">{ethFiatValue}</p>
                      )}
                    </>
                }
              </div>
            </div>
          </Card>

          {/* ── Assets ───────────────────────────────────── */}
          <Card>
            <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-3">Assets</p>
            <div className="divide-y divide-zinc-800/50">
              {ASSETS.map(({ symbol, name }) => {
                const price = prices[symbol]?.price
                return (
                  <div key={symbol} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <TokenIcon symbol={symbol} size={36} radiusFraction={0.28} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white">{symbol}</p>
                      <p className="text-xs text-zinc-500">{name}</p>
                    </div>
                    <div className="text-right">
                      {pricesLoading
                        ? <Skeleton className="h-4 w-20" />
                        : <p className="text-sm font-medium text-white">
                            {price != null
                              ? `$${price.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                              : '—'}
                          </p>
                      }
                      <p className="text-xs text-zinc-600">USD · usePrices</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </>
      )}
    </main>
  )
}
