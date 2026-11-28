import React, { useEffect, useMemo, useState } from 'react';
import type { AttachmentMeta, LogEntry, Task } from '../types';
import { actions, useStore } from '../store';
import { computeDue, estimateMiles } from '../schedule';
import { putFile, deleteFile, getFile } from '../db';
import { readReceipt, useAI } from '../ai';
import { scansLeft, limits } from '../plan';
import { fmtBytes, shrinkImage, todayISO, uid } from '../util';
import { Check, Field, Sheet } from './ui';
import { IconCamera, IconClose, IconFile, IconSpark } from './Icons';

interface Pending { meta: AttachmentMeta; blob?: Blob; url?: string; isNew: boolean }

export function quickDoneEntry(task: Task, odometer?: number): LogEntry {
  return {
    id: uid(),
    ownerId: task.ownerId,
    ownerType: task.ownerType,
    date: todayISO(),
    odometer,
    title: task.name,
    taskIds: [task.id],
    attachments: [],
    createdAt: new Date().toISOString(),
  };
}

export function LogSheet({ ownerId: initialOwner, taskIds: initialTasks, entry, onClose }: {
  ownerId?: string; taskIds?: string[]; entry?: LogEntry; onClose: () => void;
}) {
  const { state, update, toast } = useStore();
  const ai = useAI();
  const units = state.profile?.units ?? 'mi';
  const owners = [...state.places.map(p => ({ id: p.id, name: p.name, type: 'place' as const })),
    ...state.vehicles.map(v => ({ id: v.id, name: v.name, type: 'vehicle' as const }))];

  const [ownerId, setOwnerId] = useState(entry?.ownerId ?? initialOwner ?? owners[0]?.id ?? '');
  const vehicle = state.vehicles.find(v => v.id === ownerId);
  const ownerTasks = useMemo(() => state.tasks.filter(t => t.ownerId === ownerId), [state.tasks, ownerId]);

  const [date, setDate] = useState(entry?.date ?? todayISO());
  const [odo, setOdo] = useState<string>(entry?.odometer != null ? String(entry.odometer) : vehicle ? String(estimateMiles(vehicle)) : '');
  const [picked, setPicked] = useState<Set<string>>(new Set(entry?.taskIds ?? initialTasks ?? []));
  const [title, setTitle] = useState(entry?.title ?? '');
  const [titleTouched, setTitleTouched] = useState(!!entry);
  const [vendor, setVendor] = useState(entry?.vendor ?? '');
  const [cost, setCost] = useState(entry?.cost != null ? String(entry.cost) : '');
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [summary, setSummary] = useState(entry?.summary ?? '');
  const [files, setFiles] = useState<Pending[]>((entry?.attachments ?? []).map(meta => ({ meta, isNew: false })));
  const [removed, setRemoved] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Load thumbnails for existing attachments.
  useEffect(() => {
    let live = true;
    files.forEach(async (f, i) => {
      if (f.url || f.isNew) return;
      const blob = await getFile(f.meta.id);
      if (blob && live) setFiles(prev => prev.map((p, j) => (j === i ? { ...p, blob, url: URL.createObjectURL(blob) } : p)));
    });
    return () => { live = false; };
  }, []);

  // When the item changes, reset the odometer guess and picked tasks.
  const changeOwner = (id: string) => {
    setOwnerId(id);
    setPicked(new Set());
    const v = state.vehicles.find(x => x.id === id);
    setOdo(v ? String(estimateMiles(v)) : '');
  };

  const autoTitle = [...picked].map(id => ownerTasks.find(t => t.id === id)?.name).filter(Boolean).join(', ');
  const shownTitle = titleTouched ? title : autoTitle;

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    const added: Pending[] = [];
    for (const f of Array.from(list)) {
      const blob = await shrinkImage(f);
      const meta: AttachmentMeta = { id: uid(), name: f.name || 'Photo', type: blob.type || f.type, size: blob.size };
      added.push({ meta, blob, url: URL.createObjectURL(blob), isNew: true });
    }
    setFiles(prev => [...prev, ...added]);
  };

  const removeFile = (id: string) => {
    const f = files.find(x => x.meta.id === id);
    if (f && !f.isNew) setRemoved(r => [...r, id]);
    setFiles(prev => prev.filter(x => x.meta.id !== id));
  };

  const firstImage = files.find(f => f.meta.type.startsWith('image/') && f.blob);
  const left = scansLeft(state);

  const runRead = async () => {
    if (!ai || !firstImage?.blob) return;
    if (left <= 0) { setAiError(`You've used this month's ${limits(state).aiScansPerMonth} free scans. You can still fill in the details yourself.`); return; }
    setReading(true);
    setAiError(null);
    try {
      const r = await readReceipt(ai, firstImage.blob, ownerTasks, !!vehicle);
      update(actions.countScan());
      if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) setDate(r.date);
      if (r.vendor) setVendor(r.vendor);
      if (vehicle && r.odometer) setOdo(String(Math.round(r.odometer)));
      if (r.total != null) setCost(String(r.total));
      if (r.summary) setSummary(r.summary);
      if (r.items?.length && !notes) setNotes(r.items.join('\n'));
      const matched = ownerTasks.filter(t => r.matches?.includes(t.name)).map(t => t.id);
      if (matched.length) setPicked(new Set([...picked, ...matched]));
      if (r.title) { setTitle(r.title); setTitleTouched(true); }
      toast('Receipt read. Check the details before saving.');
    } catch (e: any) {
      setAiError(e?.code === 'rate_limited' ? 'Too many requests right now. Try again in a minute.' : e?.message || 'Could not read that receipt.');
    } finally {
      setReading(false);
    }
  };

  const save = async () => {
    if (!ownerId) { setError('Pick what this service was for.'); return; }
    const finalTitle = shownTitle.trim() || (summary ? summary.split('.')[0].slice(0, 60) : '');
    if (!finalTitle) { setError('Add a short title or pick at least one item from the schedule.'); return; }
    const owner = owners.find(o => o.id === ownerId)!;
    for (const f of files) if (f.isNew && f.blob) await putFile(f.meta.id, f.blob);
    for (const id of removed) await deleteFile(id);
    const odometer = vehicle && odo.trim() ? Math.round(Number(odo.replace(/[^\d.]/g, ''))) : undefined;
    const costNum = cost.trim() ? Number(cost.replace(/[^\d.]/g, '')) : undefined;
    const next: LogEntry = {
      id: entry?.id ?? uid(),
      ownerId,
      ownerType: owner.type,
      date,
      odometer: odometer && !isNaN(odometer) ? odometer : undefined,
      title: finalTitle,
      taskIds: [...picked].filter(id => ownerTasks.some(t => t.id === id)),
      vendor: vendor.trim() || undefined,
      cost: costNum != null && !isNaN(costNum) ? costNum : undefined,
      notes: notes.trim() || undefined,
      summary: summary.trim() || undefined,
      attachments: files.map(f => f.meta),
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    };
    update(actions.saveEntry(next));
    toast(entry ? 'Changes saved' : 'Saved to logbook');
    onClose();
  };

  if (!owners.length) {
    return (
      <Sheet title="Log a service" onClose={onClose}>
        <p className="lede">Add your home or a vehicle first, then you can log work done on it.</p>
      </Sheet>
    );
  }

  // Show the items most likely being logged (soonest due, plus anything checked); the rest on request.
  const ranked = ownerTasks
    .map(t => ({ t, p: computeDue(t, vehicle, units).progress }))
    .sort((a, b) => b.p - a.p)
    .map(x => x.t);
  const SHORT = 6;
  const visible = showAll ? ownerTasks : ranked.filter((t, i) => i < SHORT || picked.has(t.id));
  const groups = showAll
    ? visible.reduce<Record<string, Task[]>>((m, t) => ((m[t.group] ??= []).push(t), m), {})
    : { 'Due soonest': visible };

  return (
    <Sheet title={entry ? 'Edit service' : 'Log a service'} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={save}>{entry ? 'Save changes' : 'Save to logbook'}</button>
    </>}>
      <div className="form">
        <Field label="What was serviced">
          <select value={ownerId} onChange={e => changeOwner(e.target.value)} disabled={!!entry}>
            {state.places.length > 0 && <optgroup label="Home">{state.places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
            {state.vehicles.length > 0 && <optgroup label="Garage">{state.vehicles.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>}
          </select>
        </Field>

        <section className="receipt">
          <div className="receipt-head">
            <h3>Receipt or invoice</h3>
            <p>Keep the original with this entry.{ai?.images ? ' Logger can read a photo and fill in the details.' : ''}</p>
          </div>
          {files.length > 0 && (
            <ul className="thumbs">
              {files.map(f => (
                <li key={f.meta.id}>
                  {f.meta.type.startsWith('image/') && f.url
                    ? <img src={f.url} alt={f.meta.name} />
                    : <span className="thumb-file"><IconFile /><small>{f.meta.type.includes('pdf') ? 'PDF' : 'File'}</small></span>}
                  <span className="thumb-meta">{fmtBytes(f.meta.size)}</span>
                  <button className="thumb-x" onClick={() => removeFile(f.meta.id)} aria-label={`Remove ${f.meta.name}`}><IconClose size={16} /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="btn-row">
            <label className="btn secondary file-btn">
              <IconCamera size={20} />Take photo
              <input type="file" accept="image/*" capture="environment" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
            </label>
            <label className="btn secondary file-btn">
              <IconFile size={20} />Add file
              <input type="file" accept="image/*,application/pdf" multiple onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
            </label>
          </div>
          {ai?.images && firstImage && (
            <div className="ai-read">
              <button className="btn ai" onClick={runRead} disabled={reading} aria-busy={reading}>
                <IconSpark size={20} />{reading ? 'Reading receipt…' : 'Read receipt with AI'}
              </button>
              <span className="field-hint">{left} of {limits(state).aiScansPerMonth} free scans left this month</span>
            </div>
          )}
          {aiError && <p className="field-error" role="alert">{aiError}</p>}
        </section>

        {ownerTasks.length > 0 && (
          <fieldset className="picks">
            <legend>Schedule items this covers</legend>
            <p className="field-hint">Checking an item resets its next due date.</p>
            {Object.entries(groups).map(([g, ts]) => (
              <div key={g} className="pick-group">
                <h4>{g}</h4>
                {ts.map(t => (
                  <Check key={t.id} label={t.name} checked={picked.has(t.id)}
                    onChange={on => { const n = new Set(picked); on ? n.add(t.id) : n.delete(t.id); setPicked(n); }} />
                ))}
              </div>
            ))}
            {ownerTasks.length > SHORT && (
              <button type="button" className="btn ghost small" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show fewer' : `Show all ${ownerTasks.length} items`}
              </button>
            )}
          </fieldset>
        )}

        <Field label="Title" hint={!titleTouched && autoTitle ? 'Filled in from the items you checked' : undefined}>
          <input value={shownTitle} onChange={e => { setTitle(e.target.value); setTitleTouched(true); }} placeholder="Oil change, new furnace filter…" />
        </Field>

        <div className="two">
          <Field label="Date">
            <input type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} />
          </Field>
          {vehicle ? (
            <Field label={`Odometer (${units})`}>
              <input inputMode="numeric" value={odo} onChange={e => setOdo(e.target.value)} />
            </Field>
          ) : (
            <Field label="Cost">
              <input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder="$0" />
            </Field>
          )}
        </div>
        <div className="two">
          <Field label="Shop or who did it">
            <input value={vendor} onChange={e => setVendor(e.target.value)} placeholder="Me, or a shop name" />
          </Field>
          {vehicle && (
            <Field label="Cost">
              <input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder="$0" />
            </Field>
          )}
        </div>
        <Field label="Notes">
          <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Parts used, what the shop recommended, anything to remember" />
        </Field>
        {summary && (
          <Field label="Receipt summary" hint="Written by AI from the receipt. Edit if anything is off.">
            <textarea rows={3} value={summary} onChange={e => setSummary(e.target.value)} />
          </Field>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}
