/**
 * AI features: reading receipts and summarizing history.
 *
 * Providers, checked in order:
 *  1. The Claude artifact runtime (when Logger runs as a Claude preview page).
 *  2. Your own endpoint, set with <meta name="logger-ai-endpoint" content="https://...">.
 *     See server/worker.js for a small Cloudflare Worker that calls Claude.
 *  3. None: AI buttons hide and Logger uses the built-in written summary.
 */
import { useEffect, useState } from 'react';
import type { AppState, Task } from './types';
import { computeDue, statusRank } from './schedule';
import { blobToDataURL, fmtDate, fmtMoney, parseDate, plural } from './util';

export interface AIProvider {
  name: string;
  images: boolean;
  ask(prompt: string, images?: Blob[]): Promise<string>;
}

declare global {
  interface Window {
    claude?: { use(name: string): Promise<any> };
  }
}

let providerPromise: Promise<AIProvider | null> | null = null;

async function detect(): Promise<AIProvider | null> {
  // 1. Claude artifact runtime
  try {
    if (window.claude?.use) {
      const sample = await window.claude.use('sample');
      if (sample) {
        let images = false;
        try { images = !!(await sample.limits?.())?.images; } catch { /* no limits */ }
        return {
          name: 'Claude',
          images,
          async ask(prompt, imgs) {
            const r = await sample(prompt, imgs && imgs.length && images ? { images: imgs, modelTier: 'default' } : { modelTier: 'default' });
            return String(r?.text ?? '');
          },
        };
      }
    }
  } catch { /* fall through */ }

  // 2. Your own endpoint
  const endpoint = document.querySelector<HTMLMetaElement>('meta[name="logger-ai-endpoint"]')?.content?.trim();
  if (endpoint) {
    return {
      name: 'Logger AI',
      images: true,
      async ask(prompt, imgs) {
        const images = imgs ? await Promise.all(imgs.map(blobToDataURL)) : [];
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, images }),
        });
        if (!res.ok) throw new Error(`AI request failed (${res.status})`);
        const json = await res.json();
        return String(json.text ?? '');
      },
    };
  }
  return null;
}

export function getProvider(): Promise<AIProvider | null> {
  if (!providerPromise) providerPromise = detect();
  return providerPromise;
}

export function useAI(): AIProvider | null {
  const [p, setP] = useState<AIProvider | null>(null);
  useEffect(() => {
    let live = true;
    getProvider().then(x => { if (live) setP(x); });
    return () => { live = false; };
  }, []);
  return p;
}

function parseJSON<T>(text: string): T | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  try { return JSON.parse(m[0]) as T; } catch { return null; }
}

/* ------------------------------------------------------------------ */
/* Receipt reading                                                     */
/* ------------------------------------------------------------------ */

export interface ReceiptRead {
  date?: string | null;
  vendor?: string | null;
  odometer?: number | null;
  total?: number | null;
  title?: string | null;
  items?: string[];
  summary?: string | null;
  matches?: string[];
}

export async function readReceipt(p: AIProvider, image: Blob, tasks: Task[], isVehicle: boolean): Promise<ReceiptRead> {
  const names = tasks.map(t => t.name);
  const prompt = [
    'You read repair invoices and maintenance receipts for a personal home and vehicle maintenance log.',
    'Read the attached receipt image and reply with only a JSON object, no other text, with these keys:',
    '"date": the service date as YYYY-MM-DD, or null',
    '"vendor": the shop or company name, or null',
    isVehicle ? '"odometer": the mileage written on the invoice as a number, or null' : '"odometer": null',
    '"total": the total amount paid as a number, or null',
    '"title": a short name for the work done, under 60 characters',
    '"items": an array of short phrases, one per service or part',
    '"summary": one or two plain sentences a homeowner would understand, noting anything the shop recommended doing next',
    `"matches": the names from this list that the receipt shows were done, copied exactly: ${JSON.stringify(names)}`,
  ].join('\n');
  const text = await p.ask(prompt, [image]);
  const out = parseJSON<ReceiptRead>(text);
  if (!out) throw new Error('Could not read that receipt. Try a sharper, well-lit photo.');
  out.matches = (out.matches ?? []).filter(m => names.includes(m));
  return out;
}

/* ------------------------------------------------------------------ */
/* Summaries                                                           */
/* ------------------------------------------------------------------ */

