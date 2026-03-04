import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { buildSignerForWallet } from '@/lib/privy';
import { buildClobClient, findMarket, Side, OrderType } from '@/lib/polymarket';
import type { ClobCreds } from '@/lib/polymarket';

const redis = Redis.fromEnv();

export async function POST(req: NextRequest) {
  try {
    const { userDid, query, amount, price, outcome } = await req.json();

    if (!userDid || !query || amount == null || price == null || !outcome) {
      return NextResponse.json({ error: 'Missing required fields: userDid, query, amount, price, outcome' }, { status: 400 });
    }

    const [rawCreds, rawEoa] = await Promise.all([
      redis.get(`creds:${userDid}`),
      redis.get(`eoa:${userDid}`),
    ]);

    if (!rawCreds || !rawEoa) {
      return NextResponse.json({ error: 'User not set up. Call /api/setup-user first.' }, { status: 400 });
    }

    const creds: ClobCreds = typeof rawCreds === 'string' ? JSON.parse(rawCreds) : rawCreds as ClobCreds;
    const eoa: { walletId: string; address: string } = typeof rawEoa === 'string' ? JSON.parse(rawEoa) : rawEoa as { walletId: string; address: string };

    if (amount * price < 1) {
      return NextResponse.json({ error: 'Order value (amount * price) must be at least 1 USDC.' }, { status: 400 });
    }

    const signer = await buildSignerForWallet(eoa.walletId, eoa.address);
    const clobClient = buildClobClient(signer, creds, eoa.address);
    const market = await findMarket(query);

    const tokenId = outcome === 'yes' ? market.tokenIds[0] : market.tokenIds[1];

    const resp = await clobClient.createAndPostOrder({
      tokenID: tokenId,
      price,
      side: Side.BUY,
      size: amount,
      orderType: OrderType.GTC,
      tickSize: market.tickSize as any,
      negRisk: market.negRisk,
    });

    if (resp.errorMsg) {
      return NextResponse.json({ error: resp.errorMsg }, { status: 500 });
    }

    return NextResponse.json({ orderId: resp.orderID, status: resp.status, market: market.question });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
