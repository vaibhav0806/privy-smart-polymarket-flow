'use client';

import { useEffect, useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useDelegatedActions } from '@privy-io/react-auth';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';
import { useRouter } from 'next/navigation';
import PositionsTable from '@/components/PositionsTable';
import WalletInfo from '@/components/WalletInfo';

export default function DashboardPage() {
  const { ready, authenticated, user, logout } = usePrivy();
  const { revokeWallets } = useDelegatedActions();
  const { client } = useSmartWallets();
  const router = useRouter();

  const [betForm, setBetForm] = useState({
    query: '',
    amount: '',
    price: '',
    outcome: 'yes' as 'yes' | 'no',
  });
  const [betStatus, setBetStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [bettingLoading, setBettingLoading] = useState(false);

  const [testTxStatus, setTestTxStatus] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [testTxLoading, setTestTxLoading] = useState(false);

  const [bridgeAmount, setBridgeAmount] = useState('');
  const [bridgeStatus, setBridgeStatus] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [bridgeLoading, setBridgeLoading] = useState(false);

  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const smartWallet = user?.linkedAccounts?.find(
    (a) => a.type === 'smart_wallet'
  ) as { type: 'smart_wallet'; address: string } | undefined;

  useEffect(() => {
    if (ready && !authenticated) {
      router.push('/');
    }
  }, [ready, authenticated, router]);

  async function handleTestTx() {
    if (!client || !smartWallet?.address) {
      setTestTxStatus({ type: 'error', message: 'Smart wallet client not ready' });
      return;
    }
    setTestTxLoading(true);
    setTestTxStatus({ type: 'info', message: 'Sending gas-sponsored test transaction...' });
    try {
      const hash = await client.sendTransaction({
        to: smartWallet.address as `0x${string}`,
        value: 0n,
      });
      setTestTxStatus({ type: 'success', message: `Transaction sent: ${hash}` });
    } catch (err: any) {
      setTestTxStatus({ type: 'error', message: err?.message ?? 'Transaction failed' });
    } finally {
      setTestTxLoading(false);
    }
  }

  async function handleBridgeIn() {
    if (!user?.id || !bridgeAmount) return;
    const amountUsdc = Math.floor(parseFloat(bridgeAmount) * 1e6).toString();
    setBridgeLoading(true);
    setBridgeStatus({ type: 'info', message: 'Initiating bridge from Solana...' });
    try {
      const res = await fetch('/api/bridge-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userDid: user.id, amountUsdc }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `Bridge failed: ${res.status}`);
      setBridgeStatus({ type: 'success', message: `Bridge initiated. Solana tx: ${body.txSignature}` });
      setBridgeAmount('');
    } catch (err: any) {
      setBridgeStatus({ type: 'error', message: err?.message ?? 'Bridge failed' });
    } finally {
      setBridgeLoading(false);
    }
  }

  async function handlePlaceBet(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.id) return;

    const amount = parseFloat(betForm.amount);
    const price = parseFloat(betForm.price);

    if (isNaN(amount) || amount < 2) {
      setBetStatus({ type: 'error', message: 'Amount must be at least 2 USDC shares' });
      return;
    }
    if (isNaN(price) || price < 0.01 || price > 0.99) {
      setBetStatus({ type: 'error', message: 'Price must be between 0.01 and 0.99' });
      return;
    }

    setBettingLoading(true);
    setBetStatus(null);
    try {
      const res = await fetch('/api/bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userDid: user.id,
          query: betForm.query,
          amount,
          price,
          outcome: betForm.outcome,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error ?? `Bet failed: ${res.status}`);
      }
      setBetStatus({ type: 'success', message: `Bet placed! Order ID: ${body.orderId ?? 'OK'}` });
      setBetForm({ query: '', amount: '', price: '', outcome: 'yes' });
    } catch (err: any) {
      setBetStatus({ type: 'error', message: err?.message ?? 'Unknown error' });
    } finally {
      setBettingLoading(false);
    }
  }

  async function handleRevoke() {
    setRevoking(true);
    setRevokeError(null);
    try {
      await revokeWallets();
      router.push('/');
    } catch (err: any) {
      setRevokeError(err?.message ?? 'Failed to revoke delegation');
    } finally {
      setRevoking(false);
    }
  }

  if (!ready || !authenticated) {
    return (
      <main style={styles.container}>
        <p style={styles.muted}>Loading...</p>
      </main>
    );
  }

  return (
    <main style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.heading}>Dashboard</h1>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            style={{ ...styles.secondaryButton, opacity: revoking ? 0.6 : 1 }}
            onClick={handleRevoke}
            disabled={revoking}
          >
            {revoking ? 'Revoking...' : 'Revoke Delegation'}
          </button>
          <button style={styles.secondaryButton} onClick={logout}>
            Logout
          </button>
        </div>
      </div>

      {revokeError && <p style={{ ...styles.errorText, marginBottom: 16 }}>{revokeError}</p>}

      <section style={styles.card}>
        <WalletInfo />
      </section>

      <section style={styles.card}>
        <h2 style={styles.sectionTitle}>Smart Wallet Test Transaction</h2>
        <p style={{ ...styles.muted, marginBottom: 14 }}>
          Send a 0-value self-transfer to prove gas sponsorship works.
        </p>
        <button
          style={{
            ...styles.primaryButton,
            opacity: testTxLoading || !client ? 0.6 : 1,
            cursor: testTxLoading || !client ? 'not-allowed' : 'pointer',
          }}
          onClick={handleTestTx}
          disabled={testTxLoading || !client}
        >
          {testTxLoading ? 'Sending...' : 'Send Test Transaction'}
        </button>
        {testTxStatus && (
          <p
            style={{
              marginTop: 12,
              fontSize: 13,
              fontFamily: testTxStatus.type === 'success' ? 'monospace' : undefined,
              color:
                testTxStatus.type === 'success'
                  ? '#86efac'
                  : testTxStatus.type === 'error'
                  ? '#fca5a5'
                  : '#94a3b8',
              wordBreak: 'break-all',
            }}
          >
            {testTxStatus.message}
          </p>
        )}
      </section>

      <section style={styles.card}>
        <h2 style={styles.sectionTitle}>Bridge In (Solana → Polygon)</h2>
        <p style={{ ...styles.muted, marginBottom: 14 }}>
          Bridges USDC from the server Solana wallet to your Polygon EOA as USDC.e. Takes ~2–5 min.
        </p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <div style={{ ...styles.fieldGroup, flex: 1 }}>
            <label style={styles.fieldLabel}>Amount (USDC)</label>
            <input
              style={styles.input}
              type="number"
              min="1"
              step="0.01"
              placeholder="e.g. 5.00"
              value={bridgeAmount}
              onChange={(e) => setBridgeAmount(e.target.value)}
            />
          </div>
          <button
            style={{
              ...styles.primaryButton,
              opacity: bridgeLoading || !bridgeAmount ? 0.6 : 1,
              cursor: bridgeLoading || !bridgeAmount ? 'not-allowed' : 'pointer',
            }}
            onClick={handleBridgeIn}
            disabled={bridgeLoading || !bridgeAmount}
          >
            {bridgeLoading ? 'Bridging...' : 'Bridge In'}
          </button>
        </div>
        {bridgeStatus && (
          <p style={{
            marginTop: 12,
            fontSize: 13,
            wordBreak: 'break-all',
            color: bridgeStatus.type === 'success' ? '#86efac' : bridgeStatus.type === 'error' ? '#fca5a5' : '#94a3b8',
          }}>
            {bridgeStatus.message}
          </p>
        )}
      </section>

      <section style={styles.card}>
        <h2 style={styles.sectionTitle}>Place a Bet</h2>
        <form onSubmit={handlePlaceBet} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={styles.fieldGroup}>
            <label style={styles.fieldLabel}>Market Query</label>
            <input
              style={styles.input}
              type="text"
              placeholder="e.g. Will Bitcoin exceed $100k in 2025?"
              value={betForm.query}
              onChange={(e) => setBetForm((f) => ({ ...f, query: e.target.value }))}
              required
            />
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ ...styles.fieldGroup, flex: 1 }}>
              <label style={styles.fieldLabel}>Amount (USDC shares, min 2)</label>
              <input
                style={styles.input}
                type="number"
                min="2"
                step="0.01"
                placeholder="e.g. 10"
                value={betForm.amount}
                onChange={(e) => setBetForm((f) => ({ ...f, amount: e.target.value }))}
                required
              />
            </div>
            <div style={{ ...styles.fieldGroup, flex: 1 }}>
              <label style={styles.fieldLabel}>Price (0.01 – 0.99)</label>
              <input
                style={styles.input}
                type="number"
                min="0.01"
                max="0.99"
                step="0.01"
                placeholder="e.g. 0.65"
                value={betForm.price}
                onChange={(e) => setBetForm((f) => ({ ...f, price: e.target.value }))}
                required
              />
            </div>
          </div>

          <div style={styles.fieldGroup}>
            <label style={styles.fieldLabel}>Outcome</label>
            <select
              style={styles.input}
              value={betForm.outcome}
              onChange={(e) => setBetForm((f) => ({ ...f, outcome: e.target.value as 'yes' | 'no' }))}
            >
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </div>

          <button
            type="submit"
            style={{
              ...styles.primaryButton,
              opacity: bettingLoading ? 0.6 : 1,
              cursor: bettingLoading ? 'not-allowed' : 'pointer',
            }}
            disabled={bettingLoading}
          >
            {bettingLoading ? 'Placing Bet...' : 'Place Bet'}
          </button>

          {betStatus && (
            <p
              style={{
                fontSize: 14,
                color: betStatus.type === 'success' ? '#86efac' : '#fca5a5',
              }}
            >
              {betStatus.message}
            </p>
          )}
        </form>
      </section>

      <section style={styles.card}>
        <h2 style={styles.sectionTitle}>Open Positions</h2>
        <PositionsTable userDid={user.id} />
      </section>
    </main>
  );
}

