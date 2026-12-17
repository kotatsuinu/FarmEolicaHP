// 知識の木 段2：通し（取る → 組み立て → 検査 → 書く → publish）。あらすじ B1・B3〜B5・B7〜B14・B19〜B26・B28 と SR0・SR1
// 期待値は、配信の写し・材料の名簿・あらすじの表から手で書いた（実装の出力・定数から写さない）
// B12 は「段2：偽の publish」で確かめる。本物の git の bare リモートに着いたことは段3
import fsp from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { NOTE_MAP_STOP_REASONS, NOTE_MAP_SYNC_STOP_REASONS } from '../../scripts/note_map/errors.mjs';
import { parseRemoveIds } from '../../scripts/note_map/run.mjs';
import { validateRoster } from '../../scripts/note_map/validate.mjs';
import { fakePng, webp } from './helpers/bytes.mjs';
import { placedExtra } from './helpers/build_input.mjs';
import { AGRIDX_URL, HONNE_NEWEST, OTHERS_RSS, WEEKLY_NEWEST, appendItems, readFx, replaceOnce, rssXml } from './helpers/feeds.mjs';
import { ALL_REASONS } from './helpers/reasons.mjs';
import { ID, base } from './helpers/roster.mjs';
import { ASOF, GENERATED_AT, NOW, normalizeDates, prevRoster, realIo, runCase, stringify } from './helpers/run_env.mjs';
import { PREV_TEXT, STOP_CASES, STOP_CASE_COUNT, WRITE_THEN_FAIL_REASONS } from './helpers/run_stop_cases.mjs';
import { sourceTexts } from './helpers/source.mjs';
import { ALL_SYNC_REASONS, SR } from './helpers/sync_reasons.mjs';
import { cleanupTmp } from './helpers/tmp.mjs';
import { tzTest } from './helpers/tz.mjs';

afterAll(cleanupTmp);

const P = 'https://note.com/farm_eolica/n/';
const X = 'n111111111111';
const NEWS = (id, day, title = '新しく公開した記事') => ({ id, title, pubDate: day });
const dxFeed = (extra) => ({ [AGRIDX_URL]: { status: 200, text: appendItems(readFx('rss_agridx_20261217.xml'), extra) } });
const sortedLogs = (arr) => [...arr].sort();

// ほかの読みものの最新1本（写しを目で読んで手で書いた値。ポッドキャスト・農家通信・新規就農は写しの中で pubDate が一番新しい項目）
const OTHERS_LATEST = {
  'weekly-diary': WEEKLY_NEWEST,
  podcast: { title: '【ライブ#15】溝掘り、Apple Watch、Claude、MCP連携（12/10配信）', url: `${P}ncebac16a3a69`, publishedOn: '2026-12-11' },
  'new-farmer': { title: '書類30項目、融資トラブル、そして覚悟。認定新規就農者になるまでのリアル｜新規就農｜体験談', url: `${P}n045f2ea24b0a`, publishedOn: '2026-02-27' },
  honne: HONNE_NEWEST,
  'farmer-letter': { title: '【トルコキキョウ出荷中】冬越し初挑戦の春。白、ピンク、青紫と、咲いています', url: `${P}n0fbd44029b94`, publishedOn: '2026-06-02' },
};
// テスト側の並べ替え（公開日の新しい順・同日は識別の昇順）
const sortArticles = (arr) => [...arr].sort((a, b) => (a.publishedOn === b.publishedOn ? (a.id < b.id ? -1 : 1) : a.publishedOn < b.publishedOn ? 1 : -1));
function expectedBaseline(asOf = ASOF, generatedAt = GENERATED_AT) {
  const r = base();
  r.asOf = asOf;
  r.generatedAt = generatedAt;
  r.articles = sortArticles(r.articles);
  for (const o of r.others) {
    o.latest = OTHERS_LATEST[o.id];
    o.fetchedOn = asOf;
  }
  return r;
}

