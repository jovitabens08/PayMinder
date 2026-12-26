import { useEffect, useState } from 'react';

const usd = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export default function App({ logout }) {
  const [board, setBoard] = useState(null);
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState('To do');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);

  const run = async (path, body) => {
    setBusy(true);
    try {
      let data;
      if (path) {
        const res = await fetch('/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
        data = await res.json();
        if (!res.ok) throw new Error(data.message);
      }
      const res = await fetch('/api/board');
      const next = await res.json();
      if (!res.ok) throw new Error(next.message);
      setBoard(next);
      setNote(data?.note || '');
      return true;
    } catch (e) { setNote(e.message); return false; }
    finally { setBusy(false); }
  };
  useEffect(() => { run(); }, []);
  if (!board) return <main>{note || 'Loading'}</main>;

  const unpaid = board.invoices.filter((i) => !i.paid);
  const sum = (list) => usd(list.reduce((n, i) => n + i.cents, 0));
  const current = board.invoices.find((i) => i._id === open);
  const match = (i) => i.client.toLowerCase().includes(search.toLowerCase());
  const list = board.invoices.filter((i) => i.bucket === tab && match(i));
  const todo = board.invoices.filter((i) => i.bucket === 'To do').length;
  const bands = [
    ['Not due yet', unpaid.filter((i) => !i.late), '#3b9c7c'],
    ['1–14 days late', unpaid.filter((i) => i.late && i.late < 15), '#e2a12b'],
    ['15+ days late', unpaid.filter((i) => i.late >= 15), '#d4503f'],
  ];
  const tone = (i) => (i.paid ? 'good' : i.disputed || i.late >= 15 ? 'bad' : i.late ? 'warn' : 'calm');

  return (
    <>
      <nav>
        <div className="logo">PayMinder</div>
        <span className="who">{board.name}</span>
        <button onClick={logout}>Log out</button>
      </nav>
      <main>
        <header>
          <div>
            <h1>Hello, {board.name.split(' ')[0]}</h1>
            <p>{todo ? `${todo} invoice${todo > 1 ? 's' : ''} could use a follow-up today.` : 'Nothing needs chasing right now.'}</p>
          </div>
          <button className="on" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ New invoice'}</button>
        </header>
        {adding && <form className="card new" onSubmit={async (e) => {
          e.preventDefault();
          if (await run('/invoices', Object.fromEntries(new FormData(e.target)))) setAdding(false);
        }}>
          <label>Client name<input name="client" required /></label>
          <label>Client email<input name="email" type="email" required /></label>
          <label>Amount (USD)<input name="amount" type="number" step="0.01" min="0.01" required /></label>
          <label>Due date<input name="dueDate" type="date" required /></label>
          <button className="on">Add invoice</button>
        </form>}
        <div className="stats">
          <div className="card"><small>Outstanding</small><strong>{sum(unpaid)}</strong></div>
          <div className="card"><small>Overdue</small><strong className="red">{sum(unpaid.filter((i) => i.late))}</strong></div>
          <div className="card"><small>Collected</small><strong className="green">{sum(board.invoices.filter((i) => i.paid))}</strong></div>
        </div>
        <div className="card">
          <div className="bar">{bands.map(([n, l, c]) => <span key={n} style={{ flexGrow: l.reduce((t, i) => t + i.cents, 0), background: c }} />)}</div>
          <div className="legend">{bands.map(([n, l, c]) => <small key={n}><i style={{ background: c }} />{n}: {sum(l)}</small>)}</div>
        </div>
        <div className="tools">
          <div className="tabs">{['To do', 'Waiting', 'Closed'].map((t) =>
            <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t} ({board.invoices.filter((i) => i.bucket === t).length})</button>)}</div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search clients" aria-label="Search clients" />
        </div>
        <ul className="rows">
          {!list.length && <li className="empty">{board.invoices.length ? 'Nothing in this view.' : 'No invoices yet. Add your first one above.'}</li>}
          {list.map((i) => <li key={i._id} className={tone(i)}>
            <span className="avatar" aria-hidden="true">{i.client[0].toUpperCase()}</span>
            <span className="name"><b>{i.client}</b><small>{i.email}</small></span>
            <span className="badge">{i.paid ? 'Paid' : i.disputed ? 'Disputed' : i.late ? `${i.late} days late` : `Due ${i.dueDate}`}</span>
            <b className="amount">{usd(i.cents)}</b>
            <button onClick={() => { setOpen(i._id); setNote(''); }}>Open</button>
          </li>)}
        </ul>
      </main>
      {current && <Panel key={current._id} inv={current} run={run} busy={busy} note={note} close={() => setOpen(null)} />}
      {note && !current && <p className="toast" role="alert">{note}</p>}
    </>
  );
}

function Panel({ inv, run, busy, note, close }) {
  const [draft, setDraft] = useState(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const go = (action, body) => run(`/invoices/${inv._id}/${action}`, body);
  const write = async (kind) => {
    setError('');
    setDraft({ loading: true });
    const res = await fetch(`/api/invoices/${inv._id}/draft`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }) });
    const data = await res.json();
    if (res.ok) setDraft(data); else { setDraft(null); setError(data.message); }
  };
  const edit = (field) => (e) => setDraft({ ...draft, [field]: e.target.value });

  return (
    <aside aria-label={'Invoice for ' + inv.client}>
      <button onClick={close}>Close</button>
      <h2>{inv.client}: {usd(inv.cents)}</h2>
      <small>{inv.email}, due {inv.dueDate}</small>
      {(error || note) && <p role="status" className={error ? 'red' : 'green'}>{error || note}</p>}
      <h3>What would you like to send?</h3>
      {inv.cooling && !inv.options.length && <p>Waiting: you emailed them recently, or they promised a payment date.</p>}
      {inv.options.map((o, n) => <button key={o.kind} className={draft?.kind === o.kind ? 'on' : ''} disabled={busy || draft?.loading} onClick={() => write(o.kind)}>
        {o.title}{n === 0 && inv.options.length > 1 ? ' (recommended)' : ''}</button>)}
      {draft?.loading && <p>Writing your draft</p>}
      {draft?.message && <section>
        <small>{draft.byAi ? 'Drafted by AI. Check it before sending.' : 'Standard template. Edit as you like.'}</small>
        <input aria-label="Subject" value={draft.subject} onChange={edit('subject')} />
        <textarea rows="10" aria-label="Email" value={draft.message} onChange={edit('message')} />
        <button className="on" disabled={busy} onClick={async () => { if (await go('send', draft)) setDraft(null); }}>{busy ? 'Sending' : 'Approve and send'}</button>
        <button onClick={() => setDraft(null)}>Discard</button>
      </section>}
      {!inv.paid && <>
        <h3>Did they reply?</h3>
        <textarea rows="3" aria-label="Client reply" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Paste what the client said" />
        <button disabled={busy || !reply.trim()} onClick={async () => { if (await go('reply', { text: reply })) setReply(''); }}>Get advice</button>
        {inv.disputed && <button onClick={() => go('resolve')}>Dispute resolved</button>}
        <button disabled={busy} onClick={() => go('paid')}>Mark as paid</button>
      </>}
      <h3>History</h3>
      {inv.history.length ? inv.history.map((h, n) => <p key={n}><small>{h}</small></p>) : <p>Nothing yet.</p>}
      <button className="red" onClick={() => { if (window.confirm('Delete this invoice?')) { go('delete'); close(); } }}>Delete invoice</button>
    </aside>
  );
}
