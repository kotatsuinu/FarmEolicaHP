// 配信（note のマガジンの RSS）の読み方。素の文字列処理だけ（依存なし）
// RSS でなければ止まる（feed_invalid）。項目の不備は、その1件だけ外して種類ごとに数える
import { NOTE_MAP_SYNC_STOP_REASONS as S, NoteMapStop } from './errors.mjs';
import { pubDateToEpoch, pubDateToJst } from './dates.mjs';
import { TITLE_MAX } from './validate.mjs';

const ARTICLE_LINK = /^https:\/\/note\.com\/farm_eolica\/n\/([0-9A-Za-z]+)\/?(?:[?#].*)?$/;
const ARTICLE_ID = /^n[0-9a-f]{12}$/;
const CDATA = /^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/;

function invalid() {
  return new NoteMapStop(S.feed_invalid, S.feed_invalid);
}

// 記事の URL → { id, url }。note の記事の形に直せなければ null
export function normalizeArticleUrl(link) {
  if (typeof link !== 'string') return null;
  const m = ARTICLE_LINK.exec(link.trim());
  if (!m) return null;
  const id = m[1].toLowerCase();
  if (!ARTICLE_ID.test(id)) return null;
  return { id, url: `https://note.com/farm_eolica/n/${id}` };
}

function decodeEntities(s) {
  return s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (whole, name) => {
    switch (name) {
      case 'amp': return '&';
      case 'lt': return '<';
      case 'gt': return '>';
      case 'quot': return '"';
      case 'apos': return "'";
      default: {
        const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        if (!Number.isInteger(code) || code < 1 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return whole;
        return String.fromCodePoint(code);
      }
    }
  });
}

// 項目の中の1つの要素の文字列。CDATA ならそのまま、そうでなければ実体参照を戻す。無ければ null
function textOf(block, tag) {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(block);
  if (!m) return null;
  const c = CDATA.exec(m[1]);
  if (c) return c[1];
  return decodeEntities(m[1]).trim();
}

export function parseMagazineRss(xml) {
  if (typeof xml !== 'string') throw invalid();
  const text = xml.trim();
  if (!/<rss[\s>]/.test(text) || !/<channel[\s>]/.test(text) || !text.includes('</channel>') || !text.endsWith('</rss>')) throw invalid();
  const opens = (text.match(/<item[\s>]/g) ?? []).length;
  const closes = (text.match(/<\/item>/g) ?? []).length;
  if (opens !== closes) throw invalid();

  const items = [];
  const skipped = {};
  const seen = new Set();
  const skip = (kind) => {
    skipped[kind] = (skipped[kind] ?? 0) + 1;
  };
  for (const [block] of text.matchAll(/<item[\s>][\s\S]*?<\/item>/g)) {
    const norm = normalizeArticleUrl(textOf(block, 'link'));
    if (!norm) {
      skip('feed_item_url_invalid');
      continue;
    }
    const title = textOf(block, 'title');
    if (title === null || title.trim() === '' || [...title].length > TITLE_MAX) {
      skip('feed_item_title_invalid');
      continue;
    }
    const pub = textOf(block, 'pubDate');
    const publishedOn = pub === null ? null : pubDateToJst(pub);
    const publishedAt = pub === null ? null : pubDateToEpoch(pub);
    if (publishedOn === null || publishedAt === null) {
      skip('feed_item_date_invalid');
      continue;
    }
    if (seen.has(norm.id)) continue; // 同じ記事の別表記は先の1件だけ（外した数には入れない）
    seen.add(norm.id);
    items.push({ id: norm.id, url: norm.url, title, publishedOn, publishedAt });
  }
  return { items, skipped };
}
