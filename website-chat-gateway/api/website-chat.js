// Narrow sandbox-only relay. Never accept a destination from the request.
const upstream = 'https://yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm.vercel.app/api/website-chat';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'OPTIONS'].includes(req.method)) return res.status(405).end();
  const id = typeof req.query.id === 'string' ? req.query.id : '';
  const origin = req.headers.origin;
  if (!uuid.test(id) || !origin || !process.env.YOKUBO_SANDBOX_GATEWAY_SECRET) return res.status(404).end();
  const headers = { origin, 'x-vercel-protection-bypass': process.env.YOKUBO_SANDBOX_GATEWAY_SECRET };
  let body;
  if (req.method === 'POST') {
    if (!req.body || typeof req.body !== 'object') return res.status(400).end();
    body = JSON.stringify(req.body);
    if (Buffer.byteLength(body) > 8192) return res.status(413).end();
    headers['content-type'] = 'application/json';
  }
  if (req.method === 'OPTIONS') {
    headers['access-control-request-method'] = 'POST';
    headers['access-control-request-headers'] = 'content-type';
  }
  try {
    const url = new URL(upstream); url.searchParams.set('id', id);
    const result = await fetch(url, { method: req.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(30000) });
    // Forward only the browser permissions returned by the protected service.
    for (const name of ['access-control-allow-origin', 'access-control-allow-methods', 'access-control-allow-headers', 'vary', 'content-type']) {
      const value = result.headers.get(name); if (value) res.setHeader(name, value);
    }
    if (result.status >= 300 && result.status < 400) return res.status(502).end();
    return res.status(result.status).send(await result.text());
  } catch { return res.status(502).json({ error: 'Test chat is temporarily unavailable.' }); }
}

