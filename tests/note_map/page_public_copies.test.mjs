// 知識の木 段7：P22 公開リポジトリに置く写しの中身（配信の写し4つ＋名簿の見本）。
// 取引先の実名の語彙：このリポジトリ（FarmEolicaHP）の中を Grep で探したが、実名を検査する既存の語彙は見つからなかった
// （「実名」は出荷予報の「ストックの実名」＝品名の意味の用例だけ）。そのため「本文系の項目が無いこと」で確かめる。
// 実名の一覧はこの公開リポジトリに置かない。
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'fixtures');
const files = () => fs.readdirSync(DIR).sort();
const XMLS = () => files().filter((f) => f.endsWith('.xml'));
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

const ROSTER_ARTICLE_KEYS = [
  'articleId', 'branch', 'fork', 'from', 'id', 'label', 'paid', 'price', 'publishedOn', 'series', 'state', 'thumb', 'title', 'unit', 'url',
];
const BODY_KEY = /^(body|content|description|summary|excerpt|text|html|abstract|lead|note|memo|comment)$/i;
const SECRET = /(api[_-]?key|secret|passw(or)?d|bearer\s|ghp_[A-Za-z0-9]{10,}|xox[abp]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,})/i;
const USER_ID = /(user_?id|userid|creator_?id|uid=)/i;

// ── 判定の道具（陽性の確かめつき）：問題の理由の一覧を返す ──
const stripCdata = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
function xmlProblems(xml) {
  const out = [];
  for (const m of xml.matchAll(/<description>([\s\S]*?)<\/description>/g)) {
    if (stripCdata(m[1]).trim() !== '') out.push('xml-description-not-empty');
  }
  if (/<content:encoded/.test(xml)) out.push('xml-content-encoded');
  if (/<enclosure/.test(xml)) out.push('xml-enclosure');
  for (const tag of ['note:creatorName', 'note:creatorImage', 'media:thumbnail']) {
    for (const m of xml.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))) {
      if (stripCdata(m[1]).trim() !== '') out.push(`xml-${tag}-not-empty`);
    }
  }
  if (SECRET.test(xml)) out.push('secret');
  if (USER_ID.test(xml)) out.push('user-id');
  return [...new Set(out)].sort();
}
function walkKeys(v, visit, trail = '$') {
  if (Array.isArray(v)) v.forEach((x, i) => walkKeys(x, visit, `${trail}[${i}]`));
  else if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) {
      visit(k, `${trail}.${k}`);
      walkKeys(v[k], visit, `${trail}.${k}`);
    }
  }
}
function rosterProblems(text) {
  const out = [];
  const r = JSON.parse(text);
  walkKeys(r, (k) => {
    if (BODY_KEY.test(k)) out.push(`roster-body-key:${k}`);
  });
  for (const a of r.articles ?? []) {
    const extra = Object.keys(a).filter((k) => !ROSTER_ARTICLE_KEYS.includes(k));
    for (const k of extra) out.push(`roster-extra-key:${k}`);
    if ([...String(a.title)].length > 200) out.push('roster-title-too-long');
  }
  if (SECRET.test(text)) out.push('secret');
  if (USER_ID.test(text)) out.push('user-id');
  return [...new Set(out)].sort();
}

describe('P22 対象が在る（空で緑にならない）', () => {
  test('P22 配信の写し4つ＋名簿の見本1つが在る', () => {
    expect(XMLS().length).toBe(4);
    expect(files().includes('roster_first35.json')).toBe(true);
    for (const f of XMLS()) expect(read(f).includes('<item>'), f).toBe(true); // 中身が在る
  });
});

describe('P22 判定の道具が効く（陽性の確かめ・赤の理由まで固定）', () => {
  const clean = `<rss><channel><title>t</title><description></description><item><title>題</title><description><![CDATA[]]></description><pubDate>x</pubDate><link>https://note.com/farm_eolica/n/n000000000001</link><guid>g</guid></item></channel></rss>`;
  test('P22 陽性 説明文を足した配信の写しは「xml-description-not-empty」で赤。足していないものは問題なし', () => {
    expect(xmlProblems(clean)).toEqual([]);
    expect(xmlProblems(clean.replace('<description><![CDATA[]]></description>', '<description><![CDATA[本文の一部です]]></description>'))).toEqual([
      'xml-description-not-empty',
    ]);
    expect(xmlProblems(clean.replace('<pubDate>', '<content:encoded>本文</content:encoded><pubDate>'))).toEqual(['xml-content-encoded']);
    expect(xmlProblems(clean.replace('<guid>', '<note:creatorName>誰か</note:creatorName><guid>'))).toEqual(['xml-note:creatorName-not-empty']);
  });
  test('P22 陽性 鍵・利用者IDらしい文字列は赤（secret／user-id）', () => {
    expect(xmlProblems(`${clean}<!-- api_key=abc -->`)).toEqual(['secret']);
    expect(xmlProblems(`${clean}<!-- userId=123 -->`)).toEqual(['user-id']);
  });
  test('P22 陽性 名簿の見本に説明文の項目を足すと「roster-body-key:description」と「roster-extra-key:description」で赤', () => {
    const r = JSON.parse(read('roster_first35.json'));
    expect(rosterProblems(JSON.stringify(r))).toEqual([]);
    r.articles[0].description = '記事の説明です';
    expect(rosterProblems(JSON.stringify(r))).toEqual(['roster-body-key:description', 'roster-extra-key:description']);
    const r2 = JSON.parse(read('roster_first35.json'));
    r2.articles[0].title = 'あ'.repeat(201);
    expect(rosterProblems(JSON.stringify(r2))).toEqual(['roster-title-too-long']);
  });
});

describe('P22 公開リポジトリに置く写しの中身', () => {
  for (const f of ['rss_agridx_20261217.xml', 'rss_farmerletter_20261217.xml', 'rss_newfarmer_20261217.xml', 'rss_podcast_20261217.xml']) {
    test(`P22 ${f}：説明文・本文・投稿者の名前や画像・鍵・利用者IDが0件（題・URL・公開日・識別だけ）`, () => {
      expect(xmlProblems(read(f))).toEqual([]);
    });
  }
  test('P22 roster_first35.json：本文系の項目が無い・決まった項目だけ・題は200字以内・鍵・利用者IDが0件', () => {
    expect(rosterProblems(read('roster_first35.json'))).toEqual([]);
  });
});
