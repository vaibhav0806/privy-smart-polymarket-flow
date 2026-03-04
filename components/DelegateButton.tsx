'use client';

import { useState } from 'react';
import { useDelegatedActions, usePrivy } from '@privy-io/react-auth';

interface Props {
  onSuccess?: () => void;
}

export default function DelegateButton({ onSuccess }: Props) {
  const { user } = usePrivy();
  const { delegateWallet } = useDelegatedActions();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const embeddedEOA = user?.linkedAccounts?.find(
    (a) => a.type === 'wallet' && (a as any).walletClientType === 'privy'
  ) as { type: 'wallet'; address: string } | undefined;

  async function handleDelegate() {
    if (!embeddedEOA?.address) {
      setError('No embedded EOA found');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await delegateWallet({ address: embeddedEOA.address, chainType: 'ethereum' });
      onSuccess?.();
    } catch (err: any) {
      setError(err?.message ?? 'Delegation failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        onClick={handleDelegate}
        disabled={loading || !embeddedEOA}
        style={{
          background: '#6366f1',
          color: '#fff',
          border: 'none',
          borderRadius: 8,
          padding: '10px 24px',
          fontSize: 15,
          fontWeight: 600,
          cursor: loading || !embeddedEOA ? 'not-allowed' : 'pointer',
          opacity: loading || !embeddedEOA ? 0.6 : 1,
        }}
      >
        {loading ? 'Delegating...' : 'Delegate Wallet'}
      </button>
      {error && (
        <p style={{ marginTop: 10, color: '#fca5a5', fontSize: 14 }}>{error}</p>
      )}
    </div>
  );
}
