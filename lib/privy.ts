import { PrivyClient } from '@privy-io/server-auth';
import { createViemAccount } from '@privy-io/server-auth/viem';
import { createWalletClient, http } from 'viem';
import { polygon } from 'viem/chains';
import { ethers } from 'ethers';
import { ViemEthersSigner } from './adapter';

const POLYGON_RPC = process.env.POLYGON_RPC ?? 'https://polygon-rpc.com';

export const privy = new PrivyClient(
  process.env.PRIVY_APP_ID ?? process.env.NEXT_PUBLIC_PRIVY_APP_ID!,
  process.env.PRIVY_APP_SECRET!,
  // authorizationPrivateKey enables signing for delegated actions
  {
    walletApi: {
      authorizationPrivateKey: process.env.PRIVY_AUTHORIZATION_PRIVATE_KEY,
    },
  } as any,
);

/**
 * Builds a ViemEthersSigner from a user's delegated embedded wallet.
 * walletId + address come from user.linked_accounts where delegated === true.
 */
export async function buildSignerForWallet(walletId: string, address: string): Promise<ViemEthersSigner> {
  const account = await createViemAccount({
    privy,
    walletId,
    address: address as `0x${string}`,
  });

  const walletClient = createWalletClient({
    account,
    chain: polygon,
    transport: http(POLYGON_RPC),
  });

  const provider = new ethers.providers.JsonRpcProvider(POLYGON_RPC, 137);
  return new ViemEthersSigner(walletClient, provider);
}

/**
 * Gets the user's delegated embedded EOA from their linked_accounts.
 * Returns null if the user hasn't delegated yet.
 */
export function getDelegatedWallet(user: Awaited<ReturnType<typeof privy.getUser>>) {
  return (user.linked_accounts as any[]).find(
    (acc: any) => acc.type === 'wallet' && acc.delegated === true,
  ) ?? null;
}
