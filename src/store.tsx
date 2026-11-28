import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, LogEntry, Place, Task, Vehicle } from './types';
import { emptyState } from './types';
import { deleteFile, loadState, saveState } from './db';
import { homeTasksFor, vehicleTasksFor, estimateMiles } from './schedule';
import { monthKey, todayISO, uid } from './util';

type Updater = (s: AppState) => AppState;

interface Store {
  state: AppState;
  update: (fn: Updater) => void;
  toast: (msg: string) => void;
  toastMsg: string | null;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const saveTimer = useRef<number | undefined>(undefined);
  const loaded = useRef(false);

  useEffect(() => {
    loadState().then(s => {
      loaded.current = true;
      setState(s && s.version === 1 ? s : emptyState());
    });
  }, []);

  useEffect(() => {
    if (!state || !loaded.current) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => { saveState(state); }, 250);
  }, [state]);

  const update = useCallback((fn: Updater) => {
    setState(prev => (prev ? fn(prev) : prev));
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const value = useMemo(() => (state ? { state, update, toast, toastMsg } : null), [state, update, toast, toastMsg]);
  if (!value) return <div className="boot" aria-busy="true" />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/* ------------------------------------------------------------------ */
/* Actions: pure functions from state to state                          */
/* ------------------------------------------------------------------ */

export const actions = {
  setProfile: (name: string, units: 'mi' | 'km'): Updater => s => ({
    ...s,
    profile: { name, units, plan: s.profile?.plan ?? 'free', createdAt: s.profile?.createdAt ?? new Date().toISOString() },
  }),

  addPlace: (input: Omit<Place, 'id' | 'createdAt'>): Updater => s => {
    const place: Place = { ...input, id: uid(), createdAt: new Date().toISOString() };
    return { ...s, places: [...s.places, place], tasks: [...s.tasks, ...homeTasksFor(place, input.systems)] };
  },

  updatePlace: (id: string, patch: Partial<Place>): Updater => s => ({
    ...s,
    places: s.places.map(p => (p.id === id ? { ...p, ...patch } : p)),
  }),

  addVehicle: (input: Omit<Vehicle, 'id' | 'createdAt'>): Updater => s => {
    const v: Vehicle = { ...input, id: uid(), createdAt: new Date().toISOString() };
    return { ...s, vehicles: [...s.vehicles, v], tasks: [...s.tasks, ...vehicleTasksFor(v, s.profile?.units ?? 'mi')] };
  },

  updateVehicle: (id: string, patch: Partial<Vehicle>): Updater => s => ({
    ...s,
    vehicles: s.vehicles.map(v => (v.id === id ? { ...v, ...patch } : v)),
  }),

  setOdometer: (id: string, miles: number, date = todayISO()): Updater => s => ({
    ...s,
    vehicles: s.vehicles.map(v => (v.id === id ? { ...v, odometer: miles, odometerAt: date } : v)),
  }),

  deleteOwner: (id: string): Updater => s => {
    for (const e of s.entries) if (e.ownerId === id) e.attachments.forEach(a => deleteFile(a.id));
    return {
      ...s,
      places: s.places.filter(p => p.id !== id),
      vehicles: s.vehicles.filter(v => v.id !== id),
      tasks: s.tasks.filter(t => t.ownerId !== id),
      entries: s.entries.filter(e => e.ownerId !== id),
    };
  },

  addTask: (t: Omit<Task, 'id' | 'startAt' | 'source'>): Updater => s => {
    const v = s.vehicles.find(x => x.id === t.ownerId);
    const task: Task = {
      ...t,
      id: uid(),
      startAt: todayISO(),
      startMiles: v ? estimateMiles(v) : undefined,
      source: 'custom',
    };
    return { ...s, tasks: [...s.tasks, task] };
  },

  updateTask: (id: string, patch: Partial<Task>): Updater => s => ({
    ...s,
    tasks: s.tasks.map(t => (t.id === id ? { ...t, ...patch } : t)),
  }),

  deleteTask: (id: string): Updater => s => ({
    ...s,
    tasks: s.tasks.filter(t => t.id !== id),
    entries: s.entries.map(e => ({ ...e, taskIds: e.taskIds.filter(x => x !== id) })),
  }),

  saveEntry: (entry: LogEntry): Updater => s => {
    const exists = s.entries.some(e => e.id === entry.id);
    const entries = exists ? s.entries.map(e => (e.id === entry.id ? entry : e)) : [...s.entries, entry];
    let next: AppState = { ...s, entries };
    next = recomputeTasks(next);
    // Keep the odometer moving forward when a log has a newer reading.
    if (entry.ownerType === 'vehicle' && entry.odometer != null) {
      next = {
        ...next,
        vehicles: next.vehicles.map(v =>
          v.id === entry.ownerId && entry.odometer! >= v.odometer
            ? { ...v, odometer: entry.odometer!, odometerAt: entry.date >= v.odometerAt ? entry.date : v.odometerAt }
            : v),
      };
    }
    return next;
  },

  deleteEntry: (id: string): Updater => s => {
    const e = s.entries.find(x => x.id === id);
    e?.attachments.forEach(a => deleteFile(a.id));
    return recomputeTasks({ ...s, entries: s.entries.filter(x => x.id !== id) });
  },

  countScan: (): Updater => s => {
    const m = monthKey();
    const usage = s.usage.month === m ? { month: m, aiScans: s.usage.aiScans + 1 } : { month: m, aiScans: 1 };
    return { ...s, usage };
  },

  setPlan: (plan: 'free' | 'plus'): Updater => s => (s.profile ? { ...s, profile: { ...s.profile, plan } } : s),

  replaceAll: (next: AppState): Updater => () => next,
};

/** A task's "last done" always comes from the newest log entry that includes it. */
function recomputeTasks(s: AppState): AppState {
  const latest = new Map<string, LogEntry>();
  for (const e of s.entries) {
    for (const tid of e.taskIds) {
      const cur = latest.get(tid);
      if (!cur || e.date > cur.date || (e.date === cur.date && e.createdAt > cur.createdAt)) latest.set(tid, e);
    }
  }
  return {
    ...s,
    tasks: s.tasks.map(t => {
      const e = latest.get(t.id);
      if (!e) return t.lastDoneAt ? { ...t, lastDoneAt: undefined, lastDoneMiles: undefined } : t;
      return { ...t, lastDoneAt: e.date, lastDoneMiles: e.odometer ?? t.lastDoneMiles };
    }),
  };
}

export function ownerName(s: AppState, id: string): string {
  return s.places.find(p => p.id === id)?.name ?? s.vehicles.find(v => v.id === id)?.name ?? 'Removed item';
}

export function vehicleTitle(v: Vehicle): string {
  return [v.year, v.make, v.model].filter(Boolean).join(' ') || v.name;
}
