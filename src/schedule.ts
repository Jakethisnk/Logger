import type { Climate, FuelType, Place, Task, Units, Usage, Vehicle } from './types';
import { addMonths, daysBetween, fmtDue, fmtNum, parseDate, todayISO, uid } from './util';

/* ------------------------------------------------------------------ */
/* Home systems and their standard schedules                           */
/* ------------------------------------------------------------------ */

export interface HomeSystem {
  key: string;
  label: string;
  hint: string;
  defaultOn?: boolean;
}

export const HOME_SYSTEMS: HomeSystem[] = [
  { key: 'hvac', label: 'Heating & cooling', hint: 'Furnace, heat pump or central AC', defaultOn: true },
  { key: 'water-tank', label: 'Tank water heater', hint: 'Gas or electric tank', defaultOn: true },
  { key: 'water-tankless', label: 'Tankless water heater', hint: 'On-demand unit' },
  { key: 'alarms', label: 'Smoke & CO alarms', hint: 'Every home has these', defaultOn: true },
  { key: 'roof', label: 'Roof & gutters', hint: 'Shingles, flashing, downspouts', defaultOn: true },
  { key: 'plumbing', label: 'Plumbing', hint: 'Sinks, toilets, washer hoses', defaultOn: true },
  { key: 'electrical', label: 'Electrical', hint: 'GFCI outlets, panel', defaultOn: true },
  { key: 'exterior', label: 'Exterior', hint: 'Caulk, weatherstripping, siding', defaultOn: true },
  { key: 'dryer', label: 'Clothes dryer', hint: 'Vent and lint duct' },
  { key: 'fridge', label: 'Refrigerator', hint: 'Coils and water filter' },
  { key: 'dishwasher', label: 'Dishwasher', hint: 'Filter and spray arms' },
  { key: 'sump', label: 'Sump pump', hint: 'Basement or crawl space' },
  { key: 'fireplace', label: 'Fireplace or wood stove', hint: 'Chimney and flue' },
  { key: 'septic', label: 'Septic system', hint: 'Tank and drain field' },
  { key: 'well', label: 'Private well', hint: 'Pump and water quality' },
  { key: 'sprinklers', label: 'Lawn sprinklers', hint: 'Irrigation system' },
  { key: 'softener', label: 'Water softener', hint: 'Salt and resin' },
  { key: 'deck', label: 'Deck or patio', hint: 'Wood or composite' },
  { key: 'garage-door', label: 'Garage door', hint: 'Opener, springs, tracks' },
];

export const CLIMATES: { key: Climate; label: string; hint: string }[] = [
  { key: 'cold', label: 'Cold winters', hint: 'Snow, hard freezes' },
  { key: 'mixed', label: 'Four seasons', hint: 'Warm summers, cool winters' },
  { key: 'hot-humid', label: 'Hot and humid', hint: 'Long summers, sticky air' },
  { key: 'hot-dry', label: 'Hot and dry', hint: 'Desert or near-desert' },
  { key: 'marine', label: 'Coastal and mild', hint: 'Damp, salty air' },
];

interface Template {
  name: string;
  months?: number;
  miles?: number;
  tip?: string;
}

