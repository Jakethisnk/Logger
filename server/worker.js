/**
 * Optional AI endpoint for Logger, as a Cloudflare Worker.
 *
 * Turns on "Read receipt with AI" and "Summarize with AI" in the installed app.
 * Not deployed yet: this is a starting point.
 *
 * Deploy:
 *   1. npm create cloudflare@latest logger-ai   (choose "Hello World" Worker)
 *   2. Replace its src/index.js with this file.
 *   3. npx wrangler secret put ANTHROPIC_API_KEY
 *   4. Set ALLOWED_ORIGIN in wrangler.toml [vars] to your app's URL,
 *      e.g. "https://<your-user>.github.io"
 *   5. npx wrangler deploy
 *   6. Put the Worker URL in public/index.html:
 *      <meta name="logger-ai-endpoint" content="https://logger-ai.<you>.workers.dev">
 *
 * Request body:  { prompt: string, images: string[] (data: URLs) }
 * Response body: { text: string }
 *
 * Before launch, add rate limiting per user (the app's free plan allows 3 scans a month,
 * but a determined user could call this endpoint directly).
 */
const MODEL = 'claude-haiku-5-5';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });

    let body;
    try { body = await request.json(); } catch { return json({ error: 'Bad JSON' }, 400, cors); }
    const prompt = String(body.prompt || '').slice(0, 20000);
    if (!prompt) return json({ error: 'Missing prompt' }, 400, cors);

    const content = [];
    for (const url of (body.images || []).slice(0, 2)) {
      const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(url);
      if (!m || m[2].length * 0.75 > MAX_IMAGE_BYTES) continue;
      content.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
    }
    content.push({ type: 'text', text: prompt });

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 800, messages: [{ role: 'user', content }] }),
    });
    if (!res.ok) return json({ error: `Upstream error ${res.status}` }, 502, cors);
    const data = await res.json();
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return json({ text }, 200, cors);
  },
};

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}
