import { useState, useEffect } from 'react'
import { ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { contract, useRead, useSDK } from '@awarizon/react-native'
import { ERC721_ABI } from '@awarizon/web3'
import type { Address } from '@awarizon/web3'

// Replace with your ERC-721 contract address on your configured chain.
const NFT_ADDRESS = '0x0000000000000000000000000000000000000000' as Address
const NFT = contract(NFT_ADDRESS, ERC721_ABI)

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <View style={s.row}>
      <Text style={s.label}>{label}</Text>
      {value === undefined
        ? <ActivityIndicator size="small" color="#FFE500" />
        : <Text style={s.value}>{value}</Text>}
    </View>
  )
}

export default function NftScreen() {
  const { data: name,   isLoading: l1, error: e1 } = useRead<string>(NFT.name())
  const { data: symbol, isLoading: l2, error: e2 } = useRead<string>(NFT.symbol())
  const awarizon = useSDK()

  const [tokenId,       setTokenId]       = useState('')
  const [owner,         setOwner]         = useState<string | null>(null)
  const [uri,           setUri]           = useState<string | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError,   setLookupError]   = useState<string | null>(null)

  const collectionError = e1?.message ?? e2?.message ?? null

  async function handleLookup() {
    if (!tokenId) return
    setLookupLoading(true)
    setLookupError(null)
    setOwner(null)
    setUri(null)
    try {
      const id = BigInt(tokenId)
      const nft = await awarizon.contract({ address: NFT_ADDRESS, abi: ERC721_ABI })
      const [o, u] = await Promise.all([nft.ownerOf(id), nft.tokenURI(id)])
      setOwner(String(o))
      setUri(String(u))
    } catch (e) {
      setLookupError(e instanceof Error ? e.message : 'Lookup failed')
    } finally {
      setLookupLoading(false)
    }
  }

  return (
    <ScrollView style={s.bg} contentContainerStyle={s.container}>
      <View style={s.hero}>
        <Text style={s.badge}>ERC-721</Text>
        <Text style={s.heading}>NFT Collection</Text>
        <Text style={s.sub}>
          Replace NFT_ADDRESS in this file with your ERC-721 contract address.
        </Text>
      </View>

      {collectionError && (
        <View style={s.errorBox}>
          <Text style={s.errorText}>{collectionError}</Text>
        </View>
      )}

      <View style={s.card}>
        <Text style={s.cardTitle}>Collection Info</Text>
        <Text style={s.hint}>{NFT_ADDRESS.slice(0, 6)}…{NFT_ADDRESS.slice(-4)}</Text>
        <Row label="name()"   value={l1 ? undefined : name   ?? '—'} />
        <Row label="symbol()" value={l2 ? undefined : symbol ?? '—'} />
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>Token Lookup</Text>
        <View style={s.inputRow}>
          <TextInput
            style={s.input}
            value={tokenId}
            onChangeText={setTokenId}
            placeholder="Token ID"
            placeholderTextColor="#4b5563"
            keyboardType="numeric"
          />
          <TouchableOpacity
            style={[s.button, (!tokenId || lookupLoading) && s.buttonDisabled]}
            onPress={handleLookup}
            disabled={!tokenId || lookupLoading}
          >
            <Text style={s.buttonText}>{lookupLoading ? 'Loading…' : 'Look up'}</Text>
          </TouchableOpacity>
        </View>
        {lookupError && <Text style={s.errorText}>{lookupError}</Text>}
        {owner !== null && (
          <Row label="ownerOf()" value={`${owner.slice(0, 6)}…${owner.slice(-4)}`} />
        )}
        {uri !== null && (
          <View>
            <Text style={s.hint}>tokenURI()</Text>
            <Text style={s.uriText}>{uri}</Text>
          </View>
        )}
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>Usage Notes</Text>
        <Text style={s.step}>1. Replace NFT_ADDRESS at the top of this file</Text>
        <Text style={s.step}>2. No ABI needed — ERC721_ABI is built into the SDK</Text>
        <Text style={s.step}>3. Enter a token ID and tap Look up to call <Text style={s.code}>ownerOf</Text> and <Text style={s.code}>tokenURI</Text></Text>
        <Text style={s.step}>4. Use <Text style={s.code}>awarizon.contract()</Text> for on-demand reads in handlers</Text>
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  bg:             { flex: 1, backgroundColor: '#0a0a0a' },
  container:      { padding: 20, paddingBottom: 40 },
  hero:           { marginBottom: 24 },
  badge:          { color: '#FFE500', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 },
  heading:        { color: '#fff', fontSize: 28, fontWeight: '800', marginBottom: 6 },
  sub:            { color: '#9ca3af', fontSize: 15, lineHeight: 22 },
  card:           { backgroundColor: '#111', borderWidth: 1, borderColor: '#1f1f1f', borderRadius: 12, padding: 16, marginBottom: 16 },
  cardTitle:      { color: '#fff', fontWeight: '700', fontSize: 15, marginBottom: 12 },
  hint:           { color: '#4b5563', fontSize: 11, marginBottom: 8 },
  row:            { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#1f1f1f' },
  label:          { color: '#9ca3af', fontSize: 13 },
  value:          { color: '#e5e7eb', fontSize: 13, fontWeight: '500', fontFamily: 'monospace' },
  inputRow:       { flexDirection: 'row', gap: 8, marginBottom: 12 },
  input:          { flex: 1, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#333', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, color: '#e5e7eb', fontFamily: 'monospace', fontSize: 13 },
  button:         { backgroundColor: '#FFE500', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' },
  buttonDisabled: { opacity: 0.4 },
  buttonText:     { color: '#000', fontWeight: '700', fontSize: 12 },
  errorBox:       { backgroundColor: 'rgba(239,68,68,0.1)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)', borderRadius: 8, padding: 12, marginBottom: 16 },
  errorText:      { color: '#f87171', fontSize: 12, fontFamily: 'monospace' },
  uriText:        { color: '#e5e7eb', fontSize: 12, fontFamily: 'monospace', marginTop: 4 },
  step:           { color: '#9ca3af', fontSize: 13, lineHeight: 22, marginBottom: 4 },
  code:           { color: '#FFE500', fontFamily: 'monospace' },
})
