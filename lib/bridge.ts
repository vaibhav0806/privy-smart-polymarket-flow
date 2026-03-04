import { Connection, VersionedTransaction } from '@solana/web3.js';
import { createWalletClient, http, parseAbi } from 'viem';
import { polygon } from 'viem/chains';
import { createViemAccount } from '@privy-io/server-auth/viem';
import { privy } from './privy';

const DEBRIDGE_API = 'https://dln.debridge.finance/v1.0';

const SOLANA_CHAIN_ID = '7565164';
const POLYGON_CHAIN_ID = '137';

const USDC_SOLANA = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
// USDC.e on Polygon — Polymarket collateral
const USDC_E_POLYGON = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';

// deBridge DLN gate on Polygon (needs ERC-20 approval before bridge-out)
const DEBRIDGE_GATE = '0xeF4fB24aD0916217251F553c0596F8Edc630EB66';

const ERC20_ABI = parseAbi([
  'function approve(address spender, uint256 amount) returns (bool)',
]);

/**
 * Bridge USDC from the server's Solana infra wallet → user's Polygon EOA (as USDC.e).
 * Server signs the Solana tx using Privy's wallet API.
 * Returns the Solana tx signature.
 */
export async function bridgeInToPolygon({
  amountUsdc,       // amount in raw units (6 decimals), e.g. 1500000 = 1.5 USDC
  polygonRecipient, // user's EOA address on Polygon
}: {
  amountUsdc: string;
  polygonRecipient: string;
}): Promise<string> {
  const solanaWalletId = process.env.SOLANA_WALLET_ID!;
  const solanaAddress = process.env.SOLANA_WALLET_ADDRESS!;
  const solanaRpc = process.env.SOLANA_RPC ?? 'https://api.mainnet-beta.solana.com';

  const connection = new Connection(solanaRpc, 'confirmed');

  // 1. Get bridge tx from deBridge
  const params = new URLSearchParams({
    srcChainId: SOLANA_CHAIN_ID,
    srcChainTokenIn: USDC_SOLANA,
    srcChainTokenInAmount: amountUsdc,
    dstChainId: POLYGON_CHAIN_ID,
    dstChainTokenOut: USDC_E_POLYGON,
    dstChainTokenOutRecipient: polygonRecipient,
    srcChainOrderAuthorityAddress: solanaAddress,
    dstChainOrderAuthorityAddress: polygonRecipient,
    prependOperatingExpenses: 'true',
  });

  const quoteRes = await fetch(`${DEBRIDGE_API}/dln/order/create-tx?${params}`);
  if (!quoteRes.ok) throw new Error(`deBridge quote failed: ${await quoteRes.text()}`);
  const quote = await quoteRes.json() as any;

  // 2. Deserialize the unsigned Solana tx (deBridge returns hex, not base64)
  const txBytes = Buffer.from(quote.tx.data.replace(/^0x/, ''), 'hex');
  const unsignedTx = VersionedTransaction.deserialize(txBytes);

  // 3. Patch with a fresh blockhash (Privy signing round-trip can outlast deBridge's blockhash)
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  unsignedTx.message.recentBlockhash = blockhash;

  // 4. Sign with Privy's Solana wallet API
  const { signedTransaction: signedTx } = await (privy as any).walletApi.solana.signTransaction({
    walletId: solanaWalletId,
    transaction: unsignedTx,
  });

  // 5. Submit and confirm
  const sig = await connection.sendRawTransaction(signedTx.serialize(), {
    skipPreflight: true,
    maxRetries: 3,
  });
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');

  return sig;
}

/**
 * Bridge USDC.e from user's Polygon EOA → server's Solana infra wallet.
 * User's delegated walletClient signs the EVM approval + bridge tx.
 * Returns the Polygon tx hash.
 */
export async function bridgeOutToSolana({
  walletId,
  eoaAddress,
  amountWei, // USDC.e amount in wei (6 decimals)
}: {
  walletId: string;
  eoaAddress: string;
  amountWei: bigint;
}): Promise<string> {
  const solanaAddress = process.env.SOLANA_WALLET_ADDRESS!;
  const polygonRpc = process.env.POLYGON_RPC ?? 'https://polygon-rpc.com';

  const account = await createViemAccount({
    privy,
    walletId,
    address: eoaAddress as `0x${string}`,
  });
  const walletClient = createWalletClient({
    account,
    chain: polygon,
    transport: http(polygonRpc),
  });

  // 1. Approve deBridge gate to spend USDC.e
  await walletClient.writeContract({
    address: USDC_E_POLYGON as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'approve',
    args: [DEBRIDGE_GATE as `0x${string}`, amountWei],
  });

  // 2. Get bridge tx from deBridge
  const params = new URLSearchParams({
    srcChainId: POLYGON_CHAIN_ID,
    srcChainTokenIn: USDC_E_POLYGON,
    srcChainTokenInAmount: amountWei.toString(),
    dstChainId: SOLANA_CHAIN_ID,
    dstChainTokenOut: USDC_SOLANA,
    dstChainTokenOutRecipient: solanaAddress,
    srcChainOrderAuthorityAddress: eoaAddress,
    dstChainOrderAuthorityAddress: solanaAddress,
    prependOperatingExpenses: 'true',
  });

  const quoteRes = await fetch(`${DEBRIDGE_API}/dln/order/create-tx?${params}`);
  if (!quoteRes.ok) throw new Error(`deBridge quote failed: ${await quoteRes.text()}`);
  const quote = await quoteRes.json() as any;

  // 3. Submit EVM bridge tx using delegated wallet
  const hash = await walletClient.sendTransaction({
    to: quote.tx.to as `0x${string}`,
    data: quote.tx.data as `0x${string}`,
    value: BigInt(quote.tx.value ?? '0'),
  });

  return hash;
}
