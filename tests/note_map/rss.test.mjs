// 知識の木 段2：配信（RSS）の読み方（あらすじ B14・B19・B20・B22 の並び・B23）
// 期待値は段0 で保存した実物の配信の写しを目で読んで手で書いた
import { describe, expect, test } from 'vitest';
import { NoteMapStop } from '../../scripts/note_map/errors.mjs';
import { normalizeArticleUrl, parseMagazineRss } from '../../scripts/note_map/rss.mjs';
import { item, readFx, rssXml } from './helpers/feeds.mjs';
import { SR } from './helpers/sync_reasons.mjs';
import { tzTest } from './helpers/tz.mjs';

const P = 'https://note.com/farm_eolica/n/';

function feedInvalid(xml) {
  try {
    parseMagazineRss(xml);
  } catch (e) {
    expect(e).toBeInstanceOf(NoteMapStop);
    return e.reason;
  }
  return 'THROWN-NOTHING';
}

describe('実物の写しを読む', () => {
  tzTest('農業DX（25件）：件数・配信の順のまま・先頭と末尾の値・外れ0', () => {
    const { items, skipped } = parseMagazineRss(readFx('rss_agridx_20261217.xml'));
    expect(items).toHaveLength(25);
    expect(skipped).toEqual({});
    expect(items[0]).toEqual({
      id: 'n9b94d881407f',
      url: `${P}n9b94d881407f`,
      title: '栽培ハウスにいかなくてもスマホで気温をチェック！DIYでセンシングからデータを蓄積するまで｜①着手編',
      publishedOn: '2026-12-16',
      publishedAt: Date.UTC(2026, 11, 16, 13, 1, 59),
    });
    expect(items[1].id).toBe('neae4a039c065');
    expect(items[24]).toEqual({
      id: 'n2d6405fb21a2',
      url: `${P}n2d6405fb21a2`,
      title: '【農家自作アプリ全解剖】営農のすべてをデータにしたくて、栽培管理アプリを自分で作った話｜CMS① 全体概要',
      publishedOn: '2026-04-26',
      publishedAt: Date.UTC(2026, 3, 26, 4, 15, 4),
    });
  });
  test('ほかの3つの写し：件数と、配信の順のままの先頭', () => {
    const f = parseMagazineRss(readFx('rss_farmerletter_20261217.xml'));
    const n = parseMagazineRss(readFx('rss_newfarmer_20261217.xml'));
    const p = parseMagazineRss(readFx('rss_podcast_20261217.xml'));
    expect([f.items.length, n.items.length, p.items.length]).toEqual([6, 8, 12]);
    expect(f.items[0].id).toBe('n0fbd44029b94');
    expect(f.items[0].publishedOn).toBe('2026-06-02');
    expect(n.items[0].id).toBe('n045f2ea24b0a');
    expect(p.items[0].id).toBe('ncebac16a3a69');
    expect(p.items[0].title).toBe('【ライブ#15】溝掘り、Apple Watch、Claude、MCP連携（12/10配信）');
  });
});

describe('B14 識別の取り方', () => {
  test('同じ記事は、末尾スラッシュ・?magazine_key=abc・#top・大文字混じりでも同じ識別と URL', () => {
    const want = { id: 'n9b94d881407f', url: `${P}n9b94d881407f` };
    for (const l of [
      `${P}n9b94d881407f`,
      `${P}n9b94d881407f/`,
      `${P}n9b94d881407f?magazine_key=abc`,
      `${P}n9b94d881407f#top`,
      `${P}n9b94d881407f/?magazine_key=abc#top`,
      `${P}N9B94D881407F`,
    ]) {
      expect(normalizeArticleUrl(l), l).toEqual(want);
    }
  });
  test('形が違うものは null（別の場所・別のアカウント・識別の桁／文字・マガジンの URL・空）', () => {
    for (const l of [
      'https://example.com/x',
      'https://note.com/other_acct/n/n9b94d881407f',
      'https://note.com/farm_eolica_fake/n/n9b94d881407f',
      `${P}n9b94d88140`,
      `${P}n9b94d881407f0`,
      `${P}nzzzzzzzzzzzz`,
      'https://note.com/farm_eolica/m/mbcb8d61660c8',
      'https://note.com/farm_eolica/n/',
      '',
    ]) {
      expect(normalizeArticleUrl(l), JSON.stringify(l)).toBeNull();
    }
  });
  test('配信の中でも同じ：同じ記事の別表記は先の1件だけ・形が違う項目はその1件だけ外して数える（全体は止めない）', () => {
    const xml = rssXml([
      { id: 'n9b94d881407f', title: '先の1件', pubDate: 'Wed, 16 Dec 2026 22:01:59 +0900' },
      { id: 'x', title: '同じ記事の別表記', pubDate: 'Tue, 15 Dec 2026 10:00:00 +0900', link: `${P}N9B94D881407F/?magazine_key=abc` },
      { id: 'x', title: '別の場所', pubDate: 'Tue, 15 Dec 2026 10:00:00 +0900', link: 'https://example.com/x' },
      { id: 'x', title: '別のアカウント', pubDate: 'Tue, 15 Dec 2026 10:00:00 +0900', link: 'https://note.com/other_acct/n/n111111111111' },
      { id: 'n222222222222', title: '正常な別の記事', pubDate: 'Mon, 14 Dec 2026 10:00:00 +0900' },
    ]);
    const { items, skipped } = parseMagazineRss(xml);
    expect(items.map((i) => [i.id, i.title])).toEqual([
      ['n9b94d881407f', '先の1件'],
      ['n222222222222', '正常な別の記事'],
    ]);
    expect(skipped).toEqual({ feed_item_url_invalid: 2 }); // 重複は外した数に入れない（同じ記事の別表記）
  });
});