describe('SR0・SR1 組み立ての理由の一覧', () => {
  test('SR0 実装の一覧が手書きの13種と同じ（過不足なし）・値は英小文字と _・検査の22種と重ならない', () => {
    expect(ALL_SYNC_REASONS).toHaveLength(13);
    expect(Object.values(NOTE_MAP_SYNC_STOP_REASONS).sort()).toEqual([...ALL_SYNC_REASONS].sort());
    for (const v of ALL_SYNC_REASONS) expect(v).toMatch(/^[a-z_]+$/);
    expect(ALL_SYNC_REASONS.filter((v) => ALL_REASONS.includes(v))).toEqual([]);
    expect(Object.values(NOTE_MAP_STOP_REASONS)).toHaveLength(22); // 検査の22種は変えていない
  });
  test('SR1 手書きの13種が、それぞれどれかの「止まる」入力の狙いになっている（粒度の確認）', () => {
    const covered = new Set([...STOP_CASES.map((c) => c.reason), ...WRITE_THEN_FAIL_REASONS]);
    expect(ALL_SYNC_REASONS.filter((x) => !covered.has(x))).toEqual([]);
  });
});

describe('基準の通し（空振り防止）', () => {
  tzTest('35本の正本＋農業DX の写し25件＋ほかの読みもの5つ → 終了0・35本・全部 placed・new 0・ほかの読みものの最新は手で書いた値', async () => {
    for (const previousText of [null, PREV_TEXT]) {
      const o = await runCase({ previousText });
      expect(o.result).toEqual({ exitCode: 0, reason: null, wrote: true, warnings: {}, staleNew: [] });
      const got = JSON.parse(o.outText);
      expect(got).toEqual(expectedBaseline());
      expect(got.articles).toHaveLength(35);
      expect(got.articles.every((a) => a.state === 'placed')).toBe(true);
      expect(got.articles.filter((a) => a.state === 'new')).toHaveLength(0);
      expect(o.outText).toBe(JSON.stringify(got, null, 2) + '\n'); // 2スペース字下げ＋末尾改行
      expect(validateRoster(got, previousText ? { previous: JSON.parse(previousText) } : {})).toEqual({ ok: true });
      expect(o.outFiles).toEqual(['note_map.json']); // 一時ファイルが残らない
      expect(o.logs).toEqual({ info: ['note_map wrote articles=35 new=0 thumbs=0'], warn: [], error: [] });
      expect(o.publishCalls).toHaveLength(1);
      expect(o.publishCalls[0].outPath).toBe(o.outPath);
      expect(o.publishCalls[0].addedImages).toEqual([]);
      expect(o.remoteText).toBe(o.outText);
    }
  });
  test('今は UTC の時刻で渡す：asOf と generatedAt は日本時間（14:59:59Z＝12-16・15:00:00Z＝12-17）', async () => {
    const a = JSON.parse((await runCase({ now: new Date('2026-12-16T14:59:59Z') })).outText);
    const b = JSON.parse((await runCase({ now: new Date('2026-12-16T15:00:00Z') })).outText);
    expect([a.asOf, a.generatedAt]).toEqual(['2026-12-16', '2026-12-16T23:59:59+09:00']);
    expect([b.asOf, b.generatedAt]).toEqual(['2026-12-17', '2026-12-17T00:00:00+09:00']);
  });
  test('publish を渡さないと TypeError（段2 では空で通る逃げ道を作らない）・now が無効でも TypeError', async () => {
    await expect(runCase({ publish: undefined })).rejects.toThrow(TypeError);
    await expect(runCase({ now: new Date('x') })).rejects.toThrow(TypeError);
    await expect(runCase({ now: '2026-12-18' })).rejects.toThrow(TypeError);
  });
});

