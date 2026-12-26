import { useEffect, useState } from 'react';
import App from './App.jsx';

async function send(path, body) {
  const res = await fetch('/api' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
}
const token = new URLSearchParams(window.location.search).get('i');

export default function Gate() {
  return token ? <ClientPage /> : <Account />;
}

function Account() {
  const [state, setState] = useState('loading');
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { send('/board').then(() => setState('in'), () => setState('out')); }, []);
  if (state === 'loading') return <main>Loading</main>;
  if (state === 'in') return <App logout={() => send('/auth/logout', {}).then(() => setState('out'))} />;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await send(signup ? '/auth/register' : '/auth/login', Object.fromEntries(new FormData(e.target)));
      setError('');
      setState('in');
    } catch (err) { setError(err.message); }
  };
  const demo = () => send('/auth/demo', {}).then(() => setState('in'), (e) => setError(e.message));
  return (
    <div className="auth">
      <section className="hero">
        <div className="logo">PayMinder</div>
        <h1>Get paid without the awkward follow-ups.</h1>
        <ol>
          <li><b>Spot</b> what’s overdue at a glance.</li>
          <li><b>Approve</b> a reminder that fits the situation.</li>
          <li><b>Hear back</b> from clients on their own invoice page.</li>
        </ol>
      </section>
      <section className="entry">
        <form onSubmit={submit}>
          <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
          {signup && <label>Your name<input name="name" required /></label>}
          <label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" minLength="8" required /></label>
          {signup && <>
            <label>UPI ID or bank details (optional)<input name="paymentDetails" /></label>
            <label>Signup code<input name="code" /></label>
          </>}
          {error && <p role="alert" className="red">{error}</p>}
          <button className="on wide">{signup ? 'Create account' : 'Log in'}</button>
          <button type="button" className="link" onClick={() => { setSignup(!signup); setError(''); }}>
            {signup ? 'Already have an account? Log in' : 'New here? Create an account'}</button>
          <hr />
          <button type="button" className="wide" onClick={demo}>Try the demo</button>
          <small>No sign-up. Sample data, and no emails are sent.</small>
        </form>
      </section>
    </div>
  );
}

function ClientPage() {
  const [inv, setInv] = useState(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => { send('/public/' + token).then(setInv, (e) => setNote(e.message)); }, []);
  if (!inv) return <main className="narrow">{note || 'Loading'}</main>;

  const respond = (type) => send('/public/' + token, { type, date, message })
    .then(() => setNote(`Sent to ${inv.from}. Thank you.`), (e) => setNote(e.message));
  return (
    <main className="narrow">
      <form onSubmit={(e) => e.preventDefault()}>
        <small>Invoice from {inv.from} to {inv.client}</small>
        <h1>{inv.amount}</h1>
        <p>{inv.paid ? 'Paid. Thank you!' : `Due ${inv.dueDate}`}</p>
        {!inv.paid && <>
          {inv.paymentDetails && <p>Pay to: {inv.paymentDetails}</p>}
          {inv.link && <p><a href={inv.link}>Pay with PayPal</a></p>}
          <h2>Need to tell {inv.from} something?</h2>
          <textarea rows="3" aria-label="Message" placeholder="Message (optional)" value={message} onChange={(e) => setMessage(e.target.value)} />
          <input type="date" aria-label="Date you will pay" value={date} onChange={(e) => setDate(e.target.value)} />
          <button type="button" className="on" disabled={!date} onClick={() => respond('DATE')}>I’ll pay on this date</button>
          <button type="button" onClick={() => respond('PARTS')}>Can I pay in parts?</button>
          <button type="button" onClick={() => respond('CONCERN')}>I have a concern</button>
        </>}
        {note && <p role="status" className="green">{note}</p>}
      </form>
    </main>
  );
}
