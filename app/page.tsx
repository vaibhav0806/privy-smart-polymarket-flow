'use client';

import { useEffect, useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useDelegatedActions } from '@privy-io/react-auth';
import { useRouter } from 'next/navigation';

export default function HomePage() {
  const { ready, authenticated, user, login } = usePrivy();
  const { delegateWallet } = useDelegatedActions();
  const router = useRouter();

  const [delegating, setDelegating] = useState(false);
  const [delegateError, setDelegateError] = useState<string | null>(null);
  const [setupStatus, setSetupStatus] = useState<string | null>(null);

  const embeddedEOA = user?.linkedAccounts?.find(
    (a) => a.type === 'wallet' && (a as any).walletClientType === 'privy'
  ) as { type: 'wallet'; address: string; delegated?: boolean } | undefined;

  const smartWallet = user?.linkedAccounts?.find(
    (a) => a.type === 'smart_wallet'
  ) as { type: 'smart_wallet'; address: string } | undefined;

  const isDelegated = embeddedEOA?.delegated === true;

  useEffect(() => {
    if (ready && authenticated && isDelegated) {
      router.push('/dashboard');
    }
  }, [ready, authenticated, isDelegated, router]);

  async function handleDelegate() {
    if (!embeddedEOA?.address || !user?.id) return;
    setDelegating(true);
    setDelegateError(null);
    setSetupStatus(null);

    try {
      await delegateWallet({ address: embeddedEOA.address, chainType: 'ethereum' });
      setSetupStatus('Delegation successful. Setting up CLOB credentials...');

      const res = await fetch('/api/setup-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userDid: user.id }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `setup-user failed: ${res.status}`);
      }

      setSetupStatus('Setup complete. Redirecting...');
      router.push('/dashboard');
    } catch (err: any) {
      setDelegateError(err?.message ?? 'Unknown error during delegation');
    } finally {
      setDelegating(false);
    }
  }

  if (!ready) {
    return (
      <main style={styles.container}>
        <p style={styles.muted}>Loading...</p>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main style={styles.container}>
        <h1 style={styles.heading}>Privy Smart Wallet × Polymarket</h1>
        <p style={styles.subheading}>
          Demo: delegated smart wallet access to Polymarket prediction markets
        </p>
        <button style={styles.primaryButton} onClick={login}>
          Connect Wallet
        </button>
      </main>
    );
  }

  return (
    <main style={styles.container}>
      <h1 style={styles.heading}>Privy Smart Wallet × Polymarket</h1>

      <section style={styles.card}>
        <h2 style={styles.sectionTitle}>Your Wallets</h2>

        <div style={styles.walletRow}>
          <span style={styles.label}>Embedded EOA</span>
          <span style={styles.addressText}>
            {embeddedEOA?.address ?? 'Not found'}
          </span>
          <span style={styles.sublabel}>(Polymarket bets — needs USDC.e + small POL)</span>
        </div>

        <div style={styles.walletRow}>
          <span style={styles.label}>Smart Wallet</span>
          <span style={styles.addressText}>
            {smartWallet?.address ?? 'Not provisioned yet'}
          </span>
          <span style={styles.sublabel}>(Gas sponsored)</span>
        </div>

        <div style={{ marginTop: 12 }}>
          <span
            style={{
              ...styles.badge,
              background: isDelegated ? '#166534' : '#854d0e',
              color: isDelegated ? '#bbf7d0' : '#fef08a',
            }}
          >
            {isDelegated ? 'Delegated' : 'Not delegated'}
          </span>
        </div>
      </section>

      {!isDelegated && (
        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>Fund Your EOA</h2>
          <p style={{ ...styles.muted, marginBottom: 8 }}>
            Before delegating, send the following to your EOA address above:
          </p>
          <ul style={styles.list}>
            <li>USDC.e (Polygon) — for placing Polymarket bets</li>
            <li>A small amount of POL — for gas on any non-sponsored txs</li>
          </ul>
        </section>
      )}

      {!isDelegated && (
        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>Delegate Access</h2>
          <p style={{ ...styles.muted, marginBottom: 16 }}>
            Delegation lets this app place bets on your behalf via your embedded
            EOA, without requiring you to sign each transaction.
          </p>

          <button
            style={{
              ...styles.primaryButton,
              opacity: delegating || !embeddedEOA ? 0.6 : 1,
              cursor: delegating || !embeddedEOA ? 'not-allowed' : 'pointer',
            }}
            onClick={handleDelegate}
            disabled={delegating || !embeddedEOA}
          >
            {delegating ? 'Delegating...' : 'Delegate Wallet'}
          </button>

          {setupStatus && (
            <p style={{ ...styles.successText, marginTop: 12 }}>{setupStatus}</p>
          )}
          {delegateError && (
            <p style={{ ...styles.errorText, marginTop: 12 }}>{delegateError}</p>
          )}
        </section>
      )}
    </main>
  );
}

const styles = {
  container: {
    maxWidth: 640,
    margin: '0 auto',
    padding: '48px 24px',
    fontFamily: 'system-ui, sans-serif',
    color: '#e2e8f0',
    background: '#0f172a',
    minHeight: '100vh',
  } as React.CSSProperties,
  heading: {
    fontSize: 28,
    fontWeight: 700,
    marginBottom: 8,
    color: '#f8fafc',
  } as React.CSSProperties,
  subheading: {
    fontSize: 15,
    color: '#94a3b8',
    marginBottom: 32,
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
  walletRow: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 2,
    marginBottom: 14,
  } as React.CSSProperties,
  label: {
    fontSize: 12,
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    color: '#94a3b8',
  } as React.CSSProperties,
  sublabel: {
    fontSize: 12,
    color: '#64748b',
  } as React.CSSProperties,
  addressText: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: '#e2e8f0',
    wordBreak: 'break-all' as const,
  } as React.CSSProperties,
  badge: {
    display: 'inline-block',
    fontSize: 12,
    fontWeight: 600,
    padding: '2px 10px',
    borderRadius: 9999,
  } as React.CSSProperties,
  primaryButton: {
    background: '#6366f1',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    padding: '10px 24px',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
  } as React.CSSProperties,
  muted: {
    color: '#94a3b8',
    fontSize: 14,
  } as React.CSSProperties,
  list: {
    color: '#94a3b8',
    fontSize: 14,
    paddingLeft: 20,
    lineHeight: 1.8,
  } as React.CSSProperties,
  successText: {
    color: '#86efac',
    fontSize: 14,
  } as React.CSSProperties,
  errorText: {
    color: '#fca5a5',
    fontSize: 14,
  } as React.CSSProperties,
};