describe('B1・B13 べき等・毎日書く', () => {
  tzTest('B1 同じ前回の名簿で2回（今を1分ずらす）：generatedAt を除いてバイト同一', async () => {
    const a = await runCase({ previousText: PREV_TEXT });
    const b = await runCase({ previousText: PREV_TEXT, now: new Date(NOW.getTime() + 60_000) });
    expect(JSON.parse(b.outText).generatedAt).toBe('2026-12-18T06:01:00+09:00');
    const strip = (t) => t.replace(/"generatedAt": "[^"]*"/, '');
    expect(strip(a.outText)).toBe(strip(b.outText));
    expect(a.outText).not.toBe(b.outText);
  });
  tzTest('B1 1回目の出力を前回にして2回目：同じ（generatedAt 以外）', async () => {
    const first = await runCase({ previousText: PREV_TEXT });
    expect(JSON.parse(first.outText).asOf).toBe(ASOF); // 書き換わっている（前のファイルのままで緑にならない）
    const second = await runCase({ previousText: first.outText, now: new Date(NOW.getTime() + 60_000) });
    expect(JSON.parse(second.outText).generatedAt).toBe('2026-12-18T06:01:00+09:00');
    const strip = (t) => t.replace(/"generatedAt": "[^"]*"/, '');
    expect(strip(second.outText)).toBe(strip(first.outText));
  });
  tzTest('B13 昨日と同じ入力で今日の日付：差分は asOf・generatedAt・取れたマガジンの fetchedOn だけ。ファイルは毎日変わる', async () => {
    const day1 = await runCase({ now: new Date('2026-12-16T21:00:00Z'), previousText: null }); // asOf 12-17
    expect(JSON.parse(day1.outText).asOf).toBe('2026-12-17');
    expect(JSON.parse(day1.outText).others.every((o) => o.fetchedOn === '2026-12-17')).toBe(true);
    const day2 = await runCase({ previousText: day1.outText });
    const a = JSON.parse(day1.outText);
    const b = JSON.parse(day2.outText);
    expect(day2.outText).not.toBe(day1.outText);
    expect(b.asOf).toBe('2026-12-18');
    expect(b.others.every((o) => o.fetchedOn === '2026-12-18')).toBe(true);
    expect(normalizeDates(b)).toEqual(normalizeDates(a));
  });
});

describe('B7〜B9・B10〜B11・B21 止まる入力の一覧（全部流す）', () => {
  tzTest('すべて：終了コード1・理由の種類・前の名簿がバイト同一・一時ファイルなし・画像のフォルダ不変・ログは約束の1行だけ・題も URL も出ない。確かめた件数＝手で数えた件数', async () => {
    expect(STOP_CASE_COUNT).toBe(49);
    expect(STOP_CASES).toHaveLength(STOP_CASE_COUNT); // 一覧の消し忘れ・足し忘れに気づく
    expect(new Set(STOP_CASES.map((c) => c.id)).size).toBe(STOP_CASE_COUNT);
    let checked = 0;
    for (const c of STOP_CASES) {
      const o = await runCase({ ...c.opts, imagesPre: { [`${ID.giji2}.webp`]: webp(120) } });
      const want = c.opts.previousText ?? null;
      expect(o.result, c.id).toMatchObject({ exitCode: 1, reason: c.reason, wrote: false });
      expect(o.outText, c.id).toBe(want);
      expect(o.outFiles, c.id).toEqual(want === null ? [] : ['note_map.json']);
      expect(o.imagesAfter, c.id).toEqual(o.imagesBefore);
      expect(o.publishCalls, c.id).toEqual([]);
      expect(o.remoteText, c.id).toBeNull();
      expect(o.ordered, c.id).toEqual([['error', `note_map stopped reason=${c.reason}`]]);
      expect(`${o.allLogs.join('\n')}\n${JSON.stringify(o.result)}`, c.id).not.toMatch(/EXC-MARK|https?:|n[0-9a-f]{12}/);
      checked += 1;
    }
    expect(checked).toBe(STOP_CASE_COUNT); // 途中で抜けて緑にしない
  });
  test('狙いの理由が一覧の中で偏っていない（12種が各1件以上）', () => {
    const reasons = new Set(STOP_CASES.map((c) => c.reason));
    for (const r of ALL_SYNC_REASONS.filter((x) => x !== SR.newUnplaced)) expect(reasons.has(r), r).toBe(true);
  });
  test('B8 相方：配信が1件だけなら通る（冬の0件と取り違えない側ではなく、1件は正常）', async () => {
    const one = rssXml([{ id: ID.eolicaEntry, title: '配信の題', pubDate: 'Tue, 20 Oct 2026 07:47:51 +0900' }]);
    const o = await runCase({ previousText: PREV_TEXT, feedOverrides: { [AGRIDX_URL]: { status: 200, text: one } } });
    expect(o.result).toMatchObject({ exitCode: 0, reason: null, wrote: true });
    expect(JSON.parse(o.outText).articles).toHaveLength(35); // 配信が1件でも正本の35本は残る
  });
  test('B21 書き込みの途中で失敗しても、一時ファイル・半端なファイルを残さない（初回＝前の名簿なしでも）', async () => {
    for (const io of [{ ...realIo, writeFile: async () => { throw new Error('w'); } }, { ...realIo, rename: async () => { throw new Error('r'); } }]) {
      const o = await runCase({ previousText: null, io });
      expect(o.result).toMatchObject({ exitCode: 1, reason: SR.writeFailed });
      expect(o.outFiles).toEqual([]);
    }
  });
});

