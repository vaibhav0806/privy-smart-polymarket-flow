import { NextResponse } from 'next/server';
import { privy } from '@/lib/privy';

/**
 * One-time setup: creates the server-owned Solana infra wallet via Privy.
 * Run this ONCE, then copy the returned walletId and address into .env.local.
 *
 * GET /api/setup-server
 *
 * If SOLANA_WALLET_ID is already set, returns the existing values instead.
 */
export async function GET() {
  try {
    // If already configured, just return the existing values
    if (process.env.SOLANA_WALLET_ID) {
      return NextResponse.json({
        alreadyConfigured: true,
        walletId: process.env.SOLANA_WALLET_ID,
        address: process.env.SOLANA_WALLET_ADDRESS,
        message: 'Solana infra wallet already configured in env.',
      });
    }

    // Create a new server-owned Solana wallet
    const wallet = await (privy as any).walletApi.create({ chainType: 'solana' });

    return NextResponse.json({
      alreadyConfigured: false,
      walletId: wallet.id,
      address: wallet.address,
      message: 'Solana infra wallet created. Add these to your .env.local and restart the server.',
      envVars: `SOLANA_WALLET_ID=${wallet.id}\nSOLANA_WALLET_ADDRESS=${wallet.address}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
