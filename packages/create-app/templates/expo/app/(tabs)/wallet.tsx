import { useState, useEffect } from 'react'
import { ScrollView, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { useSDK, useRNWallet, usePrices, TokenIcon } from '@awarizon/react-native'
import { formatEther } from 'viem'
import type { Address } from '@awarizon/web3'

const ASSETS = [
  { symbol: 'ETH',  name: 'Ethereum'    },
  { symbol: 'BTC',  name: 'Bitcoin'     },
  { symbol: 'USDC', name: 'USD Coin'    },
  { symbol: 'BNB',  name: 'BNB'         },
  { symbol: 'HYPE', name: 'Hyperliquid' },
]

export default function WalletScreen() {
  const awarizon = useSDK()
  const { address, isConnected, isLoading: walletLoading, create } = useRNWallet({ awarizon })
  const { prices, isLoading: pricesLoading } = usePrices(ASSETS.map(a => a.symbol))

  const [nativeBalance, setNativeBalance] = useState<string | null>(null)
  const [balanceLoading, setBalanceLoading] = useState(false)

  useEffect(() => {
    if (!address) { setNativeBalance(null); return }
    setBalanceLoading(true)
    awarizon.publicClient
      .getBalance({ address: address as Address })
      .then(bal => setNativeBalance(formatEther(bal)))
      .catch(() => setNativeBalance(null))
      .finally(() => setBalanceLoading(false))
  }, [address, awarizon])

  const ethPrice = prices['ETH']?.price
  const ethFiatValue =
    nativeBalance != null && ethPrice != null
      ? `$${(parseFloat(nativeBalance) * ethPrice).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
      : null

  return (
    <ScrollView style={s.bg} contentContainerStyle={s.container}>
      <View style={s.hero}>
        <Text style={s.badge}>Portfolio</Text>
        <Text style={s.heading}>Wallet</Text>
        <Text style={s.sub}>
          Native balance and market prices via <Text style={s.code}>useRNWallet</Text> and <Text style={s.code}>usePrices</Text>.
        </Text>
      </View>

      {!isConnected ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>No Wallet</Text>
          <Text style={s.sub}>Create a wallet to view your balance and portfolio.</Text>
          <TouchableOpacity
            style={[s.button, walletLoading && s.buttonDisabled]}
            onPress={create}
            disabled={walletLoading}
          >
            {walletLoading
              ? <ActivityIndicator size="small" color="#000" />
              : <Text style={s.buttonText}>Create Wallet</Text>}
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={s.card}>
            <Text style={s.cardTitle}>Account</Text>
            <View style={s.dataRow}>
              <Text style={s.dataLabel}>Address</Text>
              <Text style={s.dataValue}>{address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '—'}</Text>
            </View>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>Balance</Text>
            <View style={s.assetRow}>
              <TokenIcon symbol="ETH" size={36} radiusFraction={0.5} />
              <View style={s.assetMeta}>
                <Text style={s.assetSymbol}>ETH</Text>
                <Text style={s.assetName}>Ethereum</Text>
              </View>
              <View style={s.assetRight}>
                {balanceLoading
                  ? <ActivityIndicator size="small" color="#FFE500" />
                  : <>
                      <Text style={s.assetValue}>
                        {nativeBalance != null ? `${parseFloat(nativeBalance).toFixed(6)} ETH` : '—'}
                      </Text>
                      {ethFiatValue && <Text style={s.assetSub}>{ethFiatValue}</Text>}
                    </>
                }
              </View>
            </View>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>Assets</Text>
            {ASSETS.map(({ symbol, name }, i) => {
              const price = prices[symbol]?.price
              return (
                <View key={symbol} style={[s.assetRow, i < ASSETS.length - 1 && s.assetBorder]}>
                  <TokenIcon symbol={symbol} size={36} radiusFraction={0.28} />
                  <View style={s.assetMeta}>
                    <Text style={s.assetSymbol}>{symbol}</Text>
                    <Text style={s.assetName}>{name}</Text>
                  </View>
                  <View style={s.assetRight}>
                    {pricesLoading
                      ? <ActivityIndicator size="small" color="#FFE500" />
                      : <Text style={s.assetValue}>
                          {price != null
                            ? `$${price.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                            : '—'}
                        </Text>
                    }
                    <Text style={s.assetSub}>USD</Text>
                  </View>
                </View>
              )
            })}
          </View>
        </>
      )}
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
  dataRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  dataLabel:      { color: '#9ca3af', fontSize: 13 },
  dataValue:      { color: '#e5e7eb', fontSize: 13, fontWeight: '500', fontFamily: 'monospace' },
  assetRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  assetBorder:    { borderBottomWidth: 1, borderBottomColor: '#1f1f1f' },
  assetMeta:      { flex: 1 },
  assetSymbol:    { color: '#fff', fontSize: 14, fontWeight: '600' },
  assetName:      { color: '#6b7280', fontSize: 12, marginTop: 2 },
  assetRight:     { alignItems: 'flex-end' },
  assetValue:     { color: '#e5e7eb', fontSize: 14, fontWeight: '500' },
  assetSub:       { color: '#6b7280', fontSize: 11, marginTop: 2 },
  button:         { backgroundColor: '#FFE500', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', marginTop: 16 },
  buttonDisabled: { opacity: 0.4 },
  buttonText:     { color: '#000', fontWeight: '700', fontSize: 13 },
  code:           { color: '#FFE500', fontFamily: 'monospace' },
})
