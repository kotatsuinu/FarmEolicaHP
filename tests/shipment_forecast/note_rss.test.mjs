// デジタル名刺 /sekiguchi/ の「最近のこと」：note RSS のパース
// フィクスチャは 2026-12-07 に実際の RSS（https://note.com/farm_eolica/rss）から取り、3件に削ったもの
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { fallbackNoteItems, formatPubDate, parseNoteRss } from '../../src/lib/noteRss.ts';

const xml = readFileSync(new URL('./fixtures/note_rss_sample.xml', import.meta.url), 'utf8');

describe('parseNoteRss', () => {
  test('新しい順に2件。題・リンク・日付・サムネイルが入る', () => {
    const items = parseNoteRss(xml, 2);
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('【農家自作アプリ全解剖】育てた花を、雰囲気ではなく数字で売れるようにしたかった｜CMS③ 収穫・出荷管理');
    expect(items[0].link).toBe('https://note.com/farm_eolica/n/nba454fddc869');
    expect(items[0].date).toBe('2026.12.02');
    expect(items[0].image).toMatch(/^https:\/\/assets\.st-note\.com\//);
    expect(items[1].title).toContain('FE Weekly Diary #21');
  });

  test('チャンネル自身の題（FE_sekiguchi）は記事として拾わない', () => {
    expect(parseNoteRss(xml, 10).map((i) => i.title)).not.toContain('FE_sekiguchi');
    expect(parseNoteRss(xml, 10)).toHaveLength(3);
  });

  test('並びが新しい順でなくても pubDate で並べ直す', () => {
    const items = xml.match(/<item>[\s\S]*?<\/item>/g);
    const shuffled = `<rss><channel>${[items[2], items[0], items[1]].join('')}</channel></rss>`;
    expect(parseNoteRss(shuffled, 2).map((i) => i.date)).toEqual(['2026.12.02', '2026.12.02']);
    expect(parseNoteRss(shuffled, 3)[2].date).toBe('2026.11.28');
  });

  test('CDATA でない題は実体参照を戻す', () => {
    const x = '<rss><channel><item><title>A &amp; B</title><link>https://x/1</link><pubDate>Sat, 28 Nov 2026 08:08:34 +0900</pubDate></item></channel></rss>';
    expect(parseNoteRss(x)[0]).toEqual({ title: 'A & B', link: 'https://x/1', date: '2026.11.28' });
  });

  test('item が無い・壊れた文字列は空配列', () => {
    expect(parseNoteRss('<rss><channel></channel></rss>')).toEqual([]);
    expect(parseNoteRss('')).toEqual([]);
  });
});

describe('formatPubDate', () => {
  test('日本時間の YYYY.MM.DD', () => {
    expect(formatPubDate('Sat, 05 Dec 2026 08:00:00 +0900')).toBe('2026.12.05');
    // UTC では前日でも日本時間では翌日
    expect(formatPubDate('Fri, 04 Dec 2026 20:00:00 +0000')).toBe('2026.12.05');
  });
  test('読めない日付は空文字', () => {
    expect(formatPubDate('')).toBe('');
    expect(formatPubDate('not a date')).toBe('');
  });
});

describe('fallbackNoteItems', () => {
  test('2件・日付なし・note のリンク', () => {
    const items = fallbackNoteItems();
    expect(items).toHaveLength(2);
    for (const i of items) {
      expect(i.date).toBe('');
      expect(i.link).toMatch(/^https:\/\/note\.com\//);
    }
  });
});
