import React, { useState } from 'react';
import { useStore } from '../store';
import { aiSummary, useAI, writtenSummary } from '../ai';
import { IconSpark } from '../components/Icons';

const cache = new Map<string, string>();

export function SummaryCard({ ownerId }: { ownerId?: string }) {
  const { state } = useStore();
  const ai = useAI();
  const key = ownerId ?? 'all';
  const [aiText, setAiText] = useState<string | null>(cache.get(key) ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    if (!ai) return;
    setBusy(true);
    setErr(null);
    try {
      const t = await aiSummary(ai, state, ownerId);
      cache.set(key, t);
      setAiText(t);
    } catch (e: any) {
      setErr(e?.code === 'rate_limited' ? 'Too many requests right now. Try again in a minute.' : 'The AI summary did not come through. The basic summary above is still current.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="summary" aria-live="polite">
      <h2 className="block-title">{aiText ? 'AI summary' : 'Summary'}</h2>
      <p>{aiText ?? writtenSummary(state, ownerId)}</p>
      {err && <p className="field-error">{err}</p>}
      {ai && (
        <div className="btn-row">
          <button className="btn ai small" onClick={run} disabled={busy} aria-busy={busy}>
            <IconSpark size={18} />{busy ? 'Writing summary…' : aiText ? 'Refresh AI summary' : 'Summarize with AI'}
          </button>
          {aiText && <button className="btn ghost small" onClick={() => { cache.delete(key); setAiText(null); }}>Show basic summary</button>}
        </div>
      )}
    </section>
  );
}
