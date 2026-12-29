import { useEffect, useState } from 'react';
import { useClinic } from '../clinic';

function waitText(min) {
  if (!min || min < 1) return 'no wait';
  if (min < 60) return `about ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `about ${h} hr${m ? ` ${m} min` : ''}`;
}

function Tile({ label, value, sub, highlight }) {
  return (
    <div style={{
      borderRadius: '16px', padding: '12px 8px', textAlign: 'center', minWidth: 0,
      background: highlight ? 'linear-gradient(135deg,#1e3a5f,#2d6a9f)' : '#f5f8fc',
      color: highlight ? 'white' : '#1e3a5f',
      boxShadow: highlight ? '0 8px 20px rgba(30,58,95,0.25)' : 'none',
    }}>
      <p style={{ margin: '0 0 4px', fontSize: '10.5px', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', opacity: highlight ? 0.8 : 0.55 }}>
        {label}
      </p>
      <p style={{ margin: 0, fontSize: '26px', fontWeight: 900, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{value}</p>
      <p style={{ margin: '4px 0 0', fontSize: '11.5px', fontWeight: 600, opacity: highlight ? 0.85 : 0.6 }}>{sub}</p>
    </div>
  );
}

// "Live queue" card for the register page: now serving, waiting, and the likely next token
export default function QueueSnapshot() {
  const { api, socket } = useClinic();
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch(`${api}/queue/summary`, { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then(data => { if (!cancelled && data) setSummary(data); })
        .catch(() => {});
    };

    load();
    const timer = setInterval(load, 60000);
    socket.on('full-queue-updated', load);
    socket.on('capacity-updated', load);
    socket.on('clinic-updated', load);

    return () => {
      cancelled = true;
      clearInterval(timer);
      socket.off('full-queue-updated', load);
      socket.off('capacity-updated', load);
      socket.off('clinic-updated', load);
    };
  }, [api, socket]);

  if (!summary || !summary.hasQueue) return null;

  const empty = summary.waitingTokens === 0 && !summary.nowServing;

  return (
    <div style={{
      background: 'white', borderRadius: '20px', padding: '16px', marginBottom: '16px',
      boxShadow: '0 4px 20px rgba(0,0,0,0.07)', boxSizing: 'border-box',
    }}>
      <p style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: '#1e3a5f' }}>
        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#00b894', boxShadow: '0 0 0 4px rgba(0,184,148,0.18)' }} />
        Live queue{summary.sessionName ? ` · ${summary.sessionName}` : ''}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
        <Tile
          label="Now serving"
          value={summary.nowServing ? `#${summary.nowServing}` : '—'}
          sub={summary.nowServing ? 'with the doctor' : 'not started'}
        />
        <Tile
          label="Waiting"
          value={summary.waitingTokens}
          sub={`${summary.waitingPeople} ${summary.waitingPeople === 1 ? 'person' : 'people'}`}
        />
        {summary.bookingOpen ? (
          <Tile label="Your token" value={`#${summary.nextToken}`} sub="approx." highlight />
        ) : (
          <Tile label="Your token" value="—" sub="booking closed" />
        )}
      </div>

      {summary.bookingOpen && (
        <p style={{ margin: '12px 0 0', fontSize: '12.5px', color: '#6b7684', textAlign: 'center', lineHeight: 1.45 }}>
          {empty ? "No one is waiting — you'd be first in line." : `Estimated wait ${waitText(summary.waitMin)}.`}
        </p>
      )}
    </div>
  );
}
