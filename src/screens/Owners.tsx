import React, { useMemo, useState } from 'react';
import { actions, useStore, vehicleTitle } from '../store';
import { AppBar, useNav } from '../nav';
import { CLIMATES, FUELS, computeDue, estimateMiles, statusRank } from '../schedule';
import { fmtDate, fmtMoney, fmtNum, parseDate, plural } from '../util';
import { AdSlot, Confirm, Empty, RowLink, StatusMark, TaskRow } from '../components/ui';
import { IconCar, IconEdit, IconGauge, IconHome, IconPlus, IconTrash, IconAlert } from '../components/Icons';
import { SummaryCard } from './Summary';
import { fetchRecalls, type Recall } from '../vin';
import { inClaudePreview } from '../platform';

/* Lists --------------------------------------------------------------- */

export function OwnerList({ kind }: { kind: 'home' | 'garage' }) {
  const { state } = useStore();
  const nav = useNav();
  const units = state.profile?.units ?? 'mi';
  const items = kind === 'home' ? state.places : state.vehicles;

  const statusFor = (id: string) => {
    const v = state.vehicles.find(x => x.id === id);
    const ds = state.tasks.filter(t => t.ownerId === id).map(t => computeDue(t, v, units));
    const o = ds.filter(d => d.status === 'overdue').length;
    const s = ds.filter(d => d.status === 'soon').length;
    if (o) return <span className="count overdue"><StatusMark status="overdue" />{o} overdue</span>;
    if (s) return <span className="count soon"><StatusMark status="soon" />{s} soon</span>;
    return <span className="count ok"><StatusMark status="ok" />On track</span>;
  };

  return (
    <div className="screen">
      <AppBar title={kind === 'home' ? 'Home' : 'Garage'} actions={
        <button className="btn light small" onClick={() => nav.open({ kind: kind === 'home' ? 'addPlace' : 'addVehicle' })}>
          <IconPlus size={18} />{kind === 'home' ? 'Add home' : 'Add vehicle'}
        </button>} />
      <div className="page">
        {items.length === 0 ? (
          kind === 'home'
            ? <Empty title="No home added yet" body="Add your home and pick what it has, like a furnace or a sump pump. Logger fills in the usual upkeep."
                action={<button className="btn primary" onClick={() => nav.open({ kind: 'addPlace' })}><IconHome size={20} />Add your home</button>} />
            : <Empty title="Your garage is empty" body="Add a car, truck or motorcycle with its VIN or year, make and model. Logger starts a standard schedule for it."
                action={<button className="btn primary" onClick={() => nav.open({ kind: 'addVehicle' })}><IconCar size={20} />Add a vehicle</button>} />
        ) : (
          <div className="list">
            {kind === 'home'
              ? state.places.map(p => (
                <RowLink key={p.id} icon={<IconHome />} title={p.name}
                  sub={[p.yearBuilt ? `Built ${p.yearBuilt}` : null, CLIMATES.find(c => c.key === p.climate)?.label].filter(Boolean).join(', ')}
                  aside={statusFor(p.id)} onClick={() => nav.go('home', p.id)} />))
              : state.vehicles.map(v => (
                <RowLink key={v.id} icon={<IconCar />} title={v.name}
                  sub={`${vehicleTitle(v)}, about ${fmtNum(estimateMiles(v))} ${units}`}
                  aside={statusFor(v.id)} onClick={() => nav.go('garage', v.id)} />))}
          </div>
        )}
        <AdSlot />
      </div>
    </div>
  );
}

/* Detail -------------------------------------------------------------- */

