/**
 * VIN checks and lookups using NHTSA's free public APIs (no key needed).
 *  - vPIC decodes a VIN into year, make, model, trim and fuel type.
 *  - The recalls API lists open safety recalls for a year/make/model.
 */
import type { FuelType } from './types';

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const TRANSLIT: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5,
  P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export function cleanVin(v: string): string {
  return v.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Returns an error message, or null when the VIN looks valid. */
export function vinProblem(raw: string): string | null {
  const v = cleanVin(raw);
  if (v.length !== 17) return `A VIN has 17 characters. This one has ${v.length}.`;
  if (/[IOQ]/.test(v)) return 'VINs never use the letters I, O or Q. Check for a 1 or 0.';
  if (!VIN_RE.test(v)) return 'That VIN has characters that are not allowed.';
  // Check digit is enforced on North American VINs (position 9).
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const c = v[i];
    const n = /\d/.test(c) ? Number(c) : TRANSLIT[c] ?? 0;
    sum += n * WEIGHTS[i];
  }
  const check = sum % 11 === 10 ? 'X' : String(sum % 11);
  if (/^[1-5]/.test(v) && v[8] !== check) return 'That VIN does not pass the check-digit test. Look for a typo.';
  return null;
}

export interface DecodedVin {
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  fuel?: FuelType;
}

const title = (s?: string) =>
  s ? s.toLowerCase().replace(/\b([a-z])/g, m => m.toUpperCase()).replace(/\bBmw\b|\bGmc\b|\bRam\b/g, m => m.toUpperCase()) : undefined;

export async function decodeVin(raw: string, signal?: AbortSignal): Promise<DecodedVin> {
  const vin = cleanVin(raw);
  const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`, { signal });
  if (!res.ok) throw new Error(`Lookup failed (${res.status})`);
  const json = await res.json();
  const r = json?.Results?.[0] ?? {};
  if (!r.Make) throw new Error('No vehicle found for that VIN');
  const fuelRaw = `${r.FuelTypePrimary ?? ''} ${r.ElectrificationLevel ?? ''}`.toLowerCase();
  let fuel: FuelType | undefined;
  if (/bev|battery electric/.test(fuelRaw) || /^electric/.test(String(r.FuelTypePrimary).toLowerCase())) fuel = 'electric';
  else if (/hev|phev|hybrid/.test(fuelRaw)) fuel = 'hybrid';
  else if (/diesel/.test(fuelRaw)) fuel = 'diesel';
  else if (/gasoline|flex/.test(fuelRaw)) fuel = 'gas';
  return {
    year: Number(r.ModelYear) || undefined,
    make: title(r.Make),
    model: r.Model || undefined,
    trim: r.Trim || undefined,
    fuel,
  };
}

export interface Recall {
  id: string;
  component: string;
  summary: string;
  remedy: string;
  date: string;
}

export async function fetchRecalls(make: string, model: string, year: number, signal?: AbortSignal): Promise<Recall[]> {
  const url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${year}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Recall lookup failed (${res.status})`);
  const json = await res.json();
  return (json?.results ?? []).map((r: Record<string, string>) => ({
    id: r.NHTSACampaignNumber,
    component: r.Component,
    summary: r.Summary,
    remedy: r.Remedy,
    date: r.ReportReceivedDate,
  }));
}
