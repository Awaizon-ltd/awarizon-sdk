import { ScrollView, View, Text, StyleSheet, ActivityIndicator } from 'react-native'
import { usePrices, TokenIcon } from '@awarizon/react-native'

const TOKENS = [
  { symbol: 'ETH',   name: 'Ethereum' },
  { symbol: 'BTC',   name: 'Bitcoin'  },
  { symbol: 'USDC',  name: 'USD Coin' },
  { symbol: 'BNB',   name: 'BNB'      },
  { symbol: 'HYPE',  name: 'Hyperliquid' },
]

export default function HomeScreen() {
  const { prices, isLoading } = usePrices(TOKENS.map(t => t.symbol))

  return (
    <ScrollView style={s.bg} contentContainerStyle={s.container}>
      <View style={s.grid}>
        {TOKENS.map(({ symbol, name }) => {
          const price = prices[symbol]?.price
          return (
            <View key={symbol} style={s.card}>
              <View style={s.iconWrap}>
                <TokenIcon symbol={symbol} size={40} radiusFraction={0.28} />
              </View>
              <Text style={s.symbol}>{symbol}</Text>
              <Text style={s.name}>{name}</Text>
              <View style={s.priceRow}>
                {isLoading
                  ? <ActivityIndicator size="small" color="#FFE500" />
                  : <Text style={s.price}>
                      {price != null
                        ? `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '—'}
                    </Text>}
              </View>
            </View>
          )
        })}
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  bg:        { flex: 1, backgroundColor: '#0a0a0a' },
  container: { padding: 16, paddingBottom: 40 },
  grid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card:      { width: '47%', backgroundColor: '#111827', borderWidth: 1, borderColor: '#1f2937', borderRadius: 16, padding: 16 },
  iconWrap:  { marginBottom: 12 },
  symbol:    { color: '#6b7280', fontSize: 11, fontWeight: '600', marginBottom: 2 },
  name:      { color: '#374151', fontSize: 11, marginBottom: 10 },
  priceRow:  { minHeight: 22, justifyContent: 'center' },
  price:     { color: '#f9fafb', fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
})
