import { ClobClient, Side, OrderType } from '@polymarket/clob-client';
import type { ViemEthersSigner } from './adapter';

export const CLOB_HOST = 'https://clob.polymarket.com';
export const GAMMA_API = 'https://gamma-api.polymarket.com';
export const DATA_API = 'https://data-api.polymarket.com';
export const CHAIN_ID = 137;

export const USDC_E = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';
export const CTF_EXCHANGE = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';
export const NEG_RISK_CTF_EXCHANGE = '0xC5d563A36AE78145C45a50134d48A1215220f80a';
export const NEG_RISK_ADAPTER = '0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296';
export const CTF_ADDRESS = '0x4D97DCd97eC945f40cF65F87097ACe5EA0476045';

export interface ClobCreds {
  key: string;
  secret: string;
  passphrase: string;
}

export function buildClobClient(signer: ViemEthersSigner, creds: ClobCreds, address: string) {
  return new ClobClient(CLOB_HOST, CHAIN_ID, signer, creds, 0, address);
}

/**
 * Derives (or creates) Polymarket API credentials for a given signer.
 * Deterministic: same EOA always returns the same credentials.
 */
export async function deriveUserCreds(signer: ViemEthersSigner): Promise<ClobCreds> {
  const tempClient = new ClobClient(CLOB_HOST, CHAIN_ID, signer);
  const raw = await tempClient.createOrDeriveApiKey();
  return { key: raw.key, secret: raw.secret, passphrase: raw.passphrase };
}

export interface MarketInfo {
  conditionId: string;
  question: string;
  tokenIds: [string, string]; // [yes, no]
  tickSize: string;
  negRisk: boolean;
}

/**
 * Searches Gamma API for an active market matching the query.
 * Returns the first result.
 */
export async function findMarket(query: string): Promise<MarketInfo> {
  const r = await fetch(
    `${GAMMA_API}/markets?active=true&closed=false&limit=5&_q=${encodeURIComponent(query)}`,
  );
  const markets = (await r.json()) as any[];
  if (!markets?.length) throw new Error(`No active markets for "${query}"`);

  const m = markets[0];
  const raw = m.clobTokenIds ?? '[]';
  const tokenIds: string[] = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (tokenIds.length < 2) throw new Error('Market missing token IDs');

  return {
    conditionId: m.conditionId,
    question: m.question,
    tokenIds: [tokenIds[0], tokenIds[1]],
    tickSize: m.minimumTickSize ?? '0.01',
    negRisk: m.negRisk ?? false,
  };
}

export { Side, OrderType };
