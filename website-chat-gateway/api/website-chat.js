import { GET, POST, OPTIONS } from '../chat-service.js';

// Dedicated sandbox service: no access to the protected YOKUBO deployment.
export default async function handler(req, res) {
  if (!['GET', 'POST', 'OPTIONS'].includes(req.method)) return res.status(405).end();
  const id = typeof req.query.id === 'string' ? req.query.id : '';
  const url = new URL('https://sandbox-gateway.invalid/api/website-chat');
  url.searchParams.set('id', id);
  const headers = new Headers();
  for (const name of ['origin', 'sec-fetch-site', 'x-vercel-forwarded-for', 'content-type']) {
    const value = req.headers[name]; if (typeof value === 'string') headers.set(name, value);
  }
  let body;
  if (req.method === 'POST') {
    if (!req.body || typeof req.body !== 'object') return res.status(400).end();
    body = JSON.stringify(req.body);
    if (Buffer.byteLength(body) > 8192) return res.status(413).end();
  }
  try {
    const request = new Request(url, { method: req.method, headers, body });
    const response = await ({ GET, POST, OPTIONS })[req.method](request);
    for (const name of ['access-control-allow-origin', 'access-control-allow-methods', 'access-control-allow-headers', 'vary', 'content-type', 'cache-control']) {
      const value = response.headers.get(name); if (value) res.setHeader(name, value);
    }
    const content = await response.text();
    return response.status === 204 ? res.status(204).end() : res.status(response.status).send(content);
  } catch { return res.status(502).json({ error: 'Test chat is temporarily unavailable.' }); }
}