const HOME_TEMPLATES: Record<string, Template[]> = {
  hvac: [
    { name: 'Replace HVAC air filter', months: 3, tip: 'Check the filter size printed on its edge before buying.' },
    { name: 'Heating tune-up', months: 12, tip: 'Book in early fall before the first cold snap.' },
    { name: 'Cooling tune-up', months: 12, tip: 'Book in spring before the first heat wave.' },
    { name: 'Clear debris around outdoor unit', months: 6 },
  ],
  'water-tank': [
    { name: 'Flush water heater', months: 12, tip: 'Draining sediment keeps it efficient and quiet.' },
    { name: 'Test pressure relief valve', months: 12 },
    { name: 'Inspect anode rod', months: 36 },
  ],
  'water-tankless': [
    { name: 'Descale tankless water heater', months: 12 },
    { name: 'Clean inlet water filter', months: 6 },
  ],
  alarms: [
    { name: 'Test smoke & CO alarms', months: 1 },
    { name: 'Replace alarm batteries', months: 12 },
    { name: 'Replace smoke alarms', months: 120, tip: 'Alarms expire about 10 years after the date on the back.' },
  ],
  roof: [
    { name: 'Clean gutters & downspouts', months: 6 },
    { name: 'Inspect roof & flashing', months: 12 },
  ],
  plumbing: [
    { name: 'Check under sinks for leaks', months: 6 },
    { name: 'Inspect washing machine hoses', months: 12 },
    { name: 'Clean faucet aerators', months: 6 },
  ],
  electrical: [{ name: 'Test GFCI outlets', months: 3 }],
  exterior: [
    { name: 'Inspect caulking & weatherstripping', months: 12 },
    { name: 'Check siding & paint', months: 12 },
  ],
  dryer: [{ name: 'Clean dryer vent duct', months: 12, tip: 'Lint build-up is a leading cause of dryer fires.' }],
  fridge: [
    { name: 'Vacuum refrigerator coils', months: 12 },
    { name: 'Replace fridge water filter', months: 6 },
  ],
  dishwasher: [{ name: 'Clean dishwasher filter', months: 3 }],
  sump: [{ name: 'Test sump pump', months: 3, tip: 'Pour a bucket of water into the pit and make sure it kicks on.' }],
  fireplace: [{ name: 'Chimney inspection & sweep', months: 12 }],
  septic: [{ name: 'Pump septic tank', months: 36 }],
  well: [{ name: 'Test well water', months: 12 }],
  sprinklers: [
    { name: 'Spring sprinkler start-up', months: 12 },
    { name: 'Winterize sprinklers', months: 12 },
  ],
  softener: [{ name: 'Refill softener salt', months: 2 }],
  deck: [{ name: 'Clean & seal deck', months: 24 }],
  'garage-door': [
    { name: 'Lubricate garage door hardware', months: 6 },
    { name: 'Test auto-reverse safety', months: 1 },
  ],
};

const CLIMATE_EXTRAS: Partial<Record<Climate, { group: string; t: Template }[]>> = {
  cold: [
    { group: 'Plumbing', t: { name: 'Winterize outdoor faucets', months: 12 } },
    { group: 'Roof & gutters', t: { name: 'Check attic for ice dams', months: 12 } },
  ],
  'hot-humid': [{ group: 'Exterior', t: { name: 'Check for mold & moisture', months: 6 } }],
  'hot-dry': [{ group: 'Exterior', t: { name: 'Inspect for sun damage & cracks', months: 12 } }],
  marine: [{ group: 'Exterior', t: { name: 'Rinse salt off exterior metal', months: 6 } }],
};

function groupLabel(key: string): string {
  return HOME_SYSTEMS.find(s => s.key === key)?.label ?? 'Other';
}

