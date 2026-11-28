import type { AppState } from './types';
import { computeDue, CLIMATES } from './schedule';
import { fmtDate, fmtInterval, fmtMoney, parseDate } from './util';
import { vehicleTitle } from './store';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** A standalone, printable maintenance history: handy when selling a car or a house. */
export function reportHTML(s: AppState, ownerId?: string): string {
  const units = s.profile?.units ?? 'mi';
  const owners = [
    ...s.places.map(p => ({ id: p.id, name: p.name, detail: [p.address, p.yearBuilt ? `built ${p.yearBuilt}` : '', CLIMATES.find(c => c.key === p.climate)?.label].filter(Boolean).join(', '), vehicle: undefined })),
    ...s.vehicles.map(v => ({ id: v.id, name: v.name, detail: [vehicleTitle(v), v.vin ? `VIN ${v.vin}` : '', `${v.odometer.toLocaleString()} ${units} on ${fmtDate(parseDate(v.odometerAt))}`].filter(Boolean).join(', '), vehicle: v })),
  ].filter(o => !ownerId || o.id === ownerId);

  const sections = owners.map(o => {
    const entries = s.entries.filter(e => e.ownerId === o.id).sort((a, b) => b.date.localeCompare(a.date));
    const total = entries.reduce((n, e) => n + (e.cost ?? 0), 0);
    const tasks = s.tasks.filter(t => t.ownerId === o.id);
    return `
      <section>
        <h2>${esc(o.name)}</h2>
        <p class="meta">${esc(o.detail)}</p>
        <h3>Service history (${entries.length})</h3>
        ${entries.length ? `<table><thead><tr><th>Date</th><th>Work</th>${o.vehicle ? `<th class="n">Odometer</th>` : ''}<th>Done by</th><th class="n">Cost</th></tr></thead><tbody>
          ${entries.map(e => `<tr><td class="nw">${esc(fmtDate(parseDate(e.date)))}</td><td>${esc(e.title)}${e.notes ? `<div class="note">${esc(e.notes)}</div>` : ''}</td>${o.vehicle ? `<td class="n nw">${e.odometer != null ? esc(e.odometer.toLocaleString()) : ''}</td>` : ''}<td>${esc(e.vendor ?? '')}</td><td class="n nw">${esc(fmtMoney(e.cost))}</td></tr>`).join('')}
          </tbody><tfoot><tr><td colspan="${o.vehicle ? 4 : 3}">Total</td><td class="n nw">${esc(fmtMoney(total))}</td></tr></tfoot></table>` : '<p>No services logged.</p>'}
        <h3>Schedule</h3>
        <table><thead><tr><th>Item</th><th>Interval</th><th>Last done</th><th>Next</th></tr></thead><tbody>
          ${tasks.map(t => {
            const d = computeDue(t, o.vehicle, units);
            return `<tr><td>${esc(t.name)}</td><td>${esc(fmtInterval(t.everyMonths, t.everyMiles, units).replace(', whichever comes first', ''))}</td><td class="nw">${t.lastDoneAt ? esc(fmtDate(parseDate(t.lastDoneAt))) : 'Not logged'}</td><td>${esc(d.label)}</td></tr>`;
          }).join('')}
        </tbody></table>
      </section>`;
  }).join('');

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Maintenance history</title>
<style>
body{font:14px/1.5 "Atkinson Hyperlegible",system-ui,sans-serif;color:#1a1f29;margin:32px auto;max-width:860px;padding:0 20px}
h1{font:700 30px/1.1 "Barlow Condensed","Arial Narrow",sans-serif;margin:0 0 4px}
h2{font:700 22px/1.2 "Barlow Condensed","Arial Narrow",sans-serif;margin:32px 0 2px;padding-top:16px;border-top:2px solid #24407a}
h3{font-size:14px;margin:18px 0 6px}
.meta,.gen{color:#5b6270;margin:0}
table{width:100%;border-collapse:collapse;margin-bottom:8px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e3e6ec;vertical-align:top}
th{font-weight:700;background:#f4f6fa}
.n{text-align:right}.nw{white-space:nowrap}.note{color:#5b6270;font-size:12.5px}
tfoot td{font-weight:700;border-bottom:0}
@media print{body{margin:0}section{break-inside:auto}h2{break-after:avoid}tr{break-inside:avoid}}
</style></head><body>
<h1>Maintenance history</h1>
<p class="gen">Prepared by ${esc(s.profile?.name ?? '')} with Logger on ${esc(fmtDate(new Date()))}</p>
${sections || '<p>Nothing to report yet.</p>'}
</body></html>`;
}
