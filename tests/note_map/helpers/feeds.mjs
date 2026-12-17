// 配信（note の RSS）の材料：段0 の実物の写し・合成の配信・URL→応答の偽の fetchFeed
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FX = path.join(HERE, '..', 'fixtures');
export const readFx = (name) => fs.readFileSync(path.join(FX, name), 'utf8');

export const AGRIDX_URL = 'https://note.com/farm_eolica/m/mbcb8d61660c8/rss'; // 手で書いた（実装の定数から写さない）
// ほかの読みものの配信の URL＝マガジンの URL＋/rss
export const OTHERS_RSS = Object.freeze({
  'weekly-diary': 'https://note.com/farm_eolica/m/m000000000001/rss',
  podcast: 'https://note.com/farm_eolica/m/mb670c1f8b368/rss',
  'new-farmer': 'https://note.com/farm_eolica/m/m81b58536cf27/rss',
  honne: 'https://note.com/farm_eolica/m/m000000000002/rss',
  'farmer-letter': 'https://note.com/farm_eolica/m/m55c7e4d169fb/rss',
});

export function item({ id, title, pubDate, link, titleRaw }) {
  const l = link ?? `https://note.com/farm_eolica/n/${id}`;
  return [
    '    <item>',
    `      <title>${titleRaw ?? title}</title>`,
    '      <media:thumbnail></media:thumbnail>',
    '      <description><![CDATA[]]></description>',
    pubDate === undefined ? '' : `      <pubDate>${pubDate}</pubDate>`,
    `      <link>${l}</link>`,
    `      <guid>${l}</guid>`,
    '    </item>',
  ]
    .filter((x) => x !== '')
    .join('\n');
}

export function rssXml(items, channelTitle = '合成のマガジン') {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss xmlns:webfeeds="http://webfeeds.org/rss/1.0" xmlns:note="https://note.com" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" version="2.0">',
    '  <channel>',
    `    <title>${channelTitle}</title>`,
    '    <language>ja</language>',
    ...items.map((i) => (typeof i === 'string' ? i : item(i))),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

// 合成の2つ（ウィークリーダイアリー・本音の独り言ノートは段0 で写しを採っていない）
// ウィークリーダイアリー：わざと新しい順に並べない（一番新しいのは 12/13 の1本）
export const WEEKLY_NEWEST = Object.freeze({
  title: 'ウィークリーダイアリー 12月第2週',
  url: 'https://note.com/farm_eolica/n/nd1d1d1d1d1d1',
  publishedOn: '2026-12-13',
});
export const weeklyXml = () =>
  rssXml(
    [
      { id: 'nd2d2d2d2d2d2', title: 'ウィークリーダイアリー 12月第1週', pubDate: 'Sun, 06 Dec 2026 20:00:00 +0900' },
      { id: 'nd1d1d1d1d1d1', title: WEEKLY_NEWEST.title, pubDate: 'Sun, 13 Dec 2026 20:00:00 +0900' },
      { id: 'nd3d3d3d3d3d3', title: 'ウィークリーダイアリー 11月第4週', pubDate: 'Sun, 29 Nov 2026 20:00:00 +0900' },
    ],
    'FarmEolica Weekly Diary',
  );
export const HONNE_NEWEST = Object.freeze({
  title: '本音の独り言 AIと畑の距離について',
  url: 'https://note.com/farm_eolica/n/ne1e1e1e1e1e1',
  publishedOn: '2026-11-22',
});
export const honneXml = () =>
  rssXml(
    [
      { id: 'ne1e1e1e1e1e1', title: HONNE_NEWEST.title, pubDate: 'Sun, 22 Nov 2026 07:00:00 +0900' },
      { id: 'ne2e2e2e2e2e2', title: '本音の独り言 冬の畑', pubDate: 'Fri, 20 Nov 2026 22:30:00 +0900' },
    ],
    '本音の独り言ノート',
  );

export function defaultFeedMap() {
  return {
    [AGRIDX_URL]: { status: 200, text: readFx('rss_agridx_20261217.xml') },
    [OTHERS_RSS['weekly-diary']]: { status: 200, text: weeklyXml() },
    [OTHERS_RSS.podcast]: { status: 200, text: readFx('rss_podcast_20261217.xml') },
    [OTHERS_RSS['new-farmer']]: { status: 200, text: readFx('rss_newfarmer_20261217.xml') },
    [OTHERS_RSS.honne]: { status: 200, text: honneXml() },
    [OTHERS_RSS['farmer-letter']]: { status: 200, text: readFx('rss_farmerletter_20261217.xml') },
  };
}

// 本物の写しの農業DX の配信の、ある項目の中身を1か所だけ書き換える（置換前の文字列がちょうど1か所あることを確かめる）
export function replaceOnce(text, from, to) {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`テスト側の誤り：置換前の文字列が ${n} か所ある（1か所のはず）：${from}`);
  return text.replace(from, to);
}
// 農業DX の配信の終わりに項目を足す
export function appendItems(xml, items) {
  return replaceOnce(xml, '  </channel>', `${items.map((i) => (typeof i === 'string' ? i : item(i))).join('\n')}\n  </channel>`);
}

// URL → 応答の偽の fetchFeed。値は {status,text}／Error（投げる）／関数（呼ばれて応答か例外）。未登録の URL は 404
export function makeFetchFeed(map) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const v = map[url];
    if (v === undefined) return { status: 404, text: '' };
    if (v instanceof Error) throw v;
    if (typeof v === 'function') return v(url);
    return v;
  };
  fn.calls = calls;
  return fn;
}
