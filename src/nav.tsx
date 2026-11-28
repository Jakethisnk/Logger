import React, { createContext, useContext } from 'react';
import type { LogEntry } from './types';

export type Tab = 'today' | 'home' | 'garage' | 'logbook' | 'more';

export type SheetState =
  | { kind: 'log'; ownerId?: string; taskIds?: string[]; entry?: LogEntry }
  | { kind: 'task'; id: string }
  | { kind: 'entry'; id: string }
  | { kind: 'addTask'; ownerId: string }
  | { kind: 'addPlace' }
  | { kind: 'addVehicle' }
  | { kind: 'editOwner'; id: string }
  | { kind: 'odometer'; id: string };

export interface Nav {
  tab: Tab;
  detailId: string | null;
  go: (tab: Tab, detailId?: string) => void;
  open: (s: SheetState) => void;
  close: () => void;
}

export const NavCtx = createContext<Nav | null>(null);

export function useNav(): Nav {
  const n = useContext(NavCtx);
  if (!n) throw new Error('Nav missing');
  return n;
}

const TABS: Tab[] = ['today', 'home', 'garage', 'logbook', 'more'];

/** Routes live in a plain #hash: #today, #garage, #garage-<id>, ... */
export function parseHash(h: string): { tab: Tab; detailId: string | null } {
  const raw = h.replace(/^#/, '');
  const m = /^(home|garage)-([a-z0-9]+)$/.exec(raw);
  if (m) return { tab: m[1] as Tab, detailId: m[2] };
  return { tab: (TABS as string[]).includes(raw) ? (raw as Tab) : 'today', detailId: null };
}

export function hashFor(tab: Tab, detailId?: string | null): string {
  return detailId ? `#${tab}-${detailId}` : `#${tab}`;
}

export function AppBar({ title, back, actions, sub }: { title: string; back?: () => void; actions?: React.ReactNode; sub?: string }) {
  return (
    <header className="appbar">
      {back && <button className="icon-btn" onClick={back} aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>}
      <div className="appbar-text">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="appbar-actions">{actions}</div>}
    </header>
  );
}
