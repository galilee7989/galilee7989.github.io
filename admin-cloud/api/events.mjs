import { checkSameOrigin, json, listEvents, readJsonBody, requireAuth, saveEvents } from './_lib.mjs';

function normalizeEvent(raw) {
  const title = String(raw?.title || '').trim().slice(0, 120);
  if (!title) return null;
  const date = String(raw?.date || '').trim().slice(0, 80);
  const location = String(raw?.location || '').trim().slice(0, 120);
  const description = String(raw?.description || '').trim().slice(0, 500);
  const url = String(raw?.url || '').trim().slice(0, 500);
  if (url && !/^https?:\/\//i.test(url)) {
    const err = new Error(`活動「${title}」的報名網址必須以 https:// 或 http:// 開頭`);
    err.status = 400;
    throw err;
  }
  return {
    title,
    ...(date ? { date } : {}),
    ...(location ? { location } : {}),
    ...(description ? { description } : {}),
    ...(url ? { url } : {}),
  };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!requireAuth(req, res)) return;
    try {
      const events = await listEvents();
      return json(res, 200, { events });
    } catch (error) {
      return json(res, error.status || 500, { error: error.message });
    }
  }
  if (req.method === 'POST') {
    if (!checkSameOrigin(req, res)) return;
    if (!requireAuth(req, res)) return;
    try {
      const body = (await readJsonBody(req)) || {};
      if (!Array.isArray(body.events)) return json(res, 400, { error: '活動資料格式錯誤' });
      if (body.events.length > 50) return json(res, 400, { error: '最多可同時管理 50 筆活動' });
      const events = [];
      for (const item of body.events) {
        const clean = normalizeEvent(item);
        if (clean) events.push(clean);
      }
      const result = await saveEvents(events);
      return json(res, 200, { ok: true, events, ...result });
    } catch (error) {
      return json(res, error.status || 500, { error: error.message });
    }
  }
  return json(res, 405, { error: 'Method not allowed' });
}
