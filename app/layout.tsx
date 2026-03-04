'use client';

import { PrivyProvider } from '@privy-io/react-auth';
import { SmartWalletsProvider } from '@privy-io/react-auth/smart-wallets';
import { polygon } from 'viem/chains';
import './globals.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PrivyProvider
          appId={process.env.NEXT_PUBLIC_PRIVY_APP_ID!}
          config={{
            defaultChain: polygon,
            supportedChains: [polygon],
            embeddedWallets: {
              createOnLogin: 'users-without-wallets',
            },
          }}
        >
          <SmartWalletsProvider>
            {children}
          </SmartWalletsProvider>
        </PrivyProvider>
      </body>
    </html>
  );
}
