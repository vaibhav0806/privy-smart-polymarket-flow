import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { DATA_API } from '@/lib/polymarket';

const redis = Redis.fromEnv();

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userDid = searchParams.get('userDid');

    if (!userDid) {
      return NextResponse.json({ error: 'userDid query param is required' }, { status: 400 });
    }

    const rawEoa = await redis.get(`eoa:${userDid}`);

    if (!rawEoa) {
      return NextResponse.json({ error: 'User not set up. Call /api/setup-user first.' }, { status: 400 });
    }

    const eoa: { walletId: string; address: string } = typeof rawEoa === 'string' ? JSON.parse(rawEoa) : rawEoa as { walletId: string; address: string };

    const response = await fetch(`${DATA_API}/positions?user=${eoa.address}&sizeThreshold=.1`);

    if (!response.ok) {
      return NextResponse.json({ error: `Polymarket API error: ${response.statusText}` }, { status: response.status });
    }

    const data = await response.json();

    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
