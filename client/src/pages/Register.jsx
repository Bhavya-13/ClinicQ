import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useClinic } from '../clinic';
import QueueSnapshot from '../components/QueueSnapshot';

// Why booking is closed → icon and heading (the sentence itself comes from the server)
const CLOSED_COPY = {
  closed_day: { icon: '📅', title: 'Clinic closed today' },
  booking_closed: { icon: '⏹️', title: 'Booking has closed' },
  not_open_yet: { icon: '⏳', title: 'Booking not open yet' },
  unavailable: { icon: 'ℹ️', title: 'Booking unavailable' },
};

// "When do you want to come?" — today's live queue, or a session that can be booked ahead
function DayPicker({ choice, onChoose, todayAvailable, todayLabel, items, itemKey }) {
  const option = (key, selected, disabled, children) => (
    <button
      key={key}
      type="button"
      onClick={() => !disabled && onChoose(key)}
      disabled={disabled}
      aria-pressed={selected}
      style={{
        textAlign: 'left', width: '100%', borderRadius: '16px', padding: '14px 16px', fontFamily: 'inherit',
        border: `2px solid ${selected ? '#2d6a9f' : '#e3e9f1'}`,
        background: selected ? 'linear-gradient(135deg,#f0f7ff,#e8f2ff)' : disabled ? '#f7f8fa' : 'white',
        boxShadow: selected ? '0 8px 20px rgba(45,106,159,0.16)' : 'none',
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
        transition: 'all 0.15s',
      }}
    >
      {children}
    </button>
  );

  const stat = (text, tone = '#5a6472', bg = '#f1f4f8') => (
    <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: '999px', background: bg, color: tone, fontSize: '12px', fontWeight: 700, marginRight: '6px', marginTop: '6px' }}>
      {text}
    </span>
  );

  return (
    <div style={{ marginBottom: '18px' }}>
      <p style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: '#5a6472', margin: '0 0 10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
        When do you want to come?
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {todayAvailable && option('today', choice === 'today', false, (
          <>
            <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '15px', fontWeight: 800, color: '#1e3a5f' }}>{todayLabel}</span>
              <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#00875f', background: '#e8f8f5', padding: '3px 9px', borderRadius: '999px' }}>● Live now</span>
            </span>
            <span style={{ display: 'block', fontSize: '12.5px', color: '#6b7684', marginTop: '4px' }}>Join the queue that's running right now</span>
          </>
        ))}

        {items.map(item => {
          const key = itemKey(item);
          return option(key, choice === key, item.full, (
            <>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '15px', fontWeight: 800, color: '#1e3a5f' }}>{item.label}</span>
                {item.full
                  ? <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#c0392b', background: '#ffe9e9', padding: '3px 9px', borderRadius: '999px' }}>Full</span>
                  : <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#2d6a9f', background: '#e8f2ff', padding: '3px 9px', borderRadius: '999px' }}>Book ahead</span>}
              </span>
              <span style={{ display: 'block', fontSize: '12.5px', color: '#6b7684', marginTop: '4px' }}>{item.startText}</span>
              <span style={{ display: 'block' }}>
                {stat(`${item.bookedTokens} booked`)}
                {!item.full && stat(`Your token ≈ #${item.nextToken}`, '#1e3a5f', '#dbeafe')}
                {item.spotsLeft !== null && !item.full && stat(`${item.spotsLeft} spot${item.spotsLeft === 1 ? '' : 's'} left`, '#c47f0a', '#fff3e0')}
              </span>
            </>
          ));
        })}
      </div>
    </div>
  );
}

// True only for https Google Maps links (same check as the server)
function isGoogleMapsLink(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  let u;
  try {
    u = new URL(url.trim());
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  if (host === 'maps.app.goo.gl') return path.length > 1;
  if (host === 'goo.gl') return /^\/maps(\/|$)/.test(path);
  if (/^maps\.google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)) return true;
  if (/^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)) return /^\/maps(\/|@|$)/.test(path);
  return false;
}

