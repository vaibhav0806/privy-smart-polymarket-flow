# Plan: Privy Smart Wallets × Polymarket — Delegated Access

## Context

**v1** ([`privy-polymarket-flow`](https://github.com/vaibhav0806/privy-polymarket-flow)) proved the full Polymarket betting pipeline using **developer-owned server wallets**:
- Privy server wallet (EOA) → CLOB orders in signature_type=0 mode
- USDC bridged Solana → Polygon (USDC.e) via deBridge
- CTF redemption + bridge back

**What Irfan asked:** Test Privy's smart wallets and delegated access — i.e. user-owned wallets where the server is granted permission to act on the user's behalf.

**This project:** A Next.js app that validates both features and wires them up to Polymarket.

---

## What We're Actually Testing

### Feature 1 — Privy Smart Wallets (ERC-4337)
When a user logs in, Privy auto-creates:
- An **embedded EOA** (the signer, secures the smart wallet)
- A **smart wallet** (ERC-4337 smart contract, separate address, holds assets)

The smart wallet enables gas sponsorship — users never need native tokens for gas. Configured via Privy Dashboard (bundler URL + paymaster URL per chain), not in code.

### Feature 2 — Delegated Access
User explicitly grants the server permission to sign transactions using their embedded EOA. After delegation:
- Server calls `createViemAccount` with the delegated wallet ID
- Returns a viem `Account` that signs exactly like the user would
- No private key ever touches the server — signing happens in Privy's TEE

---

## Architecture

```
┌─────────────────────────────────────┐
│           Frontend (Next.js)         │
│                                      │
│  1. User logs in (email/social)      │
│  2. Privy auto-creates embedded EOA  │
│  3. Smart wallet deployed on Polygon │
│  4. User delegates EOA to server     │
│  5. Dashboard: positions, revoke     │
└───────────────┬──────────────────────┘
                │ delegateWallet()
                ▼
┌─────────────────────────────────────┐
│       Privy TEE (Secure Enclave)    │
│  - Holds user's key share           │
│  - Signs only when server presents  │
│    valid authorization keypair      │
└───────────────┬──────────────────────┘
                │ createViemAccount()
                ▼
┌─────────────────────────────────────┐
│         Backend (Next.js API)       │
│                                     │
│  - @privy-io/server-auth            │
│  - Gets delegated EOA → viem acct   │
│  - Derives CLOB credentials per user│
│  - Places Polymarket orders         │
│  - Redeems CTF positions            │
└───────────────┬──────────────────────┘
                │ signed txs
                ▼
┌─────────────────────────────────────┐
│            Polygon Mainnet          │
│                                     │
│  EOA: holds USDC.e + POL for gas   │
│  Smart Wallet: gas-sponsored txs   │
│  Polymarket CLOB: EOA mode (type=0)│
└─────────────────────────────────────┘
```

### Smart Wallet vs Polymarket — The Honest Picture

Polymarket's CLOB only recognizes three funder types:
- `signature_type=0` — EOA (what v1 used)
- `signature_type=1` — Magic email wallet
- `signature_type=2` — Gnosis Safe (via `@polymarket/builder-relayer-client`)

Privy's ERC-4337 smart wallet (Kernel, LightAccount, etc.) is **not** a recognized Polymarket funder type. So for this project:

- **Polymarket bets** → delegated EOA (signature_type=0), USDC.e in EOA — same as v1
- **Smart wallet** → demonstrated separately: gas-sponsored transactions on Polygon (e.g. a test contract call or approval), proving the feature works

This honestly validates both features Irfan asked about.

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | Next.js (App Router) | API routes + UI in one repo |
| Privy client | `@privy-io/react-auth` + `SmartWalletsProvider` | Embedded wallets + smart wallets |
| Privy server | `@privy-io/server-auth` | `createViemAccount` for delegated signing |
| Smart wallet | Configured via Privy Dashboard | Bundler + paymaster URLs set there |
| EVM client | viem v2 | Same as v1 |
| Polymarket | `@polymarket/clob-client` | Same as v1 |
| ethers bridge | `ethers` v5 + `ViemEthersSigner` | Reused from v1 unchanged |
| Chain | Polygon | Polymarket's chain |

Note: `@privy-io/node` is the new replacement for `@privy-io/server-auth` but has breaking API changes. Starting with `@privy-io/server-auth` (still works) and migrating later is fine.

---

## What's Reused From v1

- `lib/adapter.ts` — `ViemEthersSigner` (viem → ethers v5), copy verbatim
- CLOB order placement logic from `scripts/3-bet.ts`
- CTF redemption logic from `scripts/4-redeem.ts`
- deBridge bridging logic from `scripts/2-bridge-in.ts`
- All contract addresses, USDC.e gotchas, min order size logic

---

## Core Flow

```
Server Solana wallet (infra)
        │
        │  deBridge DLN (Solana → Polygon)
        ▼
User's Polygon EOA (delegated, holds USDC.e)
        │
        │  Polymarket CLOB (EOA mode, signature_type=0)
        ▼
CTF position tokens
        │
        │  ConditionalTokens.redeemPositions
        ▼
User's Polygon EOA (USDC.e winnings)
        │
        │  deBridge DLN (Polygon → Solana)
        ▼
Server Solana wallet (infra)
```

**Solana wallet**: Server-owned Privy wallet — same as v1, infra/float wallet.
**Polygon EOA**: User-owned, delegated to server. Server signs all Polygon txs on their behalf.
**Smart wallet**: Proven as a feature (gas-sponsored test tx), but Polymarket bets go through EOA.

---

## Full Flow

### Phase 0 — One-time Dashboard Setup

1. Enable **Embedded Wallets** in Privy Dashboard → set `createOnLogin: users-without-wallets`
2. Enable **Smart Wallets** → choose wallet type (Kernel recommended) → configure Polygon:
   - Bundler URL: Pimlico or ZeroDev Polygon endpoint
   - Paymaster URL: Pimlico/ZeroDev paymaster (for gas sponsorship)
3. Enable **Delegated Actions** → Advanced → generate P-256 keypair:
   ```bash
   openssl ecparam -name prime256v1 -genkey -noout -out private.pem
   openssl ec -in private.pem -pubout -out public.pem
   ```
4. Register public key in Dashboard → store private key as `PRIVY_AUTHORIZATION_PRIVATE_KEY`

### Phase 1 — User Onboarding (Frontend)

**Step 1: Login + wallet creation**
```tsx
// app/layout.tsx
import { PrivyProvider } from '@privy-io/react-auth';
import { SmartWalletsProvider } from '@privy-io/react-auth/smart-wallets';

<PrivyProvider appId={...} config={{
  embeddedWallets: { createOnLogin: 'users-without-wallets' }
}}>
  <SmartWalletsProvider>
    {children}
  </SmartWalletsProvider>
</PrivyProvider>
```

User logs in → Privy auto-creates embedded EOA → smart wallet deployed on Polygon (gas sponsored by paymaster).

**Step 2: Show both addresses**
```tsx
import { usePrivy } from '@privy-io/react-auth';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';

const { user } = usePrivy();
const { client } = useSmartWallets();

// EOA address (for Polymarket bets)
const eoa = user?.linked_accounts.find(
  a => a.type === 'wallet' && a.walletClientType === 'privy'
);

// Smart wallet address (from linked_accounts)
const smartWallet = user?.linked_accounts.find(
  a => a.type === 'smart_wallet'
);
```

**Step 3: Delegate EOA to server**
```tsx
import { useDelegatedActions } from '@privy-io/react-auth';
// or useHeadlessDelegatedActions for custom UI

const { delegateWallet } = useDelegatedActions();

await delegateWallet({
  address: eoa.address,
  chainType: 'ethereum',
});
```

Privy shows consent modal → user approves → EOA is provisioned to TEE. Valid ~30 days.

**Step 4: Fund EOA with USDC.e**
- UI shows EOA address + funding instructions
- User sends USDC.e directly, or triggers Solana bridge (same deBridge flow)
- Also needs small POL for gas (approvals + redemptions)

### Phase 2 — Server Actions (Autonomous)

**API route: POST /api/setup-user**

First time a user bets — derive their CLOB credentials and store them.

```ts
import { PrivyClient } from '@privy-io/server-auth';
import { createViemAccount } from '@privy-io/server-auth/viem';

const privy = new PrivyClient(APP_ID, APP_SECRET, {
  walletApi: { authorizationPrivateKey: process.env.PRIVY_AUTHORIZATION_PRIVATE_KEY }
});

// Get user's delegated EOA
const user = await privy.getUser(userDid);
const delegated = user.linked_accounts.find(
  acc => acc.type === 'wallet' && acc.delegated === true
);

// Build viem account from delegated wallet
const account = await createViemAccount({
  privy,
  walletId: delegated.id,
  address: delegated.address as `0x${string}`,
});

const walletClient = createWalletClient({ account, chain: polygon, transport: http() });
const provider = new ethers.providers.JsonRpcProvider(POLYGON_RPC, 137);
const signer = new ViemEthersSigner(walletClient, provider);

// Derive CLOB credentials (deterministic from EOA signature)
const tempClient = new ClobClient(CLOB_HOST, 137, signer);
const creds = await tempClient.createOrDeriveApiKey();
// Store creds per user in DB/KV
```

**API route: POST /api/bet**
```ts
// Identical to v1 scripts/3-bet.ts but:
// - walletId + address come from the user's delegated EOA (not a dev-owned wallet)
// - creds come from per-user DB/KV store
// - Everything else is copy-paste from v1
```

**API route: POST /api/redeem**
- Identical to v1 `scripts/4-redeem.ts`
- Always uses USDC.e as collateral

**API route: GET /api/positions**
```ts
// Proxy to Polymarket data API
fetch(`https://data-api.polymarket.com/positions?user=${eoaAddress}`)
```

### Phase 3 — Smart Wallet Demo (Bonus)

To explicitly demonstrate the smart wallet works:

```tsx
// Frontend: send a gas-sponsored transaction via smart wallet
const { client } = useSmartWallets();

// Batch approval txs (smart wallet, gas sponsored via paymaster)
await client.sendTransaction({
  calls: [
    { to: USDC_E_ADDRESS, data: approveCalldata(CTF_EXCHANGE) },
    { to: USDC_E_ADDRESS, data: approveCalldata(NEG_RISK_CTF_EXCHANGE) },
    { to: USDC_E_ADDRESS, data: approveCalldata(NEG_RISK_ADAPTER) },
  ]
});
```

This proves gas sponsorship works. Note: these approvals are on the smart wallet address. For Polymarket bets we use the EOA — so these don't block betting, they're just a feature demonstration.

### Phase 4 — Dashboard

- Show EOA address + smart wallet address side by side
- Fetch positions from Polymarket data API
- Revoke delegation: `useDelegatedActions().revokeWallets()`
- Delegation expiry indicator (30-day countdown)

---

## Project Structure

```
privy-smart-wallet-pm-flow/
├── app/
│   ├── layout.tsx              # PrivyProvider + SmartWalletsProvider
│   ├── page.tsx                # Login / onboarding
│   ├── dashboard/page.tsx      # Positions, wallet info, revoke
│   └── api/
│       ├── setup-user/route.ts # POST: derive + store CLOB creds for user
│       ├── bet/route.ts        # POST: place a bet via delegated EOA
│       ├── redeem/route.ts     # POST: redeem resolved positions
│       └── positions/route.ts  # GET: fetch user positions from Polymarket
├── lib/
│   ├── adapter.ts              # Reused verbatim from v1: ViemEthersSigner
│   ├── privy.ts                # @privy-io/server-auth client singleton
│   └── polymarket.ts           # CLOB client factory, market search helpers
├── components/
│   ├── DelegateButton.tsx      # useDelegatedActions → delegateWallet()
│   ├── WalletInfo.tsx          # Shows EOA + smart wallet addresses
│   └── PositionsTable.tsx      # Open bets dashboard
├── .env.example
└── package.json
```

---

## Key Differences vs v1

| | v1 (server wallets) | This project |
|---|---|---|
| Wallet owner | Developer | User |
| Frontend | No | Yes (Next.js) |
| SDK usage | `@privy-io/server-auth` (server only) | + `@privy-io/react-auth` (client) |
| Signing | Developer's server wallet | User's delegated EOA via TEE |
| Smart wallet | No | Yes (Privy built-in, gas sponsored) |
| Polymarket mode | EOA (signature_type=0) | EOA (signature_type=0) — same |
| USDC.e location | Developer's EOA | User's EOA |
| CLOB creds | One set (dev wallet) | Per-user (derived from their EOA) |
| State storage | `state.json` | Per-user DB/KV (Upstash Redis or Vercel KV) |

---

## Gotchas (Carried Over + New)

1. **USDC.e still required** — same as v1. Use `0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174`.
2. **Delegation expires ~30 days** — need re-delegation UI, show expiry to user.
3. **Per-user CLOB credentials** — each user's EOA has its own API key; derive + store on first bet.
4. **EOA address for Polymarket, not smart wallet address** — USDC.e and CLOB funder = EOA.
5. **`createViemAccount` is a standalone import** — NOT `privy.walletApi.ethereum.createViemAccount()`:
   ```ts
   import { createViemAccount } from '@privy-io/server-auth/viem';
   const account = await createViemAccount({ privy, walletId, address });
   ```
6. **SmartWalletsProvider is a separate import** from `@privy-io/react-auth/smart-wallets` — not a config option on PrivyProvider.
7. **Smart wallet bundler/paymaster configured in Privy Dashboard** — not in code. Dashboard is source of truth for Polygon bundler + paymaster URLs.
8. **ethers v5 peer conflict** — same as v1. `legacy-peer-deps=true` in `.npmrc`.
9. **Min order size** — `size × price ≥ 1 USDC`. Same constraint.
10. **deBridge Solana fees** — ~0.65–0.70 USDC operating expenses prepended on top of bridge amount. Only viable for $20+ bets.

---

## Verification Checklist

1. User logs in → embedded EOA created in Privy Dashboard ✓
2. Smart wallet deployed → different address visible in `linked_accounts` ✓
3. Gas-sponsored tx sent via `useSmartWallets().client` → no POL deducted from user ✓
4. Delegation granted → server `getUser()` returns `delegated: true` on EOA ✓
5. Fund EOA with USDC.e → balance visible on Polygonscan ✓
6. POST `/api/bet` → order appears in Polymarket UI + `data-api.polymarket.com/positions` ✓
7. POST `/api/redeem` → USDC.e returns to EOA after resolution ✓
