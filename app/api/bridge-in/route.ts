import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { bridgeInToPolygon } from '@/lib/bridge';

const redis = Redis.fromEnv();

export async function POST(req: NextRequest) {
  try {
    const { userDid, amountUsdc } = await req.json();

    if (!userDid || !amountUsdc) {
      return NextResponse.json({ error: 'userDid and amountUsdc are required' }, { status: 400 });
    }

    const rawEoa = await redis.get(`eoa:${userDid}`);

    if (!rawEoa) {
      return NextResponse.json({ error: 'User not set up. Call /api/setup-user first.' }, { status: 400 });
    }

    const eoa: { walletId: string; address: string } =
      typeof rawEoa === 'string' ? JSON.parse(rawEoa) : (rawEoa as { walletId: string; address: string });

    const txSignature = await bridgeInToPolygon({ amountUsdc, polygonRecipient: eoa.address });

    return NextResponse.json({ txSignature, recipient: eoa.address });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
