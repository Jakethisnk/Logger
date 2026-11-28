import React, { useEffect, useState } from 'react';
import type { LogEntry, Task } from '../types';
import { actions, ownerName, useStore } from '../store';
import { computeDue, estimateMiles } from '../schedule';
import { fmtDate, fmtInterval, fmtMoney, parseDate } from '../util';
import { getFile } from '../db';
import { Confirm, Field, Sheet, StatusMark } from './ui';
import { quickDoneEntry } from './LogSheet';
import { IconEdit, IconFile, IconTrash } from './Icons';

/* View and edit one schedule item ------------------------------------- */

export function TaskSheet({ taskId, onClose, onLog, onOpenEntry }: {
  taskId: string; onClose: () => void; onLog: (ownerId: string, taskIds: string[]) => void; onOpenEntry: (id: string) => void;
}) {
  const { state, update, toast } = useStore();
  const task = state.tasks.find(t => t.id === taskId);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  if (!task) return null;
  const units = state.profile?.units ?? 'mi';
  const vehicle = state.vehicles.find(v => v.id === task.ownerId);
  const due = computeDue(task, vehicle, units);
  const history = state.entries.filter(e => e.taskIds.includes(task.id)).sort((a, b) => b.date.localeCompare(a.date));

  const markDone = () => {
    update(actions.saveEntry(quickDoneEntry(task, vehicle ? estimateMiles(vehicle) : undefined)));
    toast(`${task.name} marked done`);
    onClose();
  };

  if (editing) return <TaskEditor task={task} isVehicle={!!vehicle} onClose={() => setEditing(false)} />;

  return (
    <>
      <Sheet title={task.name} onClose={onClose} footer={<>
        <button className="btn secondary" onClick={() => onLog(task.ownerId, [task.id])}>Log with details</button>
        <button className="btn primary" onClick={markDone}>Mark done today</button>
      </>}>
        <p className="sheet-owner">{ownerName(state, task.ownerId)} <span className="chip">{task.group}</span></p>
        <div className={`due-card ${due.status}`}>
          <span className="due-line"><StatusMark status={due.status} />{due.label}</span>
          <span className="gauge big" aria-hidden="true"><span style={{ width: `${Math.max(2, Math.min(100, due.progress * 100))}%` }} /></span>
          <span className="due-sub">{task.lastDoneAt ? `Last done ${fmtDate(parseDate(task.lastDoneAt))}${task.lastDoneMiles != null ? ` at ${task.lastDoneMiles.toLocaleString()} ${units}` : ''}` : 'No history yet. The schedule counts from the day you added it. Log the last time it was done to make the date exact.'}</span>
        </div>

        <dl className="facts">
          <div><dt>Interval</dt><dd>{fmtInterval(task.everyMonths, task.everyMiles, units)}</dd></div>
          <div><dt>Schedule</dt><dd>{task.source === 'standard' ? 'Standard schedule. Your owner\'s manual or installer may recommend something different.' : 'Your custom interval'}</dd></div>
          {task.tip && <div><dt>Tip</dt><dd>{task.tip}</dd></div>}
        </dl>
        <div className="btn-row">
          <button className="btn ghost small" onClick={() => setEditing(true)}><IconEdit size={18} />Change interval</button>
          <button className="btn ghost small danger-text" onClick={() => setConfirm(true)}><IconTrash size={18} />Remove</button>
        </div>

        <h3 className="sub-head">History</h3>
        {history.length ? (
          <ul className="mini-log">
            {history.map(e => (
              <li key={e.id}><button onClick={() => onOpenEntry(e.id)}>
                <span>{fmtDate(parseDate(e.date))}</span>
                <span>{e.vendor ?? e.title}</span>
                <span>{e.cost ? fmtMoney(e.cost) : ''}</span>
              </button></li>
            ))}
          </ul>
        ) : <p className="muted">Nothing logged for this yet.</p>}
      </Sheet>
      {confirm && <Confirm title="Remove this item?" body={`"${task.name}" will come off the schedule. Past log entries stay in your logbook.`} action="Remove item"
        onClose={() => setConfirm(false)} onConfirm={() => { update(actions.deleteTask(task.id)); toast('Item removed'); onClose(); }} />}
    </>
  );
}