export default function Register() {
  const { slug, clinic, api, socket } = useClinic();
  const [numPatients, setNumPatients] = useState(1);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isPaused, setIsPaused] = useState(clinic.isPaused);
  const [capacity, setCapacity] = useState(null);   // online token limit info
  const [lateWarning, setLateWarning] = useState(''); // "you may not be seen before closing"
  const [upcoming, setUpcoming] = useState(null);    // next-day booking options
  const [choice, setChoice] = useState('today');     // 'today' or 'sessionId|date'
  const navigate = useNavigate();

  // Is online booking open right now? (the page updates by itself when this changes)
  const schedule = clinic.schedule;
  const bookingClosed = !!schedule && schedule.bookingOpen === false;
  const closedCopy = CLOSED_COPY[schedule?.reason] || CLOSED_COPY.unavailable;

  // Online token limit (null = this clinic has none)
  const limitReached = !!capacity && capacity.limitReached;
  const todaySpotsLeft = capacity && capacity.limit !== null ? capacity.spotsLeft : null;

  // Next-day booking: sessions that can be booked ahead right now
  const upcomingItems = upcoming?.items || [];
  const hasUpcoming = upcomingItems.length > 0;
  const todayAvailable = !bookingClosed && !limitReached;
  const itemKey = (item) => `${item.sessionId}|${item.date}`;
  const selectedItem = choice === 'today' ? null : upcomingItems.find(i => itemKey(i) === choice) || null;
  const bookingAhead = !!selectedItem;

  // Keep the choice valid when options change
  useEffect(() => {
    if (choice === 'today' && (todayAvailable || !hasUpcoming)) return;
    if (choice !== 'today' && upcomingItems.some(i => itemKey(i) === choice && !i.full)) return;
    if (todayAvailable) { setChoice('today'); return; }
    const firstOpen = upcomingItems.find(i => !i.full);
    if (firstOpen) setChoice(itemKey(firstOpen));
    else if (choice !== 'today' && !upcomingItems.some(i => itemKey(i) === choice)) setChoice('today');
  }, [choice, todayAvailable, hasUpcoming, upcomingItems]);

  const spotsLeft = bookingAhead ? selectedItem.spotsLeft : todaySpotsLeft;
  const maxPeople = spotsLeft !== null && spotsLeft !== undefined ? Math.max(1, Math.min(10, spotsLeft)) : 10;

  const loadUpcoming = useCallback(() => {
    fetch(`${api}/queue/upcoming`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (data) setUpcoming(data); })
      .catch(() => {});
  }, [api]);

  // Refresh the next-day options live, and every minute (windows open and close by the clock)
  useEffect(() => {
    loadUpcoming();
    const timer = setInterval(loadUpcoming, 60000);
    socket.on('capacity-updated', loadUpcoming);
    socket.on('full-queue-updated', loadUpcoming);
    socket.on('clinic-updated', loadUpcoming);
    return () => {
      clearInterval(timer);
      socket.off('capacity-updated', loadUpcoming);
      socket.off('full-queue-updated', loadUpcoming);
      socket.off('clinic-updated', loadUpcoming);
    };
  }, [socket, loadUpcoming]);

  // The clinic info changed (session started, settings changed): refresh as well
  useEffect(() => { loadUpcoming(); }, [clinic, loadUpcoming]);

  const loadCapacity = useCallback(() => {
    fetch(`${api}/capacity`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (data) setCapacity(data); })
      .catch(() => {});
  }, [api]);

  // Live pause/resume from staff, and live changes to how many spots are left
  useEffect(() => {
    loadCapacity();
    socket.on('queue-paused-updated', setIsPaused);
    socket.on('full-queue-updated', loadCapacity);
    socket.on('capacity-updated', loadCapacity);
    return () => {
      socket.off('queue-paused-updated', setIsPaused);
      socket.off('full-queue-updated', loadCapacity);
      socket.off('capacity-updated', loadCapacity);
    };
  }, [socket, loadCapacity]);

  // If fewer spots are left than the group size, shrink the group
  useEffect(() => {
    setNumPatients(n => Math.min(n, maxPeople));
  }, [maxPeople]);

  const handleNumChange = (val) => {
    const n = Math.max(1, Math.min(maxPeople, parseInt(val) || 1));
    setNumPatients(n);
    setLateWarning('');
  };

  const submit = async (acceptLate) => {
    setError('');
    if (isPaused) return;
    if (bookingAhead ? selectedItem.full : (bookingClosed || limitReached)) {
      if (hasUpcoming) setError('Please choose when you want to come.');
      return;
    }
    if (!name.trim()) { setError('Please enter your name.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${api}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          names: [name.trim()], numPatients, acceptLate,
          ...(bookingAhead ? { bookFor: { sessionId: selectedItem.sessionId, date: selectedItem.date } } : {}),
        }),
      });
      const data = await res.json();

      // The wait is longer than the time left: ask before giving a token
      if (res.status === 409 && data.code === 'LATE_WARNING') {
        setLateWarning(data.error);
        return;
      }
      if (!res.ok) {
        if (data.code === 'LIMIT_REACHED') { loadCapacity(); loadUpcoming(); }
        if (data.code === 'ADVANCE_CLOSED') loadUpcoming();
        throw new Error(data.error);
      }

      navigate(`/c/${slug}/token/${data.patient.access_token}`, {
        state: { existing: data.existing, rejoined: data.rejoined },
      });
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submit(false);
  };

  const stepperButton = {
    width: '54px', height: '54px', borderRadius: '14px', border: 'none',
    background: 'white', boxShadow: '0 3px 10px rgba(30,58,95,0.1)',
    fontSize: '24px', fontWeight: '700', color: '#2d6a9f', cursor: 'pointer',
    transition: 'transform 0.15s',
  };

  // A full-width notice that replaces the form (booking closed / online tokens full)
  const blockCard = (icon, title, text, note) => (
    <div style={{
      background: '#f5f8fc', border: '1.5px solid #dbe6f3', borderRadius: '20px',
      padding: '28px 22px', textAlign: 'center',
    }}>
      <div style={{ fontSize: '34px', marginBottom: '10px' }}>{icon}</div>
      <h2 style={{ fontSize: '19px', fontWeight: '800', color: '#1e3a5f', margin: '0 0 8px' }}>{title}</h2>
      <p style={{ fontSize: '14px', color: '#5a6472', lineHeight: 1.6, margin: '0 0 14px' }}>{text}</p>
      <p style={{ fontSize: '12.5px', color: '#a8b1bd', margin: '0 0 18px', lineHeight: 1.5 }}>{note}</p>
      <button
        type="button"
        onClick={() => navigate('/')}
        style={{
          background: 'white', color: '#2d6a9f', border: '2px solid #dbeafe', borderRadius: '12px',
          padding: '11px 20px', fontSize: '14px', fontWeight: '700', cursor: 'pointer',
        }}
      >
        Find another clinic
      </button>
    </div>
  );

  return (
    <div style={{
      minHeight: '100vh', background: '#f0f4f8', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', padding: '24px 16px',
      fontFamily: "'Segoe UI',sans-serif", position: 'relative', overflow: 'hidden', boxSizing: 'border-box',
    }}>

      <div style={{
        position: 'absolute', top: '-120px', right: '-120px', width: '320px', height: '320px', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(45,106,159,0.08) 0%, transparent 70%)',
      }} />
      <div style={{
        position: 'absolute', bottom: '-140px', left: '-140px', width: '360px', height: '360px', borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(30,58,95,0.06) 0%, transparent 70%)',
      }} />

      <div style={{ marginBottom: '28px', textAlign: 'center', position: 'relative', zIndex: 1 }}>
        <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '4px', textTransform: 'uppercase', color: '#bbb' }}>
          Clinic<span style={{ color: '#2d6a9f' }}>Q</span>
        </span>
      </div>

      <div className="cq-register-card" style={{
        background: 'white', borderRadius: '28px', padding: '44px 36px', width: '100%', maxWidth: '440px',
        boxShadow: '0 20px 50px rgba(30,58,95,0.12), 0 2px 8px rgba(30,58,95,0.06)',
        position: 'relative', zIndex: 1, boxSizing: 'border-box',
      }}>

        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div className="cq-register-icon" style={{
            width: '76px', height: '76px', background: 'linear-gradient(150deg,#1e3a5f 0%,#2d6a9f 100%)',
            borderRadius: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 18px', fontSize: '34px', boxShadow: '0 10px 24px rgba(30,58,95,0.28)',
          }}>
            🏥
          </div>
          <h1 style={{ fontSize: '25px', fontWeight: '800', color: '#1a1a2e', margin: '0 0 6px', letterSpacing: '-0.3px' }}>
            Join the Queue
          </h1>
          <p style={{ color: '#2d6a9f', fontSize: '15px', fontWeight: '700', margin: '0 0 4px' }}>
            {clinic.name}
          </p>
          {isGoogleMapsLink(clinic.mapsUrl) && (
            <a
              href={clinic.mapsUrl.trim()}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px', minHeight: '36px', padding: '6px 10px', margin: '0 0 4px',
                color: '#2d6a9f', fontSize: '13px', fontWeight: '700', textDecoration: 'underline', textUnderlineOffset: '3px',
              }}
            >
              📍 Get directions
            </a>
          )}
          <p style={{ color: '#9aa5b1', fontSize: '13px', margin: 0 }}>
            Get your token in seconds — no app needed
          </p>

          {schedule?.mode === 'sessions' && schedule.bookingOpen && (
            <p style={{
              display: 'inline-block', margin: '14px 6px 0', padding: '6px 14px', borderRadius: '20px',
              background: '#e8f8f5', color: '#00875f', fontSize: '12.5px', fontWeight: '700',
            }}>
              {schedule.sessionName} · {schedule.shortMessage}
            </p>
          )}

          {!bookingAhead && !bookingClosed && !limitReached && spotsLeft !== null && spotsLeft <= 10 && (
            <p style={{
              display: 'inline-block', margin: '14px 6px 0', padding: '6px 14px', borderRadius: '20px',
              background: '#fff3e0', color: '#c47f0a', fontSize: '12.5px', fontWeight: '700',
            }}>
              Only {spotsLeft} online spot{spotsLeft === 1 ? '' : 's'} left
            </p>
          )}
        </div>

        {bookingClosed && !hasUpcoming ? (
          /* ── Booking is closed: explain why instead of showing the form ── */
          <>
            {blockCard(
              closedCopy.icon,
              closedCopy.title,
              schedule.message,
              'This page updates by itself when booking opens — no need to refresh.'
            )}
            {upcoming?.enabled && upcoming.opensText && (
              <p style={{ margin: '14px 0 0', padding: '10px 14px', borderRadius: '12px', background: '#eef6ff', color: '#2d6a9f', fontSize: '13px', fontWeight: 700, textAlign: 'center', lineHeight: 1.5 }}>
                📅 {upcoming.opensText}
              </p>
            )}
          </>
        ) : limitReached && !hasUpcoming ? (
          /* ── Online tokens are full ── */
          blockCard(
            '🎟️',
            'Online tokens are full',
            `Online tokens${capacity.sessionName ? ` for ${capacity.sessionName}` : ''} are full. You can still visit the clinic and ask at the counter.`,
            'This page updates by itself if more spots open up.'
          )
        ) : (
          <>
            {isPaused && (
              <div style={{
                background: '#fff8e6', border: '1.5px solid #f5d38a', borderRadius: '14px',
                padding: '14px 16px', marginBottom: '22px', display: 'flex', gap: '10px', alignItems: 'flex-start',
              }}>
                <span style={{ fontSize: '18px' }}>⏸</span>
                <p style={{ margin: 0, fontSize: '13.5px', color: '#a56a00', lineHeight: 1.45 }}>
                  The clinic has paused online registrations for now. Please check back in a few minutes — this page updates automatically.
                </p>
              </div>
            )}

            {hasUpcoming && (bookingClosed || limitReached) && (
              /* Today's booking is closed or full, but the next session can be booked ahead */
              <div style={{ background: '#f5f8fc', border: '1.5px solid #dbe6f3', borderRadius: '14px', padding: '12px 14px', marginBottom: '16px', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <span style={{ fontSize: '18px' }}>{bookingClosed ? closedCopy.icon : '🎟️'}</span>
                <p style={{ margin: 0, fontSize: '13px', color: '#5a6472', lineHeight: 1.5 }}>
                  {bookingClosed
                    ? schedule.message
                    : `Online tokens${capacity?.sessionName ? ` for ${capacity.sessionName}` : ''} are full today.`}
                </p>
              </div>
            )}

            {hasUpcoming && (
              <DayPicker
                choice={choice}
                onChoose={(key) => { setChoice(key); setLateWarning(''); setError(''); }}
                todayAvailable={todayAvailable}
                todayLabel={schedule?.sessionName ? `Today · ${schedule.sessionName}` : 'Today'}
                items={upcomingItems}
                itemKey={itemKey}
              />
            )}

            {!bookingAhead && todayAvailable && <QueueSnapshot />}
            <form onSubmit={handleSubmit}>

              <div style={{ marginBottom: '22px' }}>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: '#5a6472', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Your Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => { setName(e.target.value); setLateWarning(''); }}
                  placeholder="e.g. Priya Sharma"
                  maxLength={60}
                  required
                  style={{
                    width: '100%', border: '2px solid #eef1f5', background: '#fbfcfe', borderRadius: '14px',
                    padding: '15px 16px', fontSize: '16px', color: '#1a1a2e', outline: 'none',
                    boxSizing: 'border-box', transition: 'border-color 0.2s, background 0.2s',
                  }}
                  onFocus={e => { e.target.style.borderColor = '#2d6a9f'; e.target.style.background = '#ffffff'; }}
                  onBlur={e => { e.target.style.borderColor = '#eef1f5'; e.target.style.background = '#fbfcfe'; }}
                />
              </div>

              <div style={{ marginBottom: '26px' }}>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: '#5a6472', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Number of People
                </label>
                <p style={{ fontSize: '12.5px', color: '#a8b1bd', marginBottom: '14px', marginTop: '2px' }}>
                  Include yourself and anyone with you
                </p>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  background: 'linear-gradient(150deg,#f7f9fc,#f0f4f8)', borderRadius: '18px', padding: '10px',
                  border: '1px solid #eef1f5',
                }}>
                  <button type="button" onClick={() => handleNumChange(numPatients - 1)} style={stepperButton}
                    onMouseDown={e => e.currentTarget.style.transform = 'scale(0.94)'}
                    onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
                  >
                    −
                  </button>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '44px', fontWeight: '900', color: '#1e3a5f', lineHeight: 1 }}>{numPatients}</div>
                    <div style={{ fontSize: '12px', color: '#a8b1bd', marginTop: '3px', fontWeight: '600' }}>
                      {numPatients === 1 ? 'person' : 'people'}
                    </div>
                  </div>
                  <button type="button" onClick={() => handleNumChange(numPatients + 1)} style={stepperButton}
                    onMouseDown={e => e.currentTarget.style.transform = 'scale(0.94)'}
                    onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
                  >
                    +
                  </button>
                </div>
              </div>

              {name.trim() && (
                <div style={{
                  background: 'linear-gradient(135deg,#f0f7ff,#e8f2ff)', border: '1.5px solid #d3e6f7',
                  borderRadius: '14px', padding: '14px 18px', marginBottom: '20px',
                  display: 'flex', alignItems: 'center', gap: '10px',
                }}>
                  <span style={{ fontSize: '18px' }}>👤</span>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#2d6a9f', lineHeight: 1.4 }}>
                    Registering <strong>{name.trim()}</strong>
                    {numPatients > 1 && <span> + {numPatients - 1} other{numPatients > 2 ? 's' : ''}</span>}
                  </p>
                </div>
              )}

              {error && (
                <div style={{
                  background: '#fff0f0', border: '1.5px solid #ffcccc', borderRadius: '14px',
                  padding: '13px 16px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px',
                }}>
                  <span style={{ fontSize: '16px' }}>⚠️</span>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#cc0000', lineHeight: 1.45 }}>{error}</p>
                </div>
              )}

              {lateWarning ? (
                /* ── "You may not be seen before closing. Register anyway?" ── */
                <div style={{
                  background: '#fff8e6', border: '1.5px solid #f5d38a', borderRadius: '18px',
                  padding: '18px', textAlign: 'center',
                }}>
                  <div style={{ fontSize: '26px', marginBottom: '6px' }}>⚠️</div>
                  <p style={{ margin: '0 0 6px', fontSize: '14.5px', fontWeight: '700', color: '#8a5a00', lineHeight: 1.5 }}>
                    {lateWarning}
                  </p>
                  <p style={{ margin: '0 0 16px', fontSize: '14px', color: '#a56a00' }}>Register anyway?</p>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setLateWarning('')}
                      disabled={loading}
                      style={{ flex: 1, background: 'white', color: '#2d6a9f', border: '2px solid #dbeafe', borderRadius: '14px', padding: '13px', fontSize: '14.5px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      No, go back
                    </button>
                    <button
                      type="button"
                      onClick={() => submit(true)}
                      disabled={loading}
                      style={{ flex: 1, background: 'linear-gradient(135deg,#1e3a5f,#2d6a9f)', color: 'white', border: 'none', borderRadius: '14px', padding: '13px', fontSize: '14.5px', fontWeight: '700', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1 }}
                    >
                      {loading ? 'Registering...' : 'Yes, register'}
                    </button>
                  </div>
                </div>
              ) : (
                <button type="submit" disabled={loading || isPaused}
                  style={{
                    width: '100%',
                    background: loading || isPaused ? '#c3c9d1' : 'linear-gradient(135deg,#1e3a5f,#2d6a9f)',
                    color: 'white', border: 'none', borderRadius: '16px', padding: '17px',
                    fontSize: '16px', fontWeight: '700',
                    cursor: loading || isPaused ? 'not-allowed' : 'pointer',
                    boxShadow: loading || isPaused ? 'none' : '0 10px 28px rgba(30,58,95,0.32)',
                    letterSpacing: '0.3px', transition: 'transform 0.15s, box-shadow 0.15s',
                  }}
                  onMouseDown={e => { if (!loading && !isPaused) e.currentTarget.style.transform = 'scale(0.98)'; }}
                  onMouseUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  {isPaused
                    ? 'Registrations Paused'
                    : loading
                      ? 'Checking...'
                      : bookingAhead ? `Book for ${selectedItem.label} →` : 'Get My Token →'}
                </button>
              )}
            </form>
          </>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginTop: '26px' }}>
          <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#c3e9d8' }} />
          <p style={{ fontSize: '11.5px', color: '#c3cbd4', margin: 0, letterSpacing: '0.3px' }}>
            No login required · Track your position live
          </p>
        </div>

        <p style={{ textAlign: 'center', fontSize: '11px', color: '#e2e6eb', marginTop: '18px', marginBottom: 0, letterSpacing: '2px', fontWeight: '700' }}>
          CLINIC<span style={{ color: '#2d6a9f' }}>Q</span>
        </p>
      </div>
    </div>
  );
}