'use client'

import { useState } from 'react'
import { useNFT } from '@awarizon/react'
import type { Address } from '@awarizon/web3'
import { Badge }    from '@/components/ui/Badge'
import { Button }   from '@/components/ui/Button'
import { Card }     from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'

// Replace with your ERC-721 contract address on your configured chain.
const NFT_ADDRESS = '0x0000000000000000000000000000000000000000' as Address

function DataRow({ label, value, loading }: { label: string; value?: string; loading: boolean }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-zinc-800/50 last:border-0">
      <code className="text-[11px] text-yellow-400/70 font-mono">{label}</code>
      {loading
        ? <Skeleton className="h-3.5 w-28" />
        : <span className="font-mono text-xs text-zinc-300">{value ?? '—'}</span>}
    </div>
  )
}

export default function NftPage() {
  const { name, symbol, isLoading, error, ownerOf, tokenURI } = useNFT(NFT_ADDRESS)

  const [tokenId,      setTokenId]      = useState('')
  const [owner,        setOwner]        = useState<string | null>(null)
  const [uri,          setUri]          = useState<string | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError,  setLookupError]  = useState<string | null>(null)

  async function handleLookup() {
    if (!tokenId) return
    setLookupLoading(true)
    setLookupError(null)
    setOwner(null)
    setUri(null)
    try {
      const id = BigInt(tokenId)
      const [o, u] = await Promise.all([ownerOf(id), tokenURI(id)])
      setOwner(o)
      setUri(u)
    } catch (e) {
      setLookupError(e instanceof Error ? e.message : 'Lookup failed')
    } finally {
      setLookupLoading(false)
    }
  }

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">

      {/* ── Hero ───────────────────────────────────────── */}
      <div className="mb-10">
        <Badge variant="outline" className="mb-5">ERC-721</Badge>
        <h1 className="text-4xl font-bold tracking-tight text-white mb-3">NFT Collection</h1>
        <p className="text-zinc-400 text-base max-w-lg leading-relaxed">
          Zero-ABI reads from any ERC-721 contract using{' '}
          <code className="font-mono text-[11px] text-yellow-400/80">useNFT</code>.
          Replace <code className="font-mono text-[11px] text-yellow-400/80">NFT_ADDRESS</code> at the top of this file.
        </p>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl">
          <code className="font-mono text-xs text-red-400">{error.message}</code>
        </div>
      )}

      {/* ── Cards ──────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-4 mb-4">

        <Card>
          <div className="mb-4">
            <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-1.5">Collection Info</p>
            <code className="font-mono text-xs text-zinc-500">
              {NFT_ADDRESS.slice(0, 6)}…{NFT_ADDRESS.slice(-4)}
            </code>
          </div>
          <DataRow label="name()"   value={name   ?? undefined} loading={isLoading} />
          <DataRow label="symbol()" value={symbol ?? undefined} loading={isLoading} />
        </Card>

        <Card>
          <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-4">Token Lookup</p>
          <div className="flex gap-2 mb-4">
            <input
              type="number"
              min="0"
              value={tokenId}
              onChange={e => setTokenId(e.target.value)}
              placeholder="Token ID"
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 font-mono text-xs text-zinc-200 placeholder-zinc-600 outline-none focus:border-yellow-400/40"
            />
            <Button onClick={handleLookup} disabled={!tokenId || lookupLoading}>
              {lookupLoading ? 'Loading…' : 'Look up'}
            </Button>
          </div>
          {lookupError && (
            <p className="font-mono text-[11px] text-red-400 mb-3">{lookupError}</p>
          )}
          {owner !== null && (
            <DataRow
              label="ownerOf()"
              value={`${owner.slice(0, 6)}…${owner.slice(-4)}`}
              loading={false}
            />
          )}
          {uri !== null && (
            <div className="pt-3">
              <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-1.5">tokenURI()</p>
              <p className="font-mono text-xs text-zinc-300 break-all">{uri}</p>
            </div>
          )}
        </Card>
      </div>

      {/* ── Notes ──────────────────────────────────────── */}
      <Card>
        <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-4">Usage Notes</p>
        <ul className="space-y-3">
          {[
            ['01', 'Replace NFT_ADDRESS with any ERC-721 contract on your configured chain'],
            ['02', 'useNFT requires no ABI — the SDK uses the built-in ERC-721 interface'],
            ['03', 'ownerOf(tokenId) returns the owner address of a specific token'],
            ['04', 'tokenURI(tokenId) returns the metadata URI (IPFS, Arweave, HTTP, etc.)'],
            ['05', 'balanceOf(address) counts how many tokens a given address holds'],
          ].map(([n, s]) => (
            <li key={n} className="flex items-start gap-3">
              <span className="font-mono text-[10px] text-yellow-400/50 mt-0.5 shrink-0 select-none">{n}</span>
              <span className="text-sm text-zinc-400 leading-relaxed">{s}</span>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  )
}
