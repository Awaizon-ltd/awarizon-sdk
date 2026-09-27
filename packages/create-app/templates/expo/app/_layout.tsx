import { Stack } from 'expo-router'
import { AwarizonWeb3 } from '@awarizon/web3'
import { AwarizonProvider } from '@awarizon/react-native'

// Create the SDK instance once at the module level.
// apiKey: from EXPO_PUBLIC_AWARIZON_API_KEY in .env
const awarizon = new AwarizonWeb3({
  chain:  'base',
  apiKey: process.env.EXPO_PUBLIC_AWARIZON_API_KEY!,
})

export default function RootLayout() {
  return (
    <AwarizonProvider awarizon={awarizon}>
      <Stack
        screenOptions={{
          headerStyle:     { backgroundColor: '#000' },
          headerTintColor: '#fff',
          contentStyle:    { backgroundColor: '#0a0a0a' },
        }}
      />
    </AwarizonProvider>
  )
}