describe('B10 ほかの読みもの1つの取得失敗は前回値を保つ', () => {
  const keepCase = (fetchedOn) => {
    const p = prevRoster('2026-12-17');
    p.others.find((o) => o.id === 'weekly-diary').fetchedOn = fetchedOn;
    return stringify(p);
  };
  test('3日前（12-15）＝名簿は出る・その1つは前回値と前回の日付・警告は種類だけ・他の4つは今日の値', async () => {
    const o = await runCase({ previousText: keepCase('2026-12-15'), feedOverrides: { [OTHERS_RSS['weekly-diary']]: { status: 500, text: '' } } });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true, warnings: { others_kept: 1 } });
    const got = JSON.parse(o.outText);
    const w = got.others.find((x) => x.id === 'weekly-diary');
    expect(w.latest).toEqual(base().others.find((x) => x.id === 'weekly-diary').latest); // 前回の値（材料の名簿の値）
    expect(w.fetchedOn).toBe('2026-12-15');
    const rest = got.others.filter((x) => x.id !== 'weekly-diary');
    expect(rest.map((x) => [x.id, x.latest, x.fetchedOn])).toEqual(
      ['podcast', 'new-farmer', 'honne', 'farmer-letter'].map((id) => [id, OTHERS_LATEST[id], ASOF]),
    );
    expect(o.logs.warn).toEqual(['note_map kind=others_kept count=1']);
    expect(o.ordered[o.ordered.length - 1][0]).toBe('info'); // 警告は書く前に出す・最後は「書いた」
  });
  test('B22 取れない形はいろいろ（0件の配信・HTML・例外）：どれも前回値を保つ。止めるのは4日前から', async () => {
    for (const res of [{ status: 200, text: rssXml([]) }, { status: 200, text: '<html>Just a moment</html>' }, new TypeError('fetch failed'), { status: 429, text: '' }]) {
      const o = await runCase({ previousText: keepCase('2026-12-16'), feedOverrides: { [OTHERS_RSS['weekly-diary']]: res } });
      expect(o.result, String(res)).toMatchObject({ exitCode: 0, warnings: { others_kept: 1 } });
    }
  });
  test('B10 月またぎ・年またぎ（asOf 2027-01-02）：12-30＝保つ・12-29＝止まる', async () => {
    const now = new Date('2027-01-01T21:00:00Z');
    const prev = (d) => {
      const p = prevRoster('2026-12-31');
      p.others.find((x) => x.id === 'podcast').fetchedOn = d;
      return stringify(p);
    };
    const fail = { [OTHERS_RSS.podcast]: { status: 500, text: '' } };
    expect((await runCase({ now, previousText: prev('2026-12-30'), feedOverrides: fail })).result).toMatchObject({ exitCode: 0, warnings: { others_kept: 1 } });
    expect((await runCase({ now, previousText: prev('2026-12-29'), feedOverrides: fail })).result).toMatchObject({ exitCode: 1, reason: SR.othersStale });
  });
});

