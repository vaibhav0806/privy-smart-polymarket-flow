'use client';

import { useState } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { useSmartWallets } from '@privy-io/react-auth/smart-wallets';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard write failed silently
    }
  }

  return (
    <button
      onClick={handleCopy}
      style={{
        background: 'transparent',
        border: '1px solid #475569',
        borderRadius: 4,
        color: copied ? '#86efac' : '#94a3b8',
        cursor: 'pointer',
        fontSize: 11,
        padding: '2px 8px',
        marginLeft: 8,
        flexShrink: 0,
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export default function WalletInfo() {
  const { user } = usePrivy();
  const { client } = useSmartWallets();

  const embeddedEOA = user?.linkedAccounts?.find(
    (a) => a.type === 'wallet' && (a as any).walletClientType === 'privy'
  ) as { type: 'wallet'; address: string; delegated?: boolean } | undefined;

  const smartWallet = user?.linkedAccounts?.find(
    (a) => a.type === 'smart_wallet'
  ) as { type: 'smart_wallet'; address: string } | undefined;

  // Prefer address from smart wallet client if available
  const smartWalletAddress = (client?.account?.address as string | undefined) ?? smartWallet?.address;

  const isDelegated = embeddedEOA?.delegated === true;

  return (
    <div>
      <div style={styles.walletBlock}>
        <div style={styles.labelRow}>
          <span style={styles.label}>Embedded EOA</span>
          <span style={styles.sublabel}>Polymarket funder</span>
        </div>
        <div style={styles.addressRow}>
          <span style={styles.address}>{embeddedEOA?.address ?? 'Not found'}</span>
          {embeddedEOA?.address && <CopyButton text={embeddedEOA.address} />}
        </div>
      </div>

      <div style={styles.walletBlock}>
        <div style={styles.labelRow}>
          <span style={styles.label}>Smart Wallet</span>
          <span style={styles.sublabel}>Gas sponsored</span>
        </div>
        <div style={styles.addressRow}>
          <span style={styles.address}>{smartWalletAddress ?? 'Not provisioned'}</span>
          {smartWalletAddress && <CopyButton text={smartWalletAddress} />}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
        <span
          style={{
            display: 'inline-block',
            fontSize: 12,
            fontWeight: 600,
            padding: '2px 10px',
            borderRadius: 9999,
            background: isDelegated ? '#166534' : '#854d0e',
            color: isDelegated ? '#bbf7d0' : '#fef08a',
          }}
        >
          {isDelegated ? 'Delegated' : 'Not delegated'}
        </span>
        {!isDelegated && (
          <span style={{ fontSize: 12, color: '#64748b' }}>
            Delegation required to place bets
          </span>
        )}
      </div>

      <p style={styles.fundingNote}>
        Send USDC.e + small POL to your EOA for Polymarket bets.
      </p>
    </div>
  );
}

const styles = {
  walletBlock: {
    marginBottom: 14,
  } as React.CSSProperties,
  labelRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 4,
  } as React.CSSProperties,
  label: {
    fontSize: 12,
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    color: '#94a3b8',
  } as React.CSSProperties,
  sublabel: {
    fontSize: 11,
    color: '#64748b',
  } as React.CSSProperties,
  addressRow: {
    display: 'flex',
    alignItems: 'center',
  } as React.CSSProperties,
  address: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: '#e2e8f0',
    wordBreak: 'break-all' as const,
  } as React.CSSProperties,
  fundingNote: {
    marginTop: 14,
    fontSize: 12,
    color: '#64748b',
    borderTop: '1px solid #1e3a5f',
    paddingTop: 10,
  } as React.CSSProperties,
};
