import type { AppState, LogEntry } from './types';
import { emptyState } from './types';
import { actions } from './store';
import { toISODate, uid } from './util';

const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return toISODate(d); };

/** A believable household to explore the app with. */
export function sampleState(name = 'Sam'): AppState {
  let s = emptyState();
  s = actions.setProfile(name, 'mi')(s);
  s = actions.addPlace({ name: 'Maple Street house', yearBuilt: 1998, climate: 'mixed', systems: ['hvac', 'water-tank', 'alarms', 'roof', 'plumbing', 'electrical', 'exterior', 'dryer', 'fridge', 'sump'] })(s);
  s = actions.addVehicle({ name: 'Daily driver', year: 2019, make: 'Honda', model: 'CR-V', fuel: 'gas', usage: 'normal', odometer: 48210, odometerAt: daysAgo(20), milesPerYear: 12000 })(s);
  s = actions.addVehicle({ name: 'Work truck', year: 2016, make: 'Ford', model: 'F-150', fuel: 'gas', usage: 'severe', odometer: 96400, odometerAt: daysAgo(9), milesPerYear: 15000 })(s);

  // Spread the never-logged items across their intervals so the sample
  // looks like a lived-in schedule instead of everything due at once.
  const frac = (str: string) => 0.2 + ([...str].reduce((n, c) => n + c.charCodeAt(0), 0) % 65) / 100;
  s = {
    ...s,
    tasks: s.tasks.map(t => {
      const f = frac(t.name + t.ownerId.length);
      const start = new Date();
      start.setDate(start.getDate() - Math.round((t.everyMonths ?? 12) * 30.4 * f));
      return { ...t, startAt: toISODate(start), startMiles: t.startMiles != null && t.everyMiles ? Math.round(t.startMiles - t.everyMiles * f) : t.startMiles };
    }),
  };

  const [house] = s.places;
  const [crv, truck] = s.vehicles;
  const task = (ownerId: string, name: string) => s.tasks.find(t => t.ownerId === ownerId && t.name === name)!.id;
  const e = (ownerId: string, ownerType: 'place' | 'vehicle', days: number, title: string, taskNames: string[], extra: Partial<LogEntry> = {}): LogEntry => ({
    id: uid(), ownerId, ownerType, date: daysAgo(days), title,
    taskIds: taskNames.map(n => task(ownerId, n)), attachments: [], createdAt: new Date().toISOString(), ...extra,
  });

  const entries: LogEntry[] = [
    e(crv.id, 'vehicle', 214, 'Oil change and tire rotation', ['Oil & filter change', 'Tire rotation'], { odometer: 41980, vendor: 'Main Street Auto', cost: 89.95, notes: 'Shop said front pads at 5 mm, check at next visit.' }),
    e(crv.id, 'vehicle', 214, 'Cabin and engine air filters', ['Cabin air filter', 'Engine air filter'], { odometer: 41980, vendor: 'Me', cost: 38.4, notes: 'Bought filters online.' }),
    e(crv.id, 'vehicle', 380, 'Brake inspection', ['Brake inspection'], { odometer: 36500, vendor: 'Main Street Auto', cost: 0 }),
    e(crv.id, 'vehicle', 300, 'New wiper blades', ['Wiper blades'], { vendor: 'Me', cost: 32 }),
    e(truck.id, 'vehicle', 132, 'Oil change', ['Oil & filter change'], { odometer: 92100, vendor: 'Quick Lube on 9th', cost: 74.99 }),
    e(truck.id, 'vehicle', 62, 'Replaced battery', ['Battery test'], { odometer: 94800, vendor: 'Parts store', cost: 189.99, notes: 'Old battery failed load test. 3-year warranty, receipt in glovebox.' }),
    e(truck.id, 'vehicle', 410, 'Transmission fluid service', ['Transmission fluid'], { odometer: 80200, vendor: 'Ford dealer', cost: 249 }),
    e(house.id, 'place', 104, 'New furnace filter', ['Replace HVAC air filter'], { vendor: 'Me', cost: 18.5, notes: '16x25x1 MERV 8' }),
    e(house.id, 'place', 190, 'Spring AC tune-up', ['Cooling tune-up', 'Clear debris around outdoor unit'], { vendor: 'Comfort Air Heating & Cooling', cost: 129, notes: 'Tech topped off refrigerant and said the capacitor is weak. Quote for replacement: $185.' }),
    e(house.id, 'place', 40, 'Cleaned gutters', ['Clean gutters & downspouts'], { vendor: 'Me' }),
    e(house.id, 'place', 330, 'Flushed water heater', ['Flush water heater', 'Test pressure relief valve'], { vendor: 'Me' }),
    e(house.id, 'place', 25, 'Tested alarms', ['Test smoke & CO alarms'], { vendor: 'Me' }),
    e(house.id, 'place', 400, 'Dryer vent cleaning', ['Clean dryer vent duct'], { vendor: 'Vent Pros', cost: 99 }),
  ];
  for (const entry of entries) s = actions.saveEntry(entry)(s);
  // saveEntry moves odometers forward from logs; restore the current readings.
  s = actions.setOdometer(crv.id, 48210, daysAgo(20))(s);
  s = actions.setOdometer(truck.id, 96400, daysAgo(9))(s);
  return { ...s, isSample: true, onboarded: true };
}