/** Built-in summary that always works, with or without AI. */
export function writtenSummary(s: AppState, ownerId?: string): string {
  const units = s.profile?.units ?? 'mi';
  const tasks = s.tasks.filter(t => !ownerId || t.ownerId === ownerId);
  const entries = s.entries.filter(e => !ownerId || e.ownerId === ownerId).sort((a, b) => b.date.localeCompare(a.date));
  if (!tasks.length && !entries.length) return 'Nothing here yet. Add your home or a vehicle to get a starting schedule.';

  const dues = tasks
    .map(t => ({ t, d: computeDue(t, s.vehicles.find(v => v.id === t.ownerId), units) }))
    .sort((a, b) => statusRank[a.d.status] - statusRank[b.d.status] || b.d.progress - a.d.progress);
  const overdue = dues.filter(x => x.d.status === 'overdue');
  const soon = dues.filter(x => x.d.status === 'soon');
  const parts: string[] = [];

  const lower1 = (str: string) => str.charAt(0).toLowerCase() + str.slice(1);
  if (overdue.length) {
    const names = overdue.slice(0, 2).map(x => `${x.t.name} (${lower1(x.d.label)})`);
    parts.push(`${plural(overdue.length, 'item is', 'items are')} overdue. Start with ${names.join(' and ')}.`);
  } else if (soon.length) {
    parts.push(`Nothing is overdue, and ${plural(soon.length, 'item is', 'items are')} coming up soon.`);
  } else if (dues.length) {
    parts.push('Everything is on track.');
  }

  const next = dues.find(x => x.d.status !== 'overdue' && x.d.by !== 'none');
  if (next) parts.push(`Next up: ${next.t.name}, ${lower1(next.d.label)}.`);

  const year = new Date().getFullYear();
  const thisYear = entries.filter(e => parseDate(e.date).getFullYear() === year);
  if (thisYear.length) {
    const spent = thisYear.reduce((n, e) => n + (e.cost ?? 0), 0);
    parts.push(`You've logged ${plural(thisYear.length, 'service')} this year${spent ? `, totaling ${fmtMoney(spent)}` : ''}.`);
  } else if (!entries.length) {
    parts.push('No services logged yet. Logging the last oil change or filter swap makes the dates exact.');
  }

  const unknown = tasks.filter(t => !t.lastDoneAt).length;
  if (entries.length && unknown > tasks.length / 2) {
    parts.push(`${plural(unknown, 'item has', 'items have')} no history yet, so their dates count from when you added them.`);
  }
  return parts.join(' ');
}

export async function aiSummary(p: AIProvider, s: AppState, ownerId?: string): Promise<string> {
  const units = s.profile?.units ?? 'mi';
  const owners = [...s.places, ...s.vehicles].filter(o => !ownerId || o.id === ownerId);
  const lines: string[] = [];
  for (const o of owners) {
    const v = s.vehicles.find(x => x.id === o.id);
    lines.push(`## ${o.name}${v ? ` (${[v.year, v.make, v.model].filter(Boolean).join(' ')}, about ${v.odometer} ${units})` : ' (home)'}`);
    for (const t of s.tasks.filter(t => t.ownerId === o.id)) {
      const d = computeDue(t, v, units);
      lines.push(`- ${t.name}: ${d.label}${t.lastDoneAt ? `, last done ${fmtDate(parseDate(t.lastDoneAt))}` : ', never logged'}`);
    }
    for (const e of s.entries.filter(e => e.ownerId === o.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 25)) {
      lines.push(`* ${e.date}: ${e.title}${e.vendor ? ` at ${e.vendor}` : ''}${e.cost ? `, ${fmtMoney(e.cost)}` : ''}${e.notes ? `. Notes: ${e.notes}` : ''}${e.summary ? `. Receipt: ${e.summary}` : ''}`);
    }
  }
  const prompt = [
    'You write short maintenance summaries for a homeowner. Using only the data below, write 3 to 5 plain sentences:',
    'what needs attention first, any pattern or cost worth noticing, and anything mentioned in notes or receipts that should be followed up.',
    'Do not invent facts. No headings or lists. Today is ' + new Date().toDateString() + '.',
    '',
    lines.join('\n'),
  ].join('\n');
  return (await p.ask(prompt)).trim();
}