function TaskEditor({ task, isVehicle, onClose }: { task: Task; isVehicle: boolean; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const units = state.profile?.units ?? 'mi';
  const [name, setName] = useState(task.name);
  const [months, setMonths] = useState(task.everyMonths ? String(task.everyMonths) : '');
  const [miles, setMiles] = useState(task.everyMiles ? String(task.everyMiles) : '');
  const [err, setErr] = useState<string | null>(null);
  const save = () => {
    const m = months ? Math.round(Number(months)) : undefined;
    const mi = miles ? Math.round(Number(miles.replace(/[^\d]/g, ''))) : undefined;
    if (!name.trim()) return setErr('Give it a name.');
    if (!m && !mi) return setErr('Set at least one interval.');
    update(actions.updateTask(task.id, { name: name.trim(), everyMonths: m || undefined, everyMiles: mi || undefined, source: 'custom' }));
    toast('Interval updated');
    onClose();
  };
  return (
    <Sheet title="Change interval" onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={save}>Save interval</button>
    </>}>
      <div className="form">
        <Field label="Name"><input value={name} onChange={e => setName(e.target.value)} /></Field>
        <div className="two">
          <Field label="Every (months)"><input inputMode="numeric" value={months} onChange={e => setMonths(e.target.value)} placeholder="12" /></Field>
          {isVehicle && <Field label={`Every (${units})`}><input inputMode="numeric" value={miles} onChange={e => setMiles(e.target.value)} placeholder="7,500" /></Field>}
        </div>
        {isVehicle && <p className="field-hint">With both set, it comes due at whichever happens first.</p>}
        {err && <p className="field-error" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}

/* Add a custom schedule item ------------------------------------------ */

export function AddTaskSheet({ ownerId, onClose }: { ownerId: string; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const units = state.profile?.units ?? 'mi';
  const vehicle = state.vehicles.find(v => v.id === ownerId);
  const place = state.places.find(p => p.id === ownerId);
  const [name, setName] = useState('');
  const [group, setGroup] = useState('Custom');
  const [months, setMonths] = useState('');
  const [miles, setMiles] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const existingGroups = [...new Set(state.tasks.filter(t => t.ownerId === ownerId).map(t => t.group))];
  const save = () => {
    const m = months ? Math.round(Number(months)) : undefined;
    const mi = miles ? Math.round(Number(miles.replace(/[^\d]/g, ''))) : undefined;
    if (!name.trim()) return setErr('Give it a name, like "Replace water filter".');
    if (!m && !mi) return setErr('Set how often it should happen.');
    update(actions.addTask({ ownerId, ownerType: vehicle ? 'vehicle' : 'place', name: name.trim(), group: group.trim() || 'Custom', everyMonths: m, everyMiles: mi }));
    toast(`${name.trim()} added`);
    onClose();
  };
  return (
    <Sheet title={`Add to ${vehicle?.name ?? place?.name ?? 'schedule'}`} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={save}>Add item</button>
    </>}>
      <div className="form">
        <Field label="What needs doing"><input value={name} onChange={e => setName(e.target.value)} placeholder={vehicle ? 'Rotate and balance tires' : 'Replace water filter'} /></Field>
        <Field label="Group" hint="Where it shows up in the list">
          <input value={group} onChange={e => setGroup(e.target.value)} list="groups" />
          <datalist id="groups">{existingGroups.map(g => <option key={g} value={g} />)}</datalist>
        </Field>
        <div className="two">
          <Field label="Every (months)"><input inputMode="numeric" value={months} onChange={e => setMonths(e.target.value)} placeholder="6" /></Field>
          {vehicle && <Field label={`Every (${units})`}><input inputMode="numeric" value={miles} onChange={e => setMiles(e.target.value)} placeholder="5,000" /></Field>}
        </div>
        {err && <p className="field-error" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}

/* View one logbook entry ---------------------------------------------- */

export function EntrySheet({ entryId, onClose, onEdit }: { entryId: string; onClose: () => void; onEdit: (e: LogEntry) => void }) {
  const { state, update, toast } = useStore();
  const entry = state.entries.find(e => e.id === entryId);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!entry) return;
    let live = true;
    const made: string[] = [];
    entry.attachments.forEach(async a => {
      const b = await getFile(a.id);
      if (b && live) {
        const u = URL.createObjectURL(b);
        made.push(u);
        setUrls(prev => ({ ...prev, [a.id]: u }));
      }
    });
    return () => { live = false; made.forEach(u => URL.revokeObjectURL(u)); };
  }, [entryId]);
  if (!entry) return null;
  const units = state.profile?.units ?? 'mi';
  const tasks = entry.taskIds.map(id => state.tasks.find(t => t.id === id)?.name).filter(Boolean);
  return (
    <>
      <Sheet title={entry.title} onClose={onClose} footer={<>
        <button className="btn ghost danger-text" onClick={() => setConfirm(true)}><IconTrash size={18} />Delete</button>
        <button className="btn primary" onClick={() => onEdit(entry)}><IconEdit size={18} />Edit</button>
      </>}>
        <p className="sheet-owner">{ownerName(state, entry.ownerId)}</p>
        <dl className="facts">
          <div><dt>Date</dt><dd>{fmtDate(parseDate(entry.date))}</dd></div>
          {entry.odometer != null && <div><dt>Odometer</dt><dd>{entry.odometer.toLocaleString()} {units}</dd></div>}
          {entry.vendor && <div><dt>Done by</dt><dd>{entry.vendor}</dd></div>}
          {entry.cost != null && <div><dt>Cost</dt><dd>{fmtMoney(entry.cost)}</dd></div>}
          {tasks.length > 0 && <div><dt>Covers</dt><dd>{tasks.join(', ')}</dd></div>}
          {entry.notes && <div><dt>Notes</dt><dd className="pre">{entry.notes}</dd></div>}
          {entry.summary && <div><dt>Receipt summary</dt><dd>{entry.summary}</dd></div>}
        </dl>
        {entry.attachments.length > 0 && (
          <>
            <h3 className="sub-head">Attachments</h3>
            <ul className="attach-list">
              {entry.attachments.map(a => (
                <li key={a.id}>
                  {a.type.startsWith('image/')
                    ? urls[a.id] ? <img src={urls[a.id]} alt={a.name} /> : <span className="muted">Loading photo…</span>
                    : <a className="btn secondary" href={urls[a.id]} target="_blank" rel="noopener"><IconFile size={20} />Open {a.name}</a>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Sheet>
      {confirm && <Confirm title="Delete this entry?" body="The entry and its attachments will be removed. Schedule dates will go back to the previous time each item was logged." action="Delete entry"
        onClose={() => setConfirm(false)} onConfirm={() => { update(actions.deleteEntry(entry.id)); toast('Entry deleted'); onClose(); }} />}
    </>
  );
}
