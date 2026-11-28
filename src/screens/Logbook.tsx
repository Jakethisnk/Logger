import React, { useMemo, useState } from 'react';
import { ownerName, useStore } from '../store';
import { AppBar, useNav } from '../nav';
import { fmtMoney, fmtMonth, parseDate, plural } from '../util';
import { Empty } from '../components/ui';
import { IconFile, IconSpark } from '../components/Icons';

export function Logbook() {
  const { state } = useStore();
  const nav = useNav();
  const units = state.profile?.units ?? 'mi';
  const [filter, setFilter] = useState<string>('all');
  const [q, setQ] = useState('');

  const owners = [...state.places.map(p => ({ id: p.id, name: p.name })), ...state.vehicles.map(v => ({ id: v.id, name: v.name }))];

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return state.entries
      .filter(e => filter === 'all' || e.ownerId === filter)
      .filter(e => !needle || [e.title, e.vendor, e.notes, e.summary].some(x => x?.toLowerCase().includes(needle)))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [state.entries, filter, q]);

  const months = new Map<string, typeof list>();
  for (const e of list) {
    const k = e.date.slice(0, 7);
    if (!months.has(k)) months.set(k, []);
    months.get(k)!.push(e);
  }

  const year = new Date().getFullYear();
  const yearSpent = list.filter(e => parseDate(e.date).getFullYear() === year).reduce((n, e) => n + (e.cost ?? 0), 0);

  return (
    <div className="screen">
      <AppBar title="Logbook" sub={list.length ? `${plural(list.length, 'entry', 'entries')}${yearSpent ? `, ${fmtMoney(yearSpent)} spent in ${year}` : ''}` : undefined} />
      <div className="page">
        {state.entries.length > 0 && (
          <div className="log-tools">
            <div className="chips" role="tablist" aria-label="Filter by home or vehicle">
              <button role="tab" aria-selected={filter === 'all'} className={'chip-btn' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>All</button>
              {owners.map(o => (
                <button key={o.id} role="tab" aria-selected={filter === o.id} className={'chip-btn' + (filter === o.id ? ' on' : '')} onClick={() => setFilter(o.id)}>{o.name}</button>
              ))}
            </div>
            <input className="search" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search work, shops and notes" aria-label="Search logbook" />
          </div>
        )}

        {state.entries.length === 0 && (
          <Empty title="Your logbook is empty" body="Every service you log lands here with its date, cost and receipt, so the full history is ready when you sell the car or the house."
            action={<button className="btn primary" onClick={() => nav.open({ kind: 'log' })}>Log a service</button>} />
        )}
        {state.entries.length > 0 && list.length === 0 && <p className="muted">No entries match.</p>}

        {[...months.entries()].map(([k, entries]) => (
          <section key={k} className="month">
            <h2 className="month-title">{fmtMonth(parseDate(k + '-01'))}</h2>
            <ol className="log">
              {entries.map(e => {
                const d = parseDate(e.date);
                return (
                  <li key={e.id}>
                    <button className="log-row" onClick={() => nav.open({ kind: 'entry', id: e.id })}>
                      <span className="stamp" aria-hidden="true"><b>{d.getDate()}</b><small>{d.toLocaleDateString(undefined, { month: 'short' })}</small></span>
                      <span className="log-text">
                        <span className="log-title">{e.title}</span>
                        <span className="log-sub">
                          {ownerName(state, e.ownerId)}
                          {e.vendor ? `, ${e.vendor}` : ''}
                          {e.odometer != null ? `, ${e.odometer.toLocaleString()} ${units}` : ''}
                        </span>
                        {(e.attachments.length > 0 || e.summary) && (
                          <span className="log-flags">
                            {e.attachments.length > 0 && <span><IconFile size={15} />{plural(e.attachments.length, 'file')}</span>}
                            {e.summary && <span><IconSpark size={15} />Receipt read</span>}
                          </span>
                        )}
                      </span>
                      <span className="log-cost">{e.cost ? fmtMoney(e.cost) : ''}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
