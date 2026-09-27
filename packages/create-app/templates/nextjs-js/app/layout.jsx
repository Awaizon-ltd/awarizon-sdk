import { Providers } from '@/components/Providers'
import { Header } from '@/components/Header'
import './globals.css'

/** @type {import('next').Metadata} */
export const metadata = {
  title: '{{ProjectName}}',
  description: 'Built with the Awarizon Web3 SDK',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Header />
          {children}
        </Providers>
      </body>
    </html>
  )
}
