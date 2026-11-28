import React, { useState } from 'react';
import { actions, useStore } from '../store';
import { PlaceForm, VehicleForm } from '../components/Forms';
import { Field, Segmented } from '../components/ui';
import { sampleState } from '../sample';
import { IconCheck } from '../components/Icons';

type Step = 'welcome' | 'home' | 'vehicle' | 'more';

export function Onboarding() {
  const { state, update } = useStore();
  const [step, setStep] = useState<Step>(state.profile ? 'home' : 'welcome');
  const [name, setName] = useState(state.profile?.name ?? '');
  const [units, setUnits] = useState<'mi' | 'km'>(state.profile?.units ?? 'mi');
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<string[]>([]);

  const finish = () => { window.location.hash = 'today'; update(s => ({ ...s, onboarded: true })); };

  return (
    <div className="onboard">
      <div className="onboard-band" aria-hidden="true">
        <Steps step={step} />
      </div>
      <main className="onboard-card">
        {step === 'welcome' && (
          <form className="form" onSubmit={e => {
            e.preventDefault();
            if (!name.trim()) return setErr('Enter your first name.');
            update(actions.setProfile(name.trim(), units));
            setStep('home');
          }}>
            <h1 className="hero-title">Logger</h1>
            <p className="lede">One logbook for your home and your vehicles. Logger builds a starting schedule, reminds you what's due, and keeps every receipt in one place.</p>
            <Field label="Your first name" error={err}>
              <input value={name} onChange={e => { setName(e.target.value); setErr(null); }} autoComplete="given-name" autoFocus />
            </Field>
            <Field label="Distance">
              <Segmented label="Distance" value={units} onChange={setUnits} options={[{ key: 'mi', label: 'Miles' }, { key: 'km', label: 'Kilometers' }]} />
            </Field>
            <p className="field-hint">Your data stays on this device. Sign-in and sync across devices come later.</p>
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => { update(actions.replaceAll(sampleState(name.trim() || 'Sam'))); window.location.hash = 'today'; }}>Explore sample data</button>
              <button className="btn primary" type="submit">Get started</button>
            </div>
          </form>
        )}

        {step === 'home' && (
          <>
            <h1 className="step-title">Add your home</h1>
            <p className="lede">Tell Logger what your home has, and it lays out the usual upkeep for each part.</p>
            <PlaceForm submitLabel="Add home" onSubmit={p => { update(actions.addPlace(p)); setStep('vehicle'); }}
              secondary={<button type="button" className="btn ghost" onClick={() => setStep('vehicle')}>Skip for now</button>} />
          </>
        )}

        {step === 'vehicle' && (
          <>
            <h1 className="step-title">Add a vehicle</h1>
            <p className="lede">Enter the VIN or the year, make and model. Logger starts it on a standard schedule you can adjust.</p>
            <VehicleForm units={units} submitLabel="Add vehicle" onSubmit={v => { update(actions.addVehicle(v)); setAdded(a => [...a, v.name]); setStep('more'); }}
              secondary={<button type="button" className="btn ghost" onClick={finish}>Skip for now</button>} />
          </>
        )}

        {step === 'more' && (
          <div className="form">
            <h1 className="step-title">You're set up</h1>
            <ul className="added">
              {state.places.map(p => <li key={p.id}><IconCheck size={18} />{p.name}</li>)}
              {state.vehicles.map(v => <li key={v.id}><IconCheck size={18} />{v.name}</li>)}
            </ul>
            <p className="lede">Your schedule counts from today. Log the last time you did a job, like an oil change, to make its next date exact.</p>
            <div className="form-actions">
              <button className="btn ghost" onClick={() => setStep('vehicle')}>Add another vehicle</button>
              <button className="btn primary" onClick={finish}>Go to today</button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Steps({ step }: { step: Step }) {
  const order: Step[] = ['welcome', 'home', 'vehicle', 'more'];
  const labels = ['You', 'Home', 'Garage', 'Done'];
  const at = order.indexOf(step);
  return (
    <ol className="steps">
      {labels.map((l, i) => <li key={l} className={i < at ? 'done' : i === at ? 'now' : ''}><span>{i + 1}</span>{l}</li>)}
    </ol>
  );
}
