import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { createWalletClient, createPublicClient, http, parseAbi } from 'viem';
import { polygon } from 'viem/chains';
import { createViemAccount } from '@privy-io/server-auth/viem';
import { privy } from '@/lib/privy';
import { USDC_E, CTF_ADDRESS } from '@/lib/polymarket';
import { bridgeOutToSolana } from '@/lib/bridge';

const redis = Redis.fromEnv();

const CTF_ABI = parseAbi([
  'function redeemPositions(address collateralToken, bytes32 parentCollectionId, bytes32 conditionId, uint256[] indexSets) external',
]);

const ERC20_ABI = parseAbi(['function balanceOf(address owner) view returns (uint256)']);

export async function POST(req: NextRequest) {
  try {
    const { userDid, conditionId } = await req.json();

    if (!userDid || !conditionId) {
      return NextResponse.json({ error: 'userDid and conditionId are required' }, { status: 400 });
    }

    const rawEoa = await redis.get(`eoa:${userDid}`);

    if (!rawEoa) {
      return NextResponse.json({ error: 'User not set up. Call /api/setup-user first.' }, { status: 400 });
    }

    const eoa: { walletId: string; address: string } =
      typeof rawEoa === 'string' ? JSON.parse(rawEoa) : (rawEoa as { walletId: string; address: string });

    const account = await createViemAccount({ privy, walletId: eoa.walletId, address: eoa.address as `0x${string}` });
    const walletClient = createWalletClient({
      account,
      chain: polygon,
      transport: http(process.env.POLYGON_RPC ?? 'https://polygon-rpc.com'),
    });

    const redeemHash = await walletClient.writeContract({
      address: CTF_ADDRESS as `0x${string}`,
      abi: CTF_ABI,
      functionName: 'redeemPositions',
      args: [
        USDC_E as `0x${string}`,
        `0x${'00'.repeat(32)}` as `0x${string}`,
        conditionId as `0x${string}`,
        [1n, 2n],
      ],
    });

    const publicClient = createPublicClient({
      chain: polygon,
      transport: http(process.env.POLYGON_RPC ?? 'https://polygon-rpc.com'),
    });

    const balance = await publicClient.readContract({
      address: USDC_E as `0x${string}`,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [eoa.address as `0x${string}`],
    });

    let bridgeHash: string | null = null;
    if (balance > 0n) {
      bridgeHash = await bridgeOutToSolana({ walletId: eoa.walletId, eoaAddress: eoa.address, amountWei: balance });
    }

    return NextResponse.json({ redeemTxHash: redeemHash, bridgeTxHash: bridgeHash, usdceRedeemed: balance.toString() });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
