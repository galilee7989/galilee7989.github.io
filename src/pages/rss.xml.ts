import type { APIRoute } from 'astro';
import { prayletters, sortPrayletters } from '../data/prayletters';
import { contact, siteUrl } from '../data/site';

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = () => {
  const latest = sortPrayletters(prayletters).slice(0, 24);
  const itemsXml = latest
    .map((item) => {
      const link = `${siteUrl}/prayletter/${item.slug}/`;
      const desc = item.summary?.trim() || `${item.title}，歡迎閱讀、下載與一同代禱。`;
      const pubDate = new Date(`${item.slug}-01T00:00:00+08:00`).toUTCString();
      return [
        '    <item>',
        `      <title>${escapeXml(item.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        `      <description>${escapeXml(desc)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(contact.name)} — 禱告信</title>`,
    `    <link>${escapeXml(siteUrl)}/prayletter/</link>`,
    `    <atom:link href="${escapeXml(siteUrl)}/rss.xml" rel="self" type="application/rss+xml" />`,
    '    <description>財團法人基督教加利利傳道會每月禱告信，關心現役士官兵與退除役弟兄姊妹。</description>',
    '    <language>zh-Hant-TW</language>',
    itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
