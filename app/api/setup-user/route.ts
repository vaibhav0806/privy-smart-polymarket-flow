import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { privy, buildSignerForWallet, getDelegatedWallet } from '@/lib/privy';
import { deriveUserCreds } from '@/lib/polymarket';

const redis = Redis.fromEnv();

export async function POST(req: NextRequest) {
  try {
    const { userDid } = await req.json();

    if (!userDid) {
      return NextResponse.json({ error: 'userDid is required' }, { status: 400 });
    }

    const user = await privy.getUser(userDid);
    const wallet = getDelegatedWallet(user);

    if (!wallet) {
      return NextResponse.json({ error: 'No delegated wallet found. User must delegate their EOA first.' }, { status: 400 });
    }

    const signer = await buildSignerForWallet(wallet.id, wallet.address);
    const creds = await deriveUserCreds(signer);

    await redis.set(`creds:${userDid}`, JSON.stringify(creds));
    await redis.set(`eoa:${userDid}`, JSON.stringify({ walletId: wallet.id, address: wallet.address }));

    return NextResponse.json({ success: true, eoaAddress: wallet.address });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
