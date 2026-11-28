import React, { useState } from 'react';
import type { Climate, FuelType, Place, Usage, Vehicle } from '../types';
import { CLIMATES, FUELS, HOME_SYSTEMS } from '../schedule';
import { cleanVin, decodeVin, vinProblem } from '../vin';
import { inClaudePreview } from '../platform';
import { todayISO } from '../util';
import { Check, Field, Segmented } from './ui';

export type PlaceInput = Omit<Place, 'id' | 'createdAt'>;

export function PlaceForm({ initial, onSubmit, submitLabel, secondary }: {
  initial?: Place; onSubmit: (p: PlaceInput) => void; submitLabel: string; secondary?: React.ReactNode;
}) {
  const [name, setName] = useState(initial?.name ?? 'Home');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [year, setYear] = useState(initial?.yearBuilt ? String(initial.yearBuilt) : '');
  const [climate, setClimate] = useState<Climate>(initial?.climate ?? 'mixed');
  const [systems, setSystems] = useState<Set<string>>(new Set(initial?.systems ?? HOME_SYSTEMS.filter(s => s.defaultOn).map(s => s.key)));
  const [err, setErr] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const y = year ? Number(year) : undefined;
    if (!name.trim()) return setErr('Give your home a name, like "Home" or "Lake house".');
    if (y && (y < 1700 || y > new Date().getFullYear() + 1)) return setErr('Check the year built.');
    onSubmit({ name: name.trim(), address: address.trim() || undefined, yearBuilt: y, climate, systems: [...systems] });
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="two">
        <Field label="Name"><input value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></Field>
        <Field label="Year built" hint="Optional"><input inputMode="numeric" value={year} onChange={e => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="1998" /></Field>
      </div>
      <Field label="Address" hint="Optional. Stays on this device."><input value={address} onChange={e => setAddress(e.target.value)} autoComplete="street-address" /></Field>

      <fieldset className="choice-grid">
        <legend>Climate</legend>
        <p className="field-hint">Adjusts seasonal jobs, like winterizing faucets in cold places.</p>
        {CLIMATES.map(c => (
          <button type="button" key={c.key} className={'choice' + (climate === c.key ? ' on' : '')} aria-pressed={climate === c.key} onClick={() => setClimate(c.key)}>
            <span>{c.label}</span><small>{c.hint}</small>
          </button>
        ))}
      </fieldset>

      <fieldset className="picks">
        <legend>What your home has</legend>
        <p className="field-hint">Each one adds its standard upkeep to your schedule. You can change intervals later.</p>
        <div className="check-grid">
          {HOME_SYSTEMS.map(s => (
            <Check key={s.key} label={s.label} hint={s.hint} checked={systems.has(s.key)}
              onChange={on => { const n = new Set(systems); on ? n.add(s.key) : n.delete(s.key); setSystems(n); }} />
          ))}
        </div>
      </fieldset>
      {err && <p className="field-error" role="alert">{err}</p>}
      <div className="form-actions">
        {secondary}
        <button className="btn primary" type="submit">{submitLabel}</button>
      </div>
    </form>
  );
}

export type VehicleInput = Omit<Vehicle, 'id' | 'createdAt'>;