describe('B20 題の記号', () => {
  test('実体参照を戻す（&amp; &lt; &gt; &quot; &apos; と数値）・<b> は消さずに残す', () => {
    const xml = rssXml([
      { id: 'n111111111111', titleRaw: 'A &amp; B', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n222222222222', titleRaw: '&lt;b&gt;太字&lt;/b&gt; &quot;引用&quot; &apos;単&apos; &#12354;&#x3044;', pubDate: 'Wed, 16 Dec 2026 09:00:00 +0900' },
    ]);
    expect(parseMagazineRss(xml).items.map((i) => i.title)).toEqual(['A & B', '<b>太字</b> "引用" \'単\' あい']);
  });
  test('CDATA はそのまま（&amp; も <b> も触らない）', () => {
    const xml = rssXml([{ id: 'n111111111111', titleRaw: '<![CDATA[A &amp; B <b>太字</b> & C]]>', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' }]);
    expect(parseMagazineRss(xml).items[0].title).toBe('A &amp; B <b>太字</b> & C');
  });
});

describe('題の長さ（§4.4-17 と同じ考え方）', () => {
  test('空・200字超は1件だけ外して数える・200字ちょうどは通る（境目の両側）', () => {
    const xml = rssXml([
      { id: 'n111111111111', title: 'あ'.repeat(200), pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n222222222222', title: 'あ'.repeat(201), pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n333333333333', title: '', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n444444444444', title: '   ', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n555555555555', title: '正常', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
    ]);
    const { items, skipped } = parseMagazineRss(xml);
    expect(items.map((i) => i.id)).toEqual(['n111111111111', 'n555555555555']);
    expect(skipped).toEqual({ feed_item_title_invalid: 3 });
  });
});

describe('B23 公開日の異常', () => {
  tzTest('pubDate が欠けている・壊れている項目は1件だけ外して数える。asOf より先の日付はここでは外さない', () => {
    const xml = rssXml([
      { id: 'n111111111111', title: '日付なし', pubDate: undefined },
      { id: 'n222222222222', title: '壊れた日付', pubDate: 'あした' },
      { id: 'n333333333333', title: '先の日付', pubDate: 'Sat, 19 Dec 2030 10:00:00 +0900' },
      { id: 'n444444444444', title: '正常', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
    ]);
    const { items, skipped } = parseMagazineRss(xml);
    expect(items.map((i) => [i.id, i.publishedOn])).toEqual([
      ['n333333333333', '2030-12-19'],
      ['n444444444444', '2026-12-16'],
    ]);
    expect(skipped).toEqual({ feed_item_date_invalid: 2 });
  });
});

describe('B22 並び', () => {
  test('配信の順のまま返す（新しい順でない配信でも並べ替えない。選ぶのは組み立て側）', () => {
    const xml = rssXml([
      { id: 'n111111111111', title: '古い', pubDate: 'Mon, 01 Dec 2026 10:00:00 +0900' },
      { id: 'n222222222222', title: '新しい', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n333333333333', title: '中', pubDate: 'Wed, 09 Dec 2026 10:00:00 +0900' },
    ]);
    expect(parseMagazineRss(xml).items.map((i) => i.id)).toEqual(['n111111111111', 'n222222222222', 'n333333333333']);
  });
  test('項目が0件の正しい配信は、止めずに空で返す（0件で止めるのは通し側）', () => {
    expect(parseMagazineRss(rssXml([]))).toEqual({ items: [], skipped: {} });
  });
});

describe('RSS でない入力は feed_invalid で止まる（ボット対策の画面・壊れた XML）', () => {
  const good = rssXml([{ id: 'n111111111111', title: 'a', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' }]);
  const cases = {
    'HTML（ボット対策の画面）': '<!DOCTYPE html><html><head><title>Just a moment...</title></head><body>checking</body></html>',
    '空の文字列': '',
    'JSON': '{"error":"rate limited"}',
    'channel が無い': '<?xml version="1.0"?><rss version="2.0"></rss>',
    '</rss> で終わらない（途中で切れた）': good.slice(0, good.indexOf('</channel>')),
    '項目の開きと閉じの数が合わない': good.replace('    </item>', ''),
    'rss の根が無い': good.replace(/<rss[^>]*>/, '<feed>').replace('</rss>', '</feed>'),
  };
  for (const [name, xml] of Object.entries(cases)) {
    test(`${name}`, () => expect(feedInvalid(xml)).toBe(SR.feedInvalid));
  }
  test('相方：正しい配信は止まらない（全部が止まる入力ではない）', () => {
    expect(parseMagazineRss(good).items).toHaveLength(1);
    expect(item({ id: 'n111111111111', title: 'a', pubDate: 'x' })).toContain('<item>'); // 材料の道具が生きている
  });
});