describe('B3〜B5 新着・引き継ぎ・placed への切り替わり（通し）', () => {
  test('B3 配信にあって正本に無い記事は new（36本・new 1）。ログの件数も', async () => {
    const o = await runCase({ previousText: PREV_TEXT, feedOverrides: dxFeed([NEWS(X, 'Thu, 17 Dec 2026 10:00:00 +0900')]) });
    expect(o.result).toMatchObject({ exitCode: 0, warnings: {} });
    const got = JSON.parse(o.outText);
    const n = got.articles.filter((a) => a.id === X);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ state: 'new', title: '新しく公開した記事', publishedOn: '2026-12-17', paid: null, price: null, branch: null, unit: null, thumb: null, articleId: null });
    expect(got.articles).toHaveLength(36);
    expect(o.logs.info).toEqual(['note_map wrote articles=36 new=1 thumbs=0']);
  });
  const prevWithNew = () => {
    const p = prevRoster('2026-12-17');
    p.articles.push({ ...base().articles[0], id: X, url: `${P}${X}`, title: '前回の新着', publishedOn: '2026-12-16', paid: null, price: null, state: 'new', branch: null, unit: null, label: null, series: null, from: null, fork: null, articleId: null, thumb: null });
    return stringify(p);
  };
  test('B4 前回 new で、今日の配信にも正本にも無い：残る（黙って消えない）', async () => {
    const o = await runCase({ previousText: prevWithNew() });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true });
    expect(JSON.parse(o.outText).asOf).toBe(ASOF); // 今日の名簿に書き換わっている（前のファイルのままで緑にならない）
    const n = JSON.parse(o.outText).articles.filter((a) => a.id === X);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ state: 'new', title: '前回の新着' });
  });
  test('B5 正本に入った：placed に変わり new 版は残らない・置き場所が入る', async () => {
    const articles = [...JSON.parse(sourceTexts(base()).articlesText), placedExtra(X, { publishedOn: '2026-12-16' })];
    const o = await runCase({ previousText: prevWithNew(), source: { articlesText: JSON.stringify(articles) } });
    expect(o.result).toMatchObject({ exitCode: 0 });
    const n = JSON.parse(o.outText).articles.filter((a) => a.id === X);
    expect(n).toHaveLength(1);
    expect(n[0].state).toBe('placed');
    expect(n[0].branch).toBe('house');
    expect(JSON.parse(o.outText).articles).toHaveLength(36);
  });
});