export function OwnerDetail({ id, kind }: { id: string; kind: 'home' | 'garage' }) {
  const { state, update, toast } = useStore();
  const nav = useNav();
  const units = state.profile?.units ?? 'mi';
  const place = state.places.find(p => p.id === id);
  const vehicle = state.vehicles.find(v => v.id === id);
  const [confirm, setConfirm] = useState(false);
  const [recalls, setRecalls] = useState<Recall[] | null>(null);
  const [recallState, setRecallState] = useState<'idle' | 'loading' | 'error'>('idle');

  const tasks = useMemo(() => state.tasks
    .filter(t => t.ownerId === id)
    .map(t => ({ t, d: computeDue(t, vehicle, units) })), [state.tasks, id, vehicle, units]);

  if (!place && !vehicle) {
    return (
      <div className="screen">
        <AppBar title="Not found" back={() => nav.go(kind)} />
        <div className="page"><Empty title="This item was removed" body="It may have been deleted on this device." /></div>
      </div>
    );
  }

  const name = place?.name ?? vehicle!.name;
  const sub = place
    ? [place.yearBuilt ? `Built ${place.yearBuilt}` : null, CLIMATES.find(c => c.key === place.climate)?.label].filter(Boolean).join(', ')
    : vehicleTitle(vehicle!);

  const groups = new Map<string, typeof tasks>();
  for (const row of [...tasks].sort((a, b) => statusRank[a.d.status] - statusRank[b.d.status] || b.d.progress - a.d.progress)) {
    if (!groups.has(row.t.group)) groups.set(row.t.group, []);
    groups.get(row.t.group)!.push(row);
  }
  const groupOrder = [...groups.entries()].sort((a, b) =>
    Math.min(...a[1].map(r => statusRank[r.d.status])) - Math.min(...b[1].map(r => statusRank[r.d.status])) || b[1][0].d.progress - a[1][0].d.progress);

  const history = state.entries.filter(e => e.ownerId === id).sort((a, b) => b.date.localeCompare(a.date));
  const spent = history.filter(e => parseDate(e.date).getFullYear() === new Date().getFullYear()).reduce((n, e) => n + (e.cost ?? 0), 0);

  const checkRecalls = async () => {
    if (!vehicle?.make || !vehicle.model || !vehicle.year) return;
    setRecallState('loading');
    try {
      setRecalls(await fetchRecalls(vehicle.make, vehicle.model, vehicle.year));
      setRecallState('idle');
    } catch {
      setRecallState('error');
    }
  };

  return (
    <div className="screen">
      <AppBar title={name} sub={sub} back={() => nav.go(kind)} actions={
        <button className="icon-btn on-dark" aria-label={`Edit ${name}`} onClick={() => nav.open({ kind: 'editOwner', id })}><IconEdit /></button>} />
      <div className="page">
        {vehicle && (
          <section className="odo">
            <div className="odo-read">
              <IconGauge size={26} />
              <div>
                <p className="odo-big">{fmtNum(estimateMiles(vehicle))} <span>{units}</span></p>
                <p className="muted">
                  {estimateMiles(vehicle) === vehicle.odometer
                    ? `Updated ${fmtDate(parseDate(vehicle.odometerAt))}`
                    : `Estimated. Last reading ${fmtNum(vehicle.odometer)} on ${fmtDate(parseDate(vehicle.odometerAt))}`}
                </p>
              </div>
            </div>
            <button className="btn secondary" onClick={() => nav.open({ kind: 'odometer', id })}>Update mileage</button>
          </section>
        )}

        <SummaryCard ownerId={id} />

        <section className="block">
          <div className="block-head">
            <h2 className="block-title">Schedule</h2>
            <button className="btn ghost small" onClick={() => nav.open({ kind: 'addTask', ownerId: id })}><IconPlus size={18} />Add item</button>
          </div>
          {tasks.length === 0 && <p className="muted">No items yet. Add one with its own interval.</p>}
          {groupOrder.map(([g, rows]) => (
            <div key={g} className="group">
              <h3 className="group-title">{g}</h3>
              <div className="list">
                {rows.map(({ t, d }) => <TaskRow key={t.id} task={t} due={d} onOpen={() => nav.open({ kind: 'task', id: t.id })} />)}
              </div>
            </div>
          ))}
          {vehicle && <p className="fine">Standard schedule for a {FUELS.find(f => f.key === vehicle.fuel)?.label.toLowerCase()} vehicle{vehicle.usage === 'severe' ? ' driven hard' : ''}. Your owner's manual may differ, so adjust any item to match it.</p>}
        </section>

        {vehicle && vehicle.make && vehicle.model && vehicle.year && !inClaudePreview() && (
          <section className="block">
            <div className="block-head">
              <h2 className="block-title">Safety recalls</h2>
              <button className="btn ghost small" onClick={checkRecalls} disabled={recallState === 'loading'}>{recallState === 'loading' ? 'Checking…' : recalls ? 'Check again' : 'Check NHTSA'}</button>
            </div>
            {recallState === 'error' && <p className="field-error">Couldn't reach NHTSA. You can search your VIN at nhtsa.gov/recalls.</p>}
            {recalls && recalls.length === 0 && <p className="muted">No recalls listed for a {vehicleTitle(vehicle)}.</p>}
            {recalls && recalls.length > 0 && (
              <ul className="recalls">
                {recalls.map(r => (
                  <li key={r.id}>
                    <p className="recall-head"><IconAlert size={18} />{r.component}</p>
                    <p>{r.summary}</p>
                    <p className="muted">Campaign {r.id}. Your VIN may already be fixed; a dealer can confirm for free.</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="block">
          <div className="block-head">
            <h2 className="block-title">History</h2>
            {spent > 0 && <span className="muted">{fmtMoney(spent)} this year</span>}
          </div>
          {history.length === 0 ? <p className="muted">Nothing logged yet. Tap Log service to add the first entry.</p> : (
            <ul className="mini-log">
              {history.slice(0, 6).map(e => (
                <li key={e.id}><button onClick={() => nav.open({ kind: 'entry', id: e.id })}>
                  <span>{fmtDate(parseDate(e.date))}</span>
                  <span>{e.title}</span>
                  <span>{e.cost ? fmtMoney(e.cost) : ''}</span>
                </button></li>
              ))}
            </ul>
          )}
          {history.length > 6 && <button className="btn ghost small" onClick={() => nav.go('logbook')}>See all {plural(history.length, 'entry', 'entries')}</button>}
        </section>

        <div className="btn-row danger-zone">
          <button className="btn ghost small danger-text" onClick={() => setConfirm(true)}><IconTrash size={18} />Remove {place ? 'home' : 'vehicle'}</button>
        </div>
      </div>
      {confirm && <Confirm title={`Remove ${name}?`} body="Its schedule, logbook entries and attachments will be deleted from this device. Export a backup first if you want to keep them." action="Remove"
        onClose={() => setConfirm(false)} onConfirm={() => { update(actions.deleteOwner(id)); toast(`${name} removed`); nav.go(kind); }} />}
    </div>
  );
}