export function homeTasksFor(place: Place, systems: string[], includeClimate = true): Task[] {
  const out: Task[] = [];
  for (const key of systems) {
    for (const t of HOME_TEMPLATES[key] ?? []) {
      let months = t.months;
      if (key === 'hvac' && t.name.startsWith('Replace HVAC') && place.climate === 'hot-humid') months = 2;
      out.push(makeTask(place.id, 'place', groupLabel(key), { ...t, months }));
    }
  }
  if (systems.length && includeClimate) {
    for (const extra of CLIMATE_EXTRAS[place.climate] ?? []) {
      out.push(makeTask(place.id, 'place', extra.group, extra.t));
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Vehicles                                                            */
/* ------------------------------------------------------------------ */

type VTemplate = Template & { severeMiles?: number; severeMonths?: number; group: string };

const GAS: VTemplate[] = [
  { group: 'Engine', name: 'Oil & filter change', miles: 7500, months: 12, severeMiles: 5000, severeMonths: 6 },
  { group: 'Tires & brakes', name: 'Tire rotation', miles: 7500, months: 12, severeMiles: 5000 },
  { group: 'Engine', name: 'Engine air filter', miles: 15000, months: 24, severeMiles: 10000 },
  { group: 'Cabin', name: 'Cabin air filter', miles: 15000, months: 12 },
  { group: 'Tires & brakes', name: 'Brake inspection', miles: 15000, months: 12 },
  { group: 'Tires & brakes', name: 'Brake fluid replacement', months: 36 },
  { group: 'Engine', name: 'Coolant replacement', miles: 60000, months: 60 },
  { group: 'Drivetrain', name: 'Transmission fluid', miles: 60000, severeMiles: 30000 },
  { group: 'Engine', name: 'Spark plugs', miles: 100000 },
  { group: 'Electrical', name: 'Battery test', months: 12 },
  { group: 'Cabin', name: 'Wiper blades', months: 12 },
];

const DIESEL: VTemplate[] = [
  { group: 'Engine', name: 'Oil & filter change', miles: 7500, months: 12, severeMiles: 5000, severeMonths: 6 },
  { group: 'Engine', name: 'Fuel filter', miles: 15000, months: 24 },
  { group: 'Tires & brakes', name: 'Tire rotation', miles: 7500, months: 12 },
  { group: 'Engine', name: 'Engine air filter', miles: 15000, months: 24, severeMiles: 10000 },
  { group: 'Cabin', name: 'Cabin air filter', miles: 15000, months: 12 },
  { group: 'Tires & brakes', name: 'Brake inspection', miles: 15000, months: 12 },
  { group: 'Engine', name: 'Coolant replacement', miles: 60000, months: 60 },
  { group: 'Drivetrain', name: 'Transmission fluid', miles: 60000, severeMiles: 30000 },
  { group: 'Electrical', name: 'Battery test', months: 12 },
  { group: 'Cabin', name: 'Wiper blades', months: 12 },
];

const ELECTRIC: VTemplate[] = [
  { group: 'Tires & brakes', name: 'Tire rotation', miles: 7500, months: 12 },
  { group: 'Cabin', name: 'Cabin air filter', months: 24 },
  { group: 'Tires & brakes', name: 'Brake inspection', miles: 15000, months: 12 },
  { group: 'Tires & brakes', name: 'Brake fluid check', months: 24 },
  { group: 'Electrical', name: '12-volt battery test', months: 12 },
  { group: 'Cabin', name: 'Wiper blades', months: 12 },
  { group: 'Cabin', name: 'AC desiccant bag', months: 72 },
];

export const FUELS: { key: FuelType; label: string }[] = [
  { key: 'gas', label: 'Gas' },
  { key: 'hybrid', label: 'Hybrid' },
  { key: 'diesel', label: 'Diesel' },
  { key: 'electric', label: 'Electric' },
];

const toUnits = (miles: number, units: Units) =>
  units === 'km' ? Math.round((miles * 1.609) / 500) * 500 : miles;

export function vehicleTasksFor(v: Vehicle, units: Units): Task[] {
  const list = v.fuel === 'electric' ? ELECTRIC : v.fuel === 'diesel' ? DIESEL : GAS;
  return list.map(t => {
    const severe = v.usage === 'severe';
    const miles = severe && t.severeMiles ? t.severeMiles : t.miles;
    const months = severe && t.severeMonths ? t.severeMonths : t.months;
    return makeTask(v.id, 'vehicle', t.group, {
      name: t.name,
      miles: miles ? toUnits(miles, units) : undefined,
      months,
      tip: t.tip,
    }, v.odometer);
  });
}

function makeTask(ownerId: string, ownerType: 'place' | 'vehicle', group: string, t: Template, startMiles?: number): Task {
  return {
    id: uid(),
    ownerId,
    ownerType,
    name: t.name,
    group,
    everyMonths: t.months,
    everyMiles: t.miles,
    startAt: todayISO(),
    startMiles,
    source: 'standard',
    tip: t.tip,
  };
}

/* ------------------------------------------------------------------ */
/* Due-date math                                                        */
/* ------------------------------------------------------------------ */

export type DueStatus = 'overdue' | 'soon' | 'ok';

export interface Due {
  status: DueStatus;
  /** 0 = just done, 1 = due now, >1 = overdue. */
  progress: number;
  dueDate?: Date;
  dueMiles?: number;
  daysLeft?: number;
  milesLeft?: number;
  /** Which limit is closest: time or distance. */
  by: 'time' | 'miles' | 'none';
  label: string;
  never: boolean;
}

export function estimateMiles(v: Vehicle, today = new Date()): number {
  const days = Math.max(0, daysBetween(parseDate(v.odometerAt), today));
  return Math.round(v.odometer + (days * (v.milesPerYear || 0)) / 365);
}

export function computeDue(task: Task, vehicle: Vehicle | undefined, units: Units, today = new Date()): Due {
  const baseDate = parseDate(task.lastDoneAt ?? task.startAt);
  const never = !task.lastDoneAt;
  let timeFrac = -1;
  let milesFrac = -1;
  let dueDate: Date | undefined;
  let daysLeft: number | undefined;
  let dueMiles: number | undefined;
  let milesLeft: number | undefined;

  const hasTime = !!task.everyMonths;
  const hasMiles = !!(task.everyMiles && vehicle);
  if (hasTime) {
    dueDate = addMonths(baseDate, task.everyMonths!);
    const span = Math.max(1, daysBetween(baseDate, dueDate));
    const used = Math.max(0, daysBetween(baseDate, today));
    timeFrac = used / span;
    daysLeft = daysBetween(today, dueDate);
  }
  if (hasMiles) {
    const base = task.lastDoneMiles ?? task.startMiles ?? vehicle!.odometer;
    const now = estimateMiles(vehicle!, today);
    dueMiles = base + task.everyMiles!;
    milesLeft = dueMiles - now;
    milesFrac = Math.max(0, now - base) / task.everyMiles!;
  }

  const by: Due['by'] = !hasTime && !hasMiles ? 'none' : hasMiles && (!hasTime || milesFrac > timeFrac) ? 'miles' : 'time';
  const progress = Math.max(timeFrac, milesFrac, 0);

  const soonByTime = daysLeft != null && daysLeft <= 21;
  const soonByMiles = milesLeft != null && milesLeft <= (units === 'km' ? 1000 : 600);
  const status: DueStatus = by === 'none' ? 'ok' : progress >= 1 ? 'overdue' : soonByTime || soonByMiles || progress >= 0.9 ? 'soon' : 'ok';

  let label = 'No interval set';
  if (by !== 'none') {
    if (status === 'overdue') {
      label = by === 'miles' && milesLeft != null
        ? `Overdue by ${fmtNum(-milesLeft)} ${units}`
        : `Overdue by ${relDays(-(daysLeft ?? 0))}`;
    } else if (status === 'soon') {
      if (by === 'miles' && milesLeft != null) label = `Due in ${fmtNum(milesLeft)} ${units}`;
      else label = daysLeft === 0 ? 'Due today' : `Due in ${relDays(daysLeft ?? 0)}`;
    } else {
      const parts: string[] = [];
      if (dueDate) parts.push(fmtDue(dueDate));
      if (dueMiles != null) parts.push(`${fmtNum(dueMiles)} ${units}`);
      label = 'Due ' + parts.join(' or ');
    }
  }

  return { status, progress, dueDate, dueMiles, daysLeft, milesLeft, by, label, never };
}

function relDays(d: number): string {
  if (d < 14) return d === 1 ? '1 day' : `${d} days`;
  if (d < 60) return `${Math.round(d / 7)} weeks`;
  if (d < 730) return `${Math.round(d / 30.4)} months`;
  return `${Math.round(d / 365)} years`;
}

export const statusRank: Record<DueStatus, number> = { overdue: 0, soon: 1, ok: 2 };

export const statusWord: Record<DueStatus, string> = { overdue: 'Overdue', soon: 'Due soon', ok: 'On track' };
