import { checkSameOrigin, decodePdf, getPrayletter, json, publishPrayletter, readJsonBody, requireAuth } from './_lib.mjs';

function isValidSlug(slug) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(slug);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!checkSameOrigin(req, res)) return;
  if (!requireAuth(req, res)) return;
  try {
    const body = (await readJsonBody(req)) || {};
    const slug = String(body.slug || '').trim();
    if (!isValidSlug(slug)) return json(res, 400, { error: '月份代碼需為 YYYY-MM' });

    const hasPdf = Boolean(body.pdfBase64 && String(body.pdfBase64).trim());
    let pdfBuffer = null;
    let existing = null;

    if (hasPdf) {
      pdfBuffer = decodePdf(body.pdfBase64);
      if (!pdfBuffer) return json(res, 400, { error: '請上傳有效的 PDF 檔案' });
    } else {
      existing = await getPrayletter(slug);
      if (!existing) return json(res, 400, { error: '新增月份時請上傳有效的 PDF 檔案' });
    }

    const [year, month] = slug.split('-');
    const summary = String(body.summary || '').trim().slice(0, 200);
    const pdfPath = hasPdf
      ? `/prayletters/${year}/${year}${month}.pdf`
      : existing.pdf;

    const entry = {
      title: String(body.title || `${year}年${month}月禱告信`).trim(),
      slug,
      // 一律由月份代碼推導成該月 1 日，不採用使用者輸入的日期
      date: `${year}-${month}-01`,
      pdf: pdfPath,
      ...(summary ? { summary } : {}),
      originalUrl: existing?.originalUrl || '',
    };

    const result = await publishPrayletter({
      entry,
      pdfBase64: pdfBuffer ? pdfBuffer.toString('base64') : null,
    });
    return json(res, 200, { ok: true, entry, metadataOnly: !hasPdf, ...result });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message });
  }
}
