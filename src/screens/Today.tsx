import React, { useMemo, useRef } from 'react';
import { actions, useStore } from '../store';
import { useNav } from '../nav';
import { computeDue, estimateMiles, statusRank } from '../schedule';
import { fmtWeekday, fmtNum, plural } from '../util';
import { AdSlot, Empty, NamePatch, RowLink, StatusMark, Sticker } from '../components/ui';
import { quickDoneEntry } from '../components/LogSheet';
import { IconCar, IconHome, IconChevron, IconBack } from '../components/Icons';
import { SummaryCard } from './Summary';

export function Today() {
  const { state, update, toast } = useStore();
  const nav = useNav();
  const units = state.profile?.units ?? 'mi';
  const scroller = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => state.tasks
    .map(t => {
      const v = state.vehicles.find(x => x.id === t.ownerId);
      return { t, v, d: computeDue(t, v, units), owner: v?.name ?? state.places.find(p => p.id === t.ownerId)?.name ?? '' };
    })
    .sort((a, b) => statusRank[a.d.status] - statusRank[b.d.status] || b.d.progress - a.d.progress), [state, units]);

  const attention = rows.filter(r => r.d.status !== 'ok');
  const stickers = (attention.length ? attention : rows).slice(0, 8);
  const overdue = rows.filter(r => r.d.status === 'overdue').length;
  const soon = rows.filter(r => r.d.status === 'soon').length;

  const headline = !rows.length ? 'Nothing scheduled yet'
    : overdue ? `${plural(overdue, 'job')} overdue${soon ? `, ${soon} coming up` : ''}`
      : soon ? `${plural(soon, 'job')} coming up soon` : 'All caught up';

  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.85, 560), behavior: 'smooth' });
  };

  const countFor = (id: string) => {
    const mine = rows.filter(r => r.t.ownerId === id);
    const o = mine.filter(r => r.d.status === 'overdue').length;
    const s = mine.filter(r => r.d.status === 'soon').length;
    if (o) return <span className="count overdue"><StatusMark status="overdue" />{o} overdue</span>;
    if (s) return <span className="count soon"><StatusMark status="soon" />{s} soon</span>;
    return <span className="count ok"><StatusMark status="ok" />On track</span>;
  };

  return (
    <div className="screen today">
      <section className="windshield">
        <header className="ws-top">
          <div>
            <p className="ws-date">{fmtWeekday(new Date())}</p>
            <h1 className="ws-title">{headline}</h1>
          </div>
          <NamePatch name={state.profile?.name ?? ''} onClick={() => nav.go('more')} />
        </header>

        {stickers.length > 0 ? (
          <div className="sticker-rail">
            <div className="sticker-scroll" ref={scroller} tabIndex={0} aria-label="Up next"
              onKeyDown={e => { if (e.key === 'ArrowRight') scrollBy(1); if (e.key === 'ArrowLeft') scrollBy(-1); }}>
              {stickers.map(({ t, v, d, owner }) => (
                <Sticker key={t.id} task={t} due={d} owner={owner}
                  onOpen={() => nav.open({ kind: 'task', id: t.id })}
                  onDone={() => { update(actions.saveEntry(quickDoneEntry(t, v ? estimateMiles(v) : undefined))); toast(`${t.name} marked done`); }} />
              ))}
            </div>
            {stickers.length > 1 && (
              <div className="rail-btns">
                <button className="icon-btn on-dark" onClick={() => scrollBy(-1)} aria-label="Previous"><IconBack size={20} /></button>
                <button className="icon-btn on-dark" onClick={() => scrollBy(1)} aria-label="Next"><IconChevron size={20} /></button>
              </div>
            )}
          </div>
        ) : (
          <div className="ws-empty">
            <p>Add your home or a vehicle and its upkeep shows up here, soonest first.</p>
            <div className="btn-row">
              <button className="btn light" onClick={() => nav.open({ kind: 'addPlace' })}><IconHome size={20} />Add your home</button>
              <button className="btn light" onClick={() => nav.open({ kind: 'addVehicle' })}><IconCar size={20} />Add a vehicle</button>
            </div>
          </div>
        )}
      </section>

      <div className="page">
        {state.isSample && (
          <div className="notice">
            <p>You're exploring sample data. Clear it when you're ready to add your own home and vehicles.</p>
            <button className="btn secondary small" onClick={() => {
              update(s => ({ ...s, profile: null, places: [], vehicles: [], tasks: [], entries: [], isSample: false, onboarded: false }));
              nav.go('today');
            }}>Clear sample data</button>
          </div>
        )}

        {rows.length > 0 && <SummaryCard />}

        {(state.places.length > 0 || state.vehicles.length > 0) && (
          <section className="block">
            <h2 className="block-title">Your places and vehicles</h2>
            <div className="list">
              {state.places.map(p => (
                <RowLink key={p.id} icon={<IconHome />} title={p.name}
                  sub={plural(state.tasks.filter(t => t.ownerId === p.id).length, 'item') + ' on the schedule'}
                  aside={countFor(p.id)} onClick={() => nav.go('home', p.id)} />
              ))}
              {state.vehicles.map(v => (
                <RowLink key={v.id} icon={<IconCar />} title={v.name}
                  sub={`About ${fmtNum(estimateMiles(v))} ${units}`}
                  aside={countFor(v.id)} onClick={() => nav.go('garage', v.id)} />
              ))}
            </div>
          </section>
        )}

        {!rows.length && !state.isSample && (
          <Empty title="Start with one thing" body="Most people start with the car they drive most, or the furnace filter they keep forgetting." />
        )}

        <AdSlot />
      </div>
    </div>
  );
}
