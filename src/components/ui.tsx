import React, { useEffect, useId, useRef } from 'react';
import type { Task } from '../types';
import type { Due } from '../schedule';
import { IconCheck, IconChevron, IconClose } from './Icons';
import { useStore } from '../store';
import { limits } from '../plan';
import { fmtDate, parseDate } from '../util';

/* Bottom sheet / dialog ------------------------------------------------ */

export function Sheet({ title, onClose, children, footer, wide }: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.sheet-x)');
    (first ?? ref.current)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('locked');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('locked');
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-labelledby={id} ref={ref} tabIndex={-1}>
        <header className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-btn sheet-x" onClick={onClose} aria-label="Close"><IconClose /></button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Confirm({ title, body, action, onConfirm, onClose }: {
  title: string; body: string; action: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn danger" onClick={() => { onConfirm(); onClose(); }}>{action}</button>
    </>}>
      <p className="lede">{body}</p>
    </Sheet>
  );
}

/* Form bits ------------------------------------------------------------ */

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className={'field' + (error ? ' has-error' : '')}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button key={o.key} type="button" role="radio" aria-checked={value === o.key}
          className={value === o.key ? 'on' : ''} onClick={() => onChange(o.key)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} className={'check' + (checked ? ' on' : '')} onClick={() => onChange(!checked)}>
      <span className="box" aria-hidden="true">{checked && <IconCheck size={16} />}</span>
      <span className="check-text"><span>{label}</span>{hint && <small>{hint}</small>}</span>
    </button>
  );
}

/* The service sticker -------------------------------------------------- */

export function Sticker({ task, due, owner, onOpen, onDone }: {
  task: Task; due: Due; owner: string; onOpen: () => void; onDone: () => void;
}) {
  const { state } = useStore();
  const units = state.profile?.units ?? 'mi';
  const big = due.by === 'miles' && due.dueMiles != null
    ? { value: due.dueMiles.toLocaleString(), unit: units }
    : due.dueDate
      ? { value: due.dueDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), unit: String(due.dueDate.getFullYear()) }
      : { value: '—', unit: '' };
  const other = due.by === 'miles' && due.dueDate
    ? `or ${due.dueDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : due.by === 'time' && due.dueMiles != null ? `or ${due.dueMiles.toLocaleString()} ${units}` : '';
  return (
    <article className={`sticker ${due.status}`}>
      <button className="sticker-main" onClick={onOpen} aria-label={`${task.name}, ${owner}. ${due.label}`}>
        <span className="sticker-band">Next service</span>
        <span className="sticker-task">{task.name}</span>
        <span className="sticker-owner">{owner}</span>
        <span className="sticker-due">
          <span className="sticker-big">{big.value}</span>
          <span className="sticker-unit">{big.unit}</span>
        </span>
        {other && <span className="sticker-other">{other}</span>}
        <span className="sticker-status"><StatusMark status={due.status} />{due.label}</span>
      </button>
      <button className="sticker-done" onClick={onDone}><IconCheck size={18} />Mark done</button>
    </article>
  );
}

export function StatusMark({ status }: { status: Due['status'] }) {
  // Shape as well as colour, so status never depends on colour alone.
  if (status === 'overdue') return <svg className="mark overdue" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1 11 10.5H1z" /></svg>;
  if (status === 'soon') return <svg className="mark soon" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" rx="1" /></svg>;
  return <svg className="mark ok" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" /></svg>;
}

/* A schedule row with a wear gauge ------------------------------------ */

export function TaskRow({ task, due, onOpen, sub }: { task: Task; due: Due; onOpen: () => void; sub?: string }) {
  const pct = Math.min(100, Math.round(due.progress * 100));
  return (
    <button className={`task-row ${due.status}`} onClick={onOpen}>
      <span className="task-top">
        <span className="task-name">{task.name}</span>
        <span className="task-label"><StatusMark status={due.status} />{due.label}</span>
      </span>
      <span className="gauge" aria-hidden="true"><span style={{ width: `${Math.max(pct, 2)}%` }} /></span>
      <span className="task-sub">{sub ?? (task.lastDoneAt ? `Last done ${fmtDate(parseDate(task.lastDoneAt))}` : 'No history yet, counting from when you added it')}</span>
    </button>
  );
}

export function RowLink({ title, sub, aside, onClick, icon }: {
  title: string; sub?: string; aside?: React.ReactNode; onClick: () => void; icon?: React.ReactNode;
}) {
  return (
    <button className="row-link" onClick={onClick}>
      {icon && <span className="row-icon">{icon}</span>}
      <span className="row-text"><span className="row-title">{title}</span>{sub && <span className="row-sub">{sub}</span>}</span>
      {aside && <span className="row-aside">{aside}</span>}
      <IconChevron size={18} className="row-chev" />
    </button>
  );
}

/* Name patch, like the one stitched on a work shirt -------------------- */

export function NamePatch({ name, onClick }: { name: string; onClick?: () => void }) {
  return (
    <button className="patch" onClick={onClick} aria-label={`Profile: ${name}`}>
      <span>{name.split(/\s+/)[0].slice(0, 10) || 'You'}</span>
    </button>
  );
}

/* Ad space (free plan) -------------------------------------------------- */

export function AdSlot() {
  const { state } = useStore();
  if (!limits(state).showAds) return null;
  return (
    <aside className="ad" aria-label="Advertisement">
      <span className="ad-tag">Ad</span>
      <p>Ads keep Logger free. This space will show offers from local shops and home services.</p>
    </aside>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}
