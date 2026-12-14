import { checkSameOrigin, clearSessionCookie, json } from './_lib.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!checkSameOrigin(req, res)) return;
  return json(res, 200, { ok: true }, { 'set-cookie': clearSessionCookie() });
}
