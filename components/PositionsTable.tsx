'use client';

import { useEffect, useState } from 'react';

interface Position {
  market: string;
  outcome: string;
  size: number;
  avgPrice: number;
  currentValue: number;
  pnl: number;
}

interface Props {
  userDid: string;
}

export default function PositionsTable({ userDid }: Props) {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userDid) return;

    let cancelled = false;

    async function fetchPositions() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/positions?userDid=${encodeURIComponent(userDid)}`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? `Failed to fetch positions: ${res.status}`);
        }
        const data = await res.json();
        if (!cancelled) {
          setPositions(data.positions ?? data ?? []);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message ?? 'Unknown error fetching positions');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchPositions();
    return () => {
      cancelled = true;
    };
  }, [userDid]);

  if (loading) {
    return <p style={styles.muted}>Loading...</p>;
  }

  if (error) {
    return <p style={styles.error}>{error}</p>;
  }

  if (positions.length === 0) {
    return <p style={styles.muted}>No open positions</p>;
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Market</th>
            <th style={{ ...styles.th, ...styles.rightAlign }}>Outcome</th>
            <th style={{ ...styles.th, ...styles.rightAlign }}>Size</th>
            <th style={{ ...styles.th, ...styles.rightAlign }}>Avg Price</th>
            <th style={{ ...styles.th, ...styles.rightAlign }}>Current Value</th>
            <th style={{ ...styles.th, ...styles.rightAlign }}>P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {positions.map((pos, i) => {
            const pnlPositive = pos.pnl >= 0;
            return (
              <tr
                key={i}
                style={{
                  borderTop: '1px solid #1e293b',
                  background: i % 2 === 0 ? 'transparent' : '#172033',
                }}
              >
                <td style={styles.td}>{pos.market}</td>
                <td style={{ ...styles.td, ...styles.rightAlign }}>
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '1px 8px',
                      borderRadius: 9999,
                      background: pos.outcome.toLowerCase() === 'yes' ? '#14532d' : '#450a0a',
                      color: pos.outcome.toLowerCase() === 'yes' ? '#86efac' : '#fca5a5',
                    }}
                  >
                    {pos.outcome.toUpperCase()}
                  </span>
                </td>
                <td style={{ ...styles.td, ...styles.rightAlign }}>{pos.size.toFixed(2)}</td>
                <td style={{ ...styles.td, ...styles.rightAlign }}>${pos.avgPrice.toFixed(4)}</td>
                <td style={{ ...styles.td, ...styles.rightAlign }}>${pos.currentValue.toFixed(2)}</td>
                <td
                  style={{
                    ...styles.td,
                    ...styles.rightAlign,
                    color: pnlPositive ? '#86efac' : '#fca5a5',
                    fontWeight: 600,
                  }}
                >
                  {pnlPositive ? '+' : ''}
                  {pos.pnl.toFixed(2)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const styles = {
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: 13,
    color: '#e2e8f0',
  } as React.CSSProperties,
  th: {
    padding: '8px 12px',
    textAlign: 'left' as const,
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    color: '#64748b',
    borderBottom: '1px solid #334155',
    whiteSpace: 'nowrap' as const,
  } as React.CSSProperties,
  td: {
    padding: '10px 12px',
    color: '#cbd5e1',
    verticalAlign: 'middle' as const,
  } as React.CSSProperties,
  rightAlign: {
    textAlign: 'right' as const,
  } as React.CSSProperties,
  muted: {
    color: '#64748b',
    fontSize: 14,
    margin: 0,
  } as React.CSSProperties,
  error: {
    color: '#fca5a5',
    fontSize: 14,
    margin: 0,
  } as React.CSSProperties,
};