export function VehicleForm({ initial, units, onSubmit, submitLabel, secondary }: {
  initial?: Vehicle; units: string; onSubmit: (v: VehicleInput) => void; submitLabel: string; secondary?: React.ReactNode;
}) {
  const [vin, setVin] = useState(initial?.vin ?? '');
  const [vinErr, setVinErr] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const [year, setYear] = useState(initial?.year ? String(initial.year) : '');
  const [make, setMake] = useState(initial?.make ?? '');
  const [model, setModel] = useState(initial?.model ?? '');
  const [trim, setTrim] = useState(initial?.trim ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [fuel, setFuel] = useState<FuelType>(initial?.fuel ?? 'gas');
  const [usage, setUsage] = useState<Usage>(initial?.usage ?? 'normal');
  const [odo, setOdo] = useState(initial ? String(initial.odometer) : '');
  const [perYear, setPerYear] = useState(String(initial?.milesPerYear ?? (units === 'km' ? 19000 : 12000)));
  const [err, setErr] = useState<string | null>(null);
  const preview = inClaudePreview();

  const lookup = async () => {
    const problem = vinProblem(vin);
    setVinErr(problem);
    setFound(null);
    if (problem) return;
    setLooking(true);
    try {
      const d = await decodeVin(vin);
      if (d.year) setYear(String(d.year));
      if (d.make) setMake(d.make);
      if (d.model) setModel(d.model);
      if (d.trim) setTrim(d.trim);
      if (d.fuel) setFuel(d.fuel);
      setFound([d.year, d.make, d.model, d.trim].filter(Boolean).join(' '));
    } catch {
      setVinErr("Couldn't reach the VIN lookup. Enter the year, make and model below.");
    } finally {
      setLooking(false);
    }
  };

  const autoName = [make, model].filter(Boolean).join(' ');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const miles = Number(odo.replace(/[^\d]/g, ''));
    const y = year ? Number(year) : undefined;
    if (!make.trim() && !name.trim()) return setErr('Enter at least the make, or give the vehicle a nickname.');
    if (!odo.trim() || isNaN(miles)) return setErr(`Enter the current odometer reading in ${units}.`);
    if (y && (y < 1900 || y > new Date().getFullYear() + 2)) return setErr('Check the model year.');
    const vinClean = cleanVin(vin);
    onSubmit({
      name: name.trim() || autoName || 'My vehicle',
      year: y, make: make.trim() || undefined, model: model.trim() || undefined, trim: trim.trim() || undefined,
      vin: vinClean || undefined,
      fuel, usage,
      odometer: miles,
      odometerAt: initial && miles === initial.odometer ? initial.odometerAt : todayISO(),
      milesPerYear: Math.max(0, Number(perYear.replace(/[^\d]/g, '')) || 0),
    });
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field label="VIN" error={vinErr} hint={found ? `Found: ${found}` : preview ? 'VIN lookup runs in the installed app. Enter the details below here.' : 'On the driver-side dashboard or door jamb. Optional.'}>
        <div className="inline">
          <input value={vin} onChange={e => { setVin(e.target.value.toUpperCase()); setVinErr(null); }} maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="17 characters" />
          {!preview && <button type="button" className="btn secondary" onClick={lookup} disabled={looking || !vin.trim()}>{looking ? 'Looking…' : 'Look up'}</button>}
        </div>
      </Field>
      <div className="three">
        <Field label="Year"><input inputMode="numeric" value={year} onChange={e => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="2019" /></Field>
        <Field label="Make"><input value={make} onChange={e => setMake(e.target.value)} placeholder="Honda" /></Field>
        <Field label="Model"><input value={model} onChange={e => setModel(e.target.value)} placeholder="CR-V" /></Field>
      </div>
      <Field label="Nickname" hint="What you call it at home"><input value={name} onChange={e => setName(e.target.value)} placeholder={autoName || 'Family car'} /></Field>
      <Field label="Fuel"><Segmented label="Fuel" value={fuel} options={FUELS} onChange={setFuel} /></Field>
      <div className="two">
        <Field label={`Odometer now (${units})`}><input inputMode="numeric" value={odo} onChange={e => setOdo(e.target.value)} placeholder="48,200" /></Field>
        <Field label={`About how many ${units} a year`} hint="Used to estimate mileage between updates"><input inputMode="numeric" value={perYear} onChange={e => setPerYear(e.target.value)} /></Field>
      </div>
      <Field label="How it's driven" hint={usage === 'severe' ? 'Shorter intervals for oil, filters and fluids.' : 'Standard intervals.'}>
        <Segmented label="How it's driven" value={usage} onChange={setUsage} options={[
          { key: 'normal', label: 'Normal' },
          { key: 'severe', label: 'Hard use' },
        ]} />
      </Field>
      {usage === 'severe' && <p className="field-hint">Hard use means lots of short trips, towing, stop-and-go traffic, dusty roads, or extreme heat or cold.</p>}
      {initial && <p className="field-hint">Changing fuel or driving style doesn't rewrite the schedule. Adjust items one at a time.</p>}
      {err && <p className="field-error" role="alert">{err}</p>}
      <div className="form-actions">
        {secondary}
        <button className="btn primary" type="submit">{submitLabel}</button>
      </div>
    </form>
  );
}
