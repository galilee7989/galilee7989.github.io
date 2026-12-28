import { checkSameOrigin, deletePrayletter, json, readJsonBody, requireAuth } from './_lib.mjs';

function isValidSlug(slug) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(slug);
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return json(res, 405, { error: 'Method not allowed' });
  }
  if (!checkSameOrigin(req, res)) return;
  if (!requireAuth(req, res)) return;
  try {
    const body = (await readJsonBody(req)) || {};
    const slug = String(body.slug || '').trim();
    if (!isValidSlug(slug)) return json(res, 400, { error: '月份代碼需為 YYYY-MM' });
    const result = await deletePrayletter(slug);
    return json(res, 200, { ok: true, ...result });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message });
  }
}
