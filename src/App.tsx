import React, { useEffect, useMemo, useState } from 'react';
import { actions, useStore } from './store';
import { NavCtx, type Nav, type SheetState, type Tab, hashFor, parseHash } from './nav';
import { Onboarding } from './screens/Onboarding';
import { Today } from './screens/Today';
import { OwnerDetail, OwnerList } from './screens/Owners';
import { Logbook } from './screens/Logbook';
import { More } from './screens/More';
import { LogSheet } from './components/LogSheet';
import { AddTaskSheet, EntrySheet, TaskSheet } from './components/TaskSheet';
import { PlaceForm, VehicleForm } from './components/Forms';
import { Field, Sheet } from './components/ui';
import { IconBook, IconCar, IconHome, IconMore, IconToday, IconWrench } from './components/Icons';
import { homeTasksFor, estimateMiles } from './schedule';
import { fmtNum, todayISO } from './util';

const TABS: { key: Tab; label: string; Icon: (p: { size?: number }) => React.ReactElement }[] = [
  { key: 'today', label: 'Today', Icon: IconToday },
  { key: 'home', label: 'Home', Icon: IconHome },
  { key: 'garage', label: 'Garage', Icon: IconCar },
  { key: 'logbook', label: 'Logbook', Icon: IconBook },
  { key: 'more', label: 'Settings', Icon: IconMore },
];

export function App() {
  const { state, toastMsg } = useStore();
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  const [sheet, setSheet] = useState<SheetState | null>(null);

  useEffect(() => {
    const on = () => { setRoute(parseHash(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const nav: Nav = useMemo(() => ({
    tab: route.tab,
    detailId: route.detailId,
    go: (tab, detailId) => {
      const h = hashFor(tab, detailId);
      if (window.location.hash === h) setRoute(parseHash(h));
      else window.location.hash = h.slice(1);
    },
    open: s => setSheet(s),
    close: () => setSheet(null),
  }), [route]);

  if (!state.profile || !state.onboarded) return <Onboarding />;

  const screen = route.detailId && (route.tab === 'home' || route.tab === 'garage')
    ? <OwnerDetail id={route.detailId} kind={route.tab} key={route.detailId} />
    : route.tab === 'home' ? <OwnerList kind="home" />
      : route.tab === 'garage' ? <OwnerList kind="garage" />
        : route.tab === 'logbook' ? <Logbook />
          : route.tab === 'more' ? <More />
            : <Today />;

  const logDefaults = route.detailId ? { ownerId: route.detailId } : {};

  return (
    <NavCtx.Provider value={nav}>
      <div className="app">
        <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
        <nav className="tabs" aria-label="Main">
          <div className="brand" aria-hidden="true"><span className="brand-mark" />Logger</div>
          {TABS.map(({ key, label, Icon }) => (
            <a key={key} href={`#${key}`} className={'tab' + (route.tab === key ? ' on' : '')} aria-current={route.tab === key ? 'page' : undefined}>
              <Icon size={22} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <main id="main" tabIndex={-1}>{screen}</main>
        {route.tab !== 'more' && (
          <button className="fab" onClick={() => setSheet({ kind: 'log', ...logDefaults })}>
            <IconWrench size={22} /><span>Log service</span>
          </button>
        )}
        <Sheets sheet={sheet} setSheet={setSheet} />
        <div className={'toast' + (toastMsg ? ' show' : '')} role="status" aria-live="polite">{toastMsg}</div>
      </div>
    </NavCtx.Provider>
  );
}

function Sheets({ sheet, setSheet }: { sheet: SheetState | null; setSheet: (s: SheetState | null) => void }) {
  const { state, update, toast } = useStore();
  if (!sheet) return null;
  const close = () => setSheet(null);
  const units = state.profile?.units ?? 'mi';

  switch (sheet.kind) {
    case 'log':
      return <LogSheet ownerId={sheet.ownerId} taskIds={sheet.taskIds} entry={sheet.entry} onClose={close} />;
    case 'task':
      return <TaskSheet taskId={sheet.id} onClose={close}
        onLog={(ownerId, taskIds) => setSheet({ kind: 'log', ownerId, taskIds })}
        onOpenEntry={id => setSheet({ kind: 'entry', id })} />;
    case 'entry':
      return <EntrySheet entryId={sheet.id} onClose={close} onEdit={entry => setSheet({ kind: 'log', entry })} />;
    case 'addTask':
      return <AddTaskSheet ownerId={sheet.ownerId} onClose={close} />;
    case 'addPlace':
      return (
        <Sheet title="Add a home" onClose={close} wide>
          <PlaceForm submitLabel="Add home" onSubmit={p => {
            update(actions.addPlace(p));
            toast(`${p.name} added`);
            close();
            window.location.hash = 'home';
          }} />
        </Sheet>
      );
    case 'addVehicle':
      return (
        <Sheet title="Add a vehicle" onClose={close} wide>
          <VehicleForm units={units} submitLabel="Add vehicle" onSubmit={v => {
            update(actions.addVehicle(v));
            toast(`${v.name} added`);
            close();
            window.location.hash = 'garage';
          }} />
        </Sheet>
      );
    case 'editOwner': {
      const place = state.places.find(p => p.id === sheet.id);
      const vehicle = state.vehicles.find(v => v.id === sheet.id);
      if (place) return (
        <Sheet title={`Edit ${place.name}`} onClose={close} wide>
          <PlaceForm initial={place} submitLabel="Save changes" onSubmit={p => {
            const added = p.systems.filter(k => !place.systems.includes(k));
            update(s => {
              const next = actions.updatePlace(place.id, p)(s);
              const updated = next.places.find(x => x.id === place.id)!;
              return { ...next, tasks: [...next.tasks, ...homeTasksFor(updated, added, false)] };
            });
            toast('Changes saved');
            close();
          }} />
        </Sheet>
      );
      if (vehicle) return (
        <Sheet title={`Edit ${vehicle.name}`} onClose={close} wide>
          <VehicleForm initial={vehicle} units={units} submitLabel="Save changes" onSubmit={v => {
            update(actions.updateVehicle(vehicle.id, v));
            toast('Changes saved');
            close();
          }} />
        </Sheet>
      );
      return null;
    }
    case 'odometer':
      return <OdometerSheet id={sheet.id} onClose={close} />;
  }
}

function OdometerSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const v = state.vehicles.find(x => x.id === id);
  const units = state.profile?.units ?? 'mi';
  const [val, setVal] = useState(v ? String(estimateMiles(v)) : '');
  const [err, setErr] = useState<string | null>(null);
  if (!v) return null;
  const save = () => {
    const n = Math.round(Number(val.replace(/[^\d]/g, '')));
    if (!val.trim() || isNaN(n)) return setErr('Enter the number on the odometer.');
    if (n < v.odometer) return setErr(`That's lower than the last reading (${fmtNum(v.odometer)} ${units}).`);
    update(actions.setOdometer(id, n, todayISO()));
    toast('Mileage updated');
    onClose();
  };
  return (
    <Sheet title="Update mileage" onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={save}>Save mileage</button>
    </>}>
      <div className="form">
        <Field label={`${v.name} odometer (${units})`} error={err} hint="Read it off the dashboard. Logger estimates between updates.">
          <input inputMode="numeric" value={val} onChange={e => { setVal(e.target.value); setErr(null); }} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
        </Field>
      </div>
    </Sheet>
  );
}