describe('B14・B19・B23・B26 配信の1件の異常（その1件だけ外して数える）', () => {
  test('B14・B19・B23 URL の形違い・題が空・公開日が壊れ：DX とほかの読みものの合計で数え、全体は止めない。ログは種類と数だけ', async () => {
    const bad = [
      { id: 'x', title: '別の場所', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900', link: 'https://example.com/x' },
      { id: 'n222222222222', title: '', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' },
      { id: 'n333333333333', title: '壊れた日付', pubDate: 'あした' },
    ];
    const pod = appendItems(readFx('rss_podcast_20261217.xml'), [{ id: 'x', title: '別のアカウント', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900', link: 'https://note.com/other_acct/n/n111111111111' }]);
    const o = await runCase({ previousText: PREV_TEXT, feedOverrides: { ...dxFeed(bad), [OTHERS_RSS.podcast]: { status: 200, text: pod } } });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true });
    expect(o.result.warnings).toEqual({ feed_item_url_invalid: 2, feed_item_title_invalid: 1, feed_item_date_invalid: 1 });
    expect(sortedLogs(o.logs.warn)).toEqual(['note_map kind=feed_item_date_invalid count=1', 'note_map kind=feed_item_title_invalid count=1', 'note_map kind=feed_item_url_invalid count=2']);
    expect(JSON.parse(o.outText).articles).toHaveLength(35); // 外した項目は名簿に入らない
    expect(o.allLogs.join('\n')).not.toMatch(/example\.com|other_acct|別の場所/);
  });
  test('B23 公開日が asOf より先：警告して通し、new で入れる（日数の差は0日なので見張りに掛からない）', async () => {
    const o = await runCase({ previousText: PREV_TEXT, feedOverrides: dxFeed([NEWS(X, 'Sat, 19 Dec 2026 10:00:00 +0900')]) });
    expect(o.result).toMatchObject({ exitCode: 0, warnings: { feed_item_date_future: 1 }, staleNew: [] });
    expect(JSON.parse(o.outText).articles.find((a) => a.id === X).publishedOn).toBe('2026-12-19');
  });
  test('B26 正本と配信の公開日が違う：警告の数に出る（止めない）・名簿は正本の日付', async () => {
    const xml = replaceOnce(readFx('rss_agridx_20261217.xml'), 'Wed, 16 Dec 2026 22:01:59 +0900', 'Tue, 15 Dec 2026 22:01:59 +0900');
    const o = await runCase({ previousText: PREV_TEXT, feedOverrides: { [AGRIDX_URL]: { status: 200, text: xml } } });
    expect(o.result).toMatchObject({ exitCode: 0, warnings: { published_mismatch: 1 } });
    expect(JSON.parse(o.outText).articles.find((a) => a.id === ID.measure1).publishedOn).toBe(base().articles.find((a) => a.id === ID.measure1).publishedOn);
    expect(o.logs.warn).toEqual(['note_map kind=published_mismatch count=1']);
  });
});

describe('B12 置き場所の付かない新着の3日の見張り（段2：偽の publish）', () => {
  const C = (day, extra = {}) => ({ previousText: PREV_TEXT, feedOverrides: dxFeed([NEWS(X, day)]), ...extra });
  tzTest('差3日（asOf 12-18・公開 12-15）＝終了0／差4日（12-14）＝名簿・画像を書いて publish を済ませたあと、最後の手順で終了コード1', async () => {
    const ok = await runCase(C('Tue, 15 Dec 2026 10:00:00 +0900'));
    expect(ok.result).toEqual({ exitCode: 0, reason: null, wrote: true, warnings: {}, staleNew: [] });
    const ng = await runCase(C('Mon, 14 Dec 2026 10:00:00 +0900'));
    expect(ng.result).toMatchObject({ exitCode: 1, reason: SR.newUnplaced, wrote: true, staleNew: [X] });
    const got = JSON.parse(ng.outText);
    expect(got.asOf).toBe('2026-12-18'); // 名簿は今日の asOf で書いてある
    expect(got.articles.find((a) => a.id === X).state).toBe('new');
    expect(ng.remoteText).toBe(ng.outText); // 「リモート」に今日の名簿が着いている
    expect(ng.publishCalls).toHaveLength(1);
    expect(ng.logs.error).toEqual(['note_map stopped reason=new_unplaced']);
    expect(ng.outFiles).toEqual(['note_map.json']);
  });
  tzTest('月またぎ・年またぎ（asOf 2027-01-02）：公開 12-30＝差3日＝通る／12-29＝差4日＝失敗', async () => {
    const now = new Date('2027-01-01T21:00:00Z');
    const ok = await runCase(C('Wed, 30 Dec 2026 10:00:00 +0900', { now }));
    expect(ok.result).toMatchObject({ exitCode: 0, staleNew: [] });
    expect(JSON.parse(ok.outText).asOf).toBe('2027-01-02');
    const ng = await runCase(C('Tue, 29 Dec 2026 10:00:00 +0900', { now }));
    expect(ng.result).toMatchObject({ exitCode: 1, reason: SR.newUnplaced, wrote: true, staleNew: [X] });
    expect(ng.remoteText).toBe(ng.outText);
  });
  test('相方：同じ4日前でも正本に入った（placed）なら失敗しない', async () => {
    const articles = [...JSON.parse(sourceTexts(base()).articlesText), placedExtra(X, { publishedOn: '2026-12-14' })];
    const o = await runCase(C('Mon, 14 Dec 2026 10:00:00 +0900', { source: { articlesText: JSON.stringify(articles) } }));
    expect(o.result).toEqual({ exitCode: 0, reason: null, wrote: true, warnings: {}, staleNew: [] });
    expect(JSON.parse(o.outText).articles.find((a) => a.id === X).state).toBe('placed');
  });
  test('B17 置き場所が付かない new は、新着に出続けて4日目に失敗する（除外リストを作らない）', async () => {
    const stale = prevRoster('2026-12-17');
    stale.articles.push({ ...base().articles[0], id: X, url: `${P}${X}`, title: '配信から外れた新着', publishedOn: '2026-12-10', paid: null, price: null, state: 'new', branch: null, unit: null, label: null, series: null, from: null, fork: null, articleId: null, thumb: null });
    const o = await runCase({ previousText: stringify(stale) }); // 今日の配信にもう無い（B4）が、前回から引き継ぐ
    expect(o.result).toMatchObject({ exitCode: 1, reason: SR.newUnplaced, staleNew: [X] });
  });
});

describe('B24・B25 見出し画像（通し）', () => {
  const NAMES = (o) => Object.keys(o.imagesAfter).sort();
  test('B24 正本に画像が入った既存の記事：次の朝 thumb が付き、画像のフォルダにコピーされ、publish に渡る', async () => {
    const o = await runCase({ previousText: PREV_TEXT, source: { thumbs: { [ID.measure1]: webp(300) } } });
    expect(o.result).toMatchObject({ exitCode: 0, warnings: {} });
    const got = JSON.parse(o.outText);
    expect(got.articles.find((a) => a.id === ID.measure1).thumb).toBe(`/images/note-map/${ID.measure1}.webp`);
    expect(got.articles.filter((a) => a.thumb !== null)).toHaveLength(1);
    expect(NAMES(o)).toEqual([`${ID.measure1}.webp`]);
    expect(o.publishCalls[0].addedImages.map((p) => path.basename(p))).toEqual([`${ID.measure1}.webp`]);
    expect(o.logs.info).toEqual(['note_map wrote articles=35 new=0 thumbs=1']);
    expect(o.remoteText).toBe(o.outText);
  });
  test('B24 画像が正本から消えた記事：次の朝 thumb が外れる（HP 側に古い画像が残っていても付けない）', async () => {
    const day1 = await runCase({ previousText: PREV_TEXT, source: { thumbs: { [ID.measure1]: webp(300) } } });
    const day2 = await runCase({ previousText: day1.outText, imagesPre: { [`${ID.measure1}.webp`]: webp(300) } });
    expect(day2.result).toMatchObject({ exitCode: 0 });
    expect(JSON.parse(day2.outText).articles.find((a) => a.id === ID.measure1).thumb).toBeNull();
    expect(day2.publishCalls[0].addedImages).toEqual([]);
  });
  test('正本の一覧にあり HP 側にも同名がある：写真あり・上書きしない・added に入れない', async () => {
    const mine = webp(200);
    const o = await runCase({ previousText: PREV_TEXT, imagesPre: { [`${ID.measure1}.webp`]: mine }, source: { thumbs: { [ID.measure1]: webp(300) } } });
    expect(JSON.parse(o.outText).articles.find((a) => a.id === ID.measure1).thumb).toBe(`/images/note-map/${ID.measure1}.webp`);
    expect(o.imagesAfter[`${ID.measure1}.webp`]).toBe(mine.toString('base64'));
    expect(o.publishCalls[0].addedImages).toEqual([]);
  });
  test('B25 81,921 バイト・中身が webp でない・コピー失敗（各1枚）＋正常な2枚：その記事だけ thumb null・警告の数・終了0。正常な画像は付く。名簿の thumb は全部、画像のフォルダに実在', async () => {
    const io = {
      ...realIo,
      copyFile: async (s, d, ...rest) => {
        if (String(d).includes(ID.giji3)) throw new Error('コピー失敗（テストで起こした）');
        return fsp.copyFile(s, d, ...rest);
      },
    };
    const thumbs = { [ID.giji1]: webp(81921), [ID.giji2]: fakePng(200), [ID.giji3]: webp(200), [ID.measure1]: webp(300), [ID.eolicaEntry]: webp(81920) };
    const o = await runCase({ previousText: PREV_TEXT, io, source: { thumbs } });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true, warnings: { thumb_too_large: 1, thumb_not_webp: 1, thumb_copy_failed: 1 } });
    expect(sortedLogs(o.logs.warn)).toEqual(['note_map kind=thumb_copy_failed count=1', 'note_map kind=thumb_not_webp count=1', 'note_map kind=thumb_too_large count=1']);
    const got = JSON.parse(o.outText);
    for (const id of [ID.giji1, ID.giji2, ID.giji3]) expect(got.articles.find((a) => a.id === id).thumb, id).toBeNull();
    for (const id of [ID.measure1, ID.eolicaEntry]) expect(got.articles.find((a) => a.id === id).thumb, id).toBe(`/images/note-map/${id}.webp`);
    const withThumb = got.articles.filter((a) => a.thumb !== null);
    expect(withThumb).toHaveLength(2); // 0件で緑にならない
    for (const a of withThumb) await expect(fsp.stat(path.join(o.imagesDir, path.basename(a.thumb)))).resolves.toBeTruthy(); // 名簿の thumb はすべて実在
    expect(NAMES(o)).toEqual([`${ID.eolicaEntry}.webp`, `${ID.measure1}.webp`].sort());
    expect(o.logs.info).toEqual(['note_map wrote articles=35 new=0 thumbs=2']);
    expect(o.publishCalls[0].addedImages.map((p) => path.basename(p)).sort()).toEqual(NAMES(o));
  });
  test('正本の一覧にあるが取れなかった画像：thumb_fetch_failed を数える（その記事だけ写真なし）', async () => {
    const o = await runCase({
      previousText: PREV_TEXT,
      loadSource: async () => {
        const { fsLoadSource } = await import('./helpers/source.mjs');
        const out = await fsLoadSource({ ...sourceTexts(base()), thumbs: { [ID.measure1]: webp(100) } });
        return { ...out, listedThumbIds: [ID.measure1, ID.giji1] }; // giji1 は一覧にあるが手元に無い
      },
    });
    expect(o.result).toMatchObject({ exitCode: 0, warnings: { thumb_fetch_failed: 1 } });
    expect(JSON.parse(o.outText).articles.find((a) => a.id === ID.giji1).thumb).toBeNull();
    expect(JSON.parse(o.outText).articles.find((a) => a.id === ID.measure1).thumb).not.toBeNull();
  });
  test('正本の一覧の名前が不正な項目（thumb_name_invalid）は loadSource の警告として合算される', async () => {
    const o = await runCase({
      previousText: PREV_TEXT,
      loadSource: async () => {
        const { fsLoadSource } = await import('./helpers/source.mjs');
        const out = await fsLoadSource(sourceTexts(base()));
        return { ...out, warnings: { thumb_name_invalid: 2 } };
      },
    });
    expect(o.result).toMatchObject({ exitCode: 0, warnings: { thumb_name_invalid: 2 } });
    expect(o.logs.warn).toEqual(['note_map kind=thumb_name_invalid count=2']);
  });
});

describe('B28 意図して消す識別の指定', () => {
  const T = ID.measure1;
  const without = () => JSON.stringify(JSON.parse(sourceTexts(base()).articlesText).filter((a) => a.id !== T));
  test('指定した識別だけ名簿から消える（通る）。正本からも消えていて、配信（写し）にはまだある', async () => {
    const o = await runCase({ previousText: PREV_TEXT, removeIds: [T], source: { articlesText: without() } });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true, warnings: {} });
    const got = JSON.parse(o.outText);
    expect(got.articles).toHaveLength(34);
    expect(got.articles.some((a) => a.id === T)).toBe(false); // 配信にあっても new として戻らない
  });
  test('指定なしで1件でも消えれば止まる／指定外も消えれば止まる／空の指定でも止まる', async () => {
    const none = await runCase({ previousText: PREV_TEXT, source: { articlesText: without() } });
    expect(none.result).toMatchObject({ exitCode: 1, reason: 'article_removed' });
    const empty = await runCase({ previousText: PREV_TEXT, removeIds: [], source: { articlesText: without() } });
    expect(empty.result).toMatchObject({ exitCode: 1, reason: 'article_removed' });
    const other = JSON.stringify(JSON.parse(sourceTexts(base()).articlesText).filter((a) => a.id !== T && a.id !== ID.cms4));
    const wide = await runCase({ previousText: PREV_TEXT, removeIds: [T], source: { articlesText: other } });
    expect(wide.result).toMatchObject({ exitCode: 1, reason: 'article_removed' });
    for (const o of [none, empty, wide]) expect(o.outText).toBe(PREV_TEXT);
  });
  test('前回に無い識別・形が違う指定は止まる（無効な指定）', async () => {
    for (const removeIds of [['n000000000000'], ['not-an-id'], [T, 'n000000000000']]) {
      const o = await runCase({ previousText: PREV_TEXT, removeIds, source: { articlesText: without() } });
      expect(o.result, JSON.stringify(removeIds)).toMatchObject({ exitCode: 1, reason: 'remove_id_invalid' });
      expect(o.outText).toBe(PREV_TEXT);
    }
  });
  test('parseRemoveIds：空・空白だけ＝空／空白・カンマ・改行で区切る／順は入力のまま', () => {
    expect(parseRemoveIds('')).toEqual([]);
    expect(parseRemoveIds('  \n ')).toEqual([]);
    expect(parseRemoveIds(undefined)).toEqual([]);
    expect(parseRemoveIds('n9b94d881407f')).toEqual(['n9b94d881407f']);
    expect(parseRemoveIds('n111111111111 n222222222222')).toEqual(['n111111111111', 'n222222222222']);
    expect(parseRemoveIds('n111111111111, n222222222222\nn333333333333\n')).toEqual(['n111111111111', 'n222222222222', 'n333333333333']);
  });
});