const styles = {
  container: {
    maxWidth: 760,
    margin: '0 auto',
    padding: '40px 24px',
    fontFamily: 'system-ui, sans-serif',
    color: '#e2e8f0',
    background: '#0f172a',
    minHeight: '100vh',
  } as React.CSSProperties,
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 28,
  } as React.CSSProperties,
  heading: {
    fontSize: 26,
    fontWeight: 700,
    color: '#f8fafc',
    margin: 0,
  } as React.CSSProperties,
  sectionTitle: {
    fontSize: 16,
    fontWeight: 600,
    marginBottom: 16,
    color: '#f1f5f9',
  } as React.CSSProperties,
  card: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: 10,
    padding: '20px 24px',
    marginBottom: 20,
  } as React.CSSProperties,
  primaryButton: {
    background: '#6366f1',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    padding: '10px 24px',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    alignSelf: 'flex-start',
  } as React.CSSProperties,
  secondaryButton: {
    background: 'transparent',
    color: '#94a3b8',
    border: '1px solid #475569',
    borderRadius: 8,
    padding: '8px 16px',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
  } as React.CSSProperties,
  muted: {
    color: '#94a3b8',
    fontSize: 14,
    margin: 0,
  } as React.CSSProperties,
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 6,
  } as React.CSSProperties,
  fieldLabel: {
    fontSize: 12,
    fontWeight: 600,
    color: '#94a3b8',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
  } as React.CSSProperties,
  input: {
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: 6,
    padding: '8px 12px',
    color: '#e2e8f0',
    fontSize: 14,
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box' as const,
  } as React.CSSProperties,
  errorText: {
    color: '#fca5a5',
    fontSize: 14,
  } as React.CSSProperties,
};
