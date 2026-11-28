import React, { useEffect, useRef, useState } from 'react';
import type { AppState } from '../types';
import { actions, useStore } from '../store';
import { AppBar } from '../nav';
import { PLANS, limits, scansLeft } from '../plan';
import { clearAll, getFile, persistent, putFile } from '../db';
import { blobToDataURL, dataURLToBlob, todayISO } from '../util';
import { reportHTML } from '../report';
import { canInstall, inClaudePreview, onInstallChange, printHTML, promptInstall, saveFile } from '../platform';
import { Confirm, Field, Segmented } from '../components/ui';
import { IconDownload, IconFile } from '../components/Icons';

interface Backup { app: 'logger'; exportedAt: string; state: AppState; files: Record<string, string> }

export function More() {
  const { state, update, toast } = useStore();
  const p = state.profile!;
  const [name, setName] = useState(p?.name ?? '');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<Backup | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [installable, setInstallable] = useState(canInstall());
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = inClaudePreview();
  useEffect(() => onInstallChange(() => setInstallable(canInstall())), []);

  const plan = limits(state);

  const exportBackup = async () => {
    const files: Record<string, string> = {};
    for (const e of state.entries) for (const a of e.attachments) {
      const b = await getFile(a.id);
      if (b) files[a.id] = await blobToDataURL(b);
    }
    const data: Backup = { app: 'logger', exportedAt: new Date().toISOString(), state, files };
    const ok = await saveFile(`logger-backup-${todayISO()}.json`, JSON.stringify(data), 'application/json');
    toast(ok ? 'Backup saved' : 'Backup was not saved');
  };

  const readImport = async (f: File | undefined) => {
    setImportErr(null);
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as Backup;
      if (data?.app !== 'logger' || data.state?.version !== 1) throw new Error();
      setPendingImport(data);
    } catch {
      setImportErr('That file is not a Logger backup.');
    }
  };

  const doImport = async (data: Backup) => {
    await clearAll();
    for (const [id, url] of Object.entries(data.files ?? {})) await putFile(id, await dataURLToBlob(url));
    update(actions.replaceAll({ ...data.state, onboarded: true }));
    toast('Backup restored');
  };

  const report = async () => {
    const html = reportHTML(state);
    if (!preview && printHTML(html)) return;
    const ok = await saveFile(`maintenance-history-${todayISO()}.html`, html, 'text/html');
    toast(ok ? 'Report saved' : 'Report was not saved');
  };

  return (
    <div className="screen">
      <AppBar title="Settings" />
      <div className="page settings">
        <section className="block">
          <h2 className="block-title">Profile</h2>
          <div className="form">
            <Field label="Name">
              <input value={name} onChange={e => setName(e.target.value)} onBlur={() => name.trim() && update(actions.setProfile(name.trim(), p.units))} />
            </Field>
            <Field label="Distance" hint="Changing this relabels numbers; it does not convert existing readings.">
              <Segmented label="Distance" value={p.units} onChange={u => update(actions.setProfile(p.name, u))}
                options={[{ key: 'mi', label: 'Miles' }, { key: 'km', label: 'Kilometers' }]} />
            </Field>
          </div>
        </section>

        <section className="block">
          <h2 className="block-title">Plan</h2>
          <div className="plan">
            <p><strong>{plan.label}</strong>, with ads</p>
            <ul>
              <li>Unlimited homes, vehicles and logbook entries</li>
              <li>{PLANS.free.aiScansPerMonth} AI receipt scans a month ({scansLeft(state)} left this month)</li>
              <li>Ads appear on the Today, Home and Garage lists, never on your records</li>
            </ul>
            <p className="muted">A paid plan without ads is planned for later.</p>
          </div>
        </section>

        <section className="block">
          <h2 className="block-title">Your records</h2>
          <div className="stack-btns">
            <button className="btn secondary" onClick={report}><IconFile size={20} />{preview ? 'Download history report' : 'Print or save history report'}</button>
            <p className="field-hint">A clean record of every service, useful when you sell a car or a house.</p>
            <button className="btn secondary" onClick={exportBackup}><IconDownload size={20} />Export backup</button>
            <button className="btn secondary" onClick={() => fileRef.current?.click()}>Restore from backup</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => { readImport(e.target.files?.[0]); e.target.value = ''; }} />
            {importErr && <p className="field-error" role="alert">{importErr}</p>}
          </div>
          <p className="fine">{persistent
            ? 'Everything is saved on this device only. Export a backup now and then, and before switching phones.'
            : 'This browser is not letting Logger save data, so changes will be lost when you close it. Export a backup to keep your records.'}</p>
        </section>

        {installable && (
          <section className="block">
            <h2 className="block-title">Install</h2>
            <p className="muted">Add Logger to your home screen so it opens like a regular app and works offline.</p>
            <button className="btn primary" onClick={() => promptInstall()}>Install Logger</button>
          </section>
        )}

        <section className="block">
          <h2 className="block-title">About</h2>
          <p className="fine">Vehicle and home schedules are general guidance based on common recommendations. Your owner's manual, installer or local codes come first. VIN lookups and recalls come from NHTSA's public data.</p>
          <button className="btn ghost small danger-text" onClick={() => setConfirmReset(true)}>Erase all data on this device</button>
        </section>
      </div>

      {confirmReset && <Confirm title="Erase everything?" body="Your homes, vehicles, schedules, logbook and attachments will be deleted from this device. This can't be undone." action="Erase all data"
        onClose={() => setConfirmReset(false)} onConfirm={async () => { await clearAll(); update(() => ({ version: 1, profile: null, places: [], vehicles: [], tasks: [], entries: [], usage: { month: '', aiScans: 0 } })); window.location.hash = 'today'; }} />}
      {pendingImport && <Confirm title="Restore this backup?" body={`This replaces everything on this device with the backup from ${new Date(pendingImport.exportedAt).toLocaleDateString()}.`} action="Restore backup"
        onClose={() => setPendingImport(null)} onConfirm={() => doImport(pendingImport)} />}
    </div>
  );
}
