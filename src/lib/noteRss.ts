/**
 * note の RSS から最新記事を取る（ビルド時専用）。
 * パースは純粋関数 parseNoteRss に分け、取得の失敗・0件は SITE_CONFIG.noteMagazines の固定2件にもどす。
 */
import { SITE_CONFIG } from '../config/site';

export interface NoteItem {
  title: string;
  link: string;
  /** 「2026.12.05」形式。フォールバックでは空文字 */
  date: string;
  image?: string;
}

export const NOTE_RSS_URL = 'https://note.com/farm_eolica/rss';

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** タグ内の文字を取り出す。CDATA ならそのまま、そうでなければ実体参照を戻す */
function tagText(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  if (!m) return '';
  const raw = m[1].trim();
  const cdata = raw.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  return (cdata ? cdata[1] : decodeEntities(raw)).trim();
}

/** RFC822 の pubDate を日本時間の「YYYY.MM.DD」に。読めなければ空文字 */
export function formatPubDate(pubDate: string): string {
  const t = Date.parse(pubDate);
  if (Number.isNaN(t)) return '';
  const jst = new Date(t + 9 * 60 * 60 * 1000);
  const y = jst.getUTCFullYear();
  const mo = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}.${mo}.${d}`;
}

/** RSS 文字列から新しい順に limit 件。item が無ければ空配列 */
export function parseNoteRss(xml: string, limit = 2): NoteItem[] {
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const items = blocks
    .map((b) => {
      const title = tagText(b, 'title');
      const link = tagText(b, 'link');
      const pub = tagText(b, 'pubDate');
      const image = tagText(b, 'media:thumbnail');
      return { title, link, pub, time: Date.parse(pub), image };
    })
    .filter((i) => i.title && i.link);
  items.sort((a, b) => (Number.isNaN(b.time) ? 0 : b.time) - (Number.isNaN(a.time) ? 0 : a.time));
  return items.slice(0, limit).map((i) => ({
    title: i.title,
    link: i.link,
    date: formatPubDate(i.pub),
    ...(i.image ? { image: i.image } : {}),
  }));
}

/** 取得できないときの固定2件（日付なし） */
export function fallbackNoteItems(): NoteItem[] {
  const { farmerLetter, agriDX } = SITE_CONFIG.noteMagazines;
  return [farmerLetter, agriDX].map((m) => ({
    title: m.title,
    link: m.url,
    date: '',
    image: m.image,
  }));
}

/** ビルド時に note の最新2件を取る。5秒で打ち切り、失敗・0件ならフォールバック */
export async function fetchLatestNotes(limit = 2): Promise<NoteItem[]> {
  try {
    const res = await fetch(NOTE_RSS_URL, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return fallbackNoteItems();
    const items = parseNoteRss(await res.text(), limit);
    return items.length > 0 ? items : fallbackNoteItems();
  } catch {
    return fallbackNoteItems();
  }
}
