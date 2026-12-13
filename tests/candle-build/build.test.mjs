// キャンドルの詳しいページ（段4）：本物のビルドを回して、出来上がった HTML を開いて数える。遅い・重い層。
//   流し方: npx vitest run --project candle-build（`npm run test:build` にも入っている）
// ・見本の記録（番号の頭 Tst）は作業用コピー（一時フォルダ）にだけ書く。リポジトリの src/ には書かない
// ・期待値は全部手で書く（あらすじ candle_hp_listing_test_outline.md の各行と、段4の取り決めの表）。src/ の関数・定数は読み込まない
// ・本物のビルドは A-B1・A-B2・A-B3・A-B6(a)・A-B6(b) の5回。D・E-08/09・F-704・C-11・I は A-B1 の出力を共有する
// ・HTML は jsdom で読む（スクリプトは動かさない）
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { JSDOM } from 'jsdom';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { jaAreas, enAreas, plain } from '../english_version/helpers/products_compare.mjs';
import { createWorkCopy, SAMPLE_RECORDS, SAMPLE_SERIES, SAMPLE_PRICES, walkFiles, REPO_ROOT } from './helpers/work_copy.mjs';

// ---------------------------------------------------------------- 手で書いた期待（取り決めの表・付録 A の読み替え）

const NOS = ['Tst-LT-001', 'Tst-LT-002', 'Tst-LT-003', 'Tst-MN-001', 'Tst-LT-004', 'Tst-LT-005', 'Tst-MN-002', 'Tst-LT-006', 'Tst-LT-007', 'Tst-MN-003'];
const SELECTABLE = ['Tst-LT-001', 'Tst-LT-002', 'Tst-LT-004', 'Tst-LT-005', 'Tst-LT-006', 'Tst-MN-001', 'Tst-MN-002']; // 選べる7点
const UNSELECTABLE = ['Tst-LT-003', 'Tst-LT-007', 'Tst-MN-003']; // 選べない3点
// 一覧（入口②）の並び：選べる物が先→シリーズ→形→番号（手計算）
const GRID_ORDER = ['Tst-LT-001', 'Tst-LT-002', 'Tst-MN-001', 'Tst-LT-004', 'Tst-LT-005', 'Tst-MN-002', 'Tst-LT-006', 'Tst-LT-003', 'Tst-LT-007', 'Tst-MN-003'];
// 棚（入口①）：シリーズ（order 順）→形（LT→MN）→物（選べない物は各線の後ろ）
const SHELF_EXPECTED = [
  { series: 'tst-a', forms: [['LT', ['Tst-LT-001', 'Tst-LT-002', 'Tst-LT-003']], ['MN', ['Tst-MN-001']]] },
  { series: 'tst-b', forms: [['LT', ['Tst-LT-004', 'Tst-LT-005']], ['MN', ['Tst-MN-002']]] },
  { series: 'tst-c', forms: [['LT', ['Tst-LT-006', 'Tst-LT-007']], ['MN', ['Tst-MN-003']]] },
];
// 一覧の状態の札（一覧の [data-state-label]）。ここに無い番号（販売中の一点もの5点）には要素が無い
const LABELS = { 'Tst-LT-003': 'お迎え済み', 'Tst-LT-007': 'お迎え済み', 'Tst-MN-003': '今はなし', 'Tst-MN-002': '残りわずか', 'Tst-MN-001': 'あり' };
// 問い合わせ画面に渡す候補（題＝シリーズ名｜形の名前・値段は A-B1 の 2,222／1,100）
const CANDIDATES = {
  'Tst-LT-001': { title: '試験｜ランタン', yen: 2222, selectable: true },
  'Tst-LT-002': { title: '試験｜ランタン', yen: 2222, selectable: true },
  'Tst-LT-003': { title: '試験｜ランタン', yen: 2222, selectable: false },
  'Tst-MN-001': { title: '試験｜ミニキャンドル', yen: 1100, selectable: true },
  'Tst-LT-004': { title: '試験二｜ランタン', yen: 2222, selectable: true },
  'Tst-LT-005': { title: '試験二｜ランタン', yen: 2222, selectable: true },
  'Tst-MN-002': { title: '試験二｜ミニキャンドル', yen: 1100, selectable: true },
  'Tst-LT-006': { title: '試験三｜ランタン', yen: 2222, selectable: true },
  'Tst-LT-007': { title: '試験三｜ランタン', yen: 2222, selectable: false },
  'Tst-MN-003': { title: '試験三｜ミニキャンドル', yen: 1100, selectable: false },
};
// 見本 detail.html の h2（272・286・304・336・346・354・363・368 行）
const H2 = ['作った理由', '使っている材料', '現在の販売中ラインナップ', '種類ごとの説明', '灯して、眺める', '取扱いの注意', 'お届け', 'お問い合わせ'];
const NOT_AN_ORDER = 'お問い合わせは購入のお申し込みではありません。在庫や送料を確かめてから、メールでご案内します。';
const BORDER_SENTENCE = '日が暮れたら、灯します。';
const NIGHT_COLORS = ['#17211D', '#1F2C27', '#3A4A43', '#E3A35F', '#7F9088', '#55675F'];
const EN_PAGE_COUNT = 12; // 同じ写しの `find en -name index.html` の数

// ---------------------------------------------------------------- 道具

const read = (dir, rel) => {
  const p = path.join(dir, rel);
  if (!fs.existsSync(p)) throw new Error(`出来上がりに ${rel} がありません（ビルドの出力フォルダ: ${path.basename(dir)}）`);
  return fs.readFileSync(p, 'utf8');
};
const exists = (dir, rel) => fs.existsSync(path.join(dir, rel));
const countOf = (s, t) => s.split(t).length - 1;
const docCache = new Map();
function docOf(dir, rel) {
  const key = path.join(dir, rel);
  if (!docCache.has(key)) {
    expect(fs.existsSync(key), `出来上がりに ${rel} がありません`).toBe(true);
    docCache.set(key, new JSDOM(fs.readFileSync(key, 'utf8')).window.document);
  }
  return docCache.get(key);
}
const nosIn = (root) => [...root.querySelectorAll('[data-no]')].map((e) => e.getAttribute('data-no'));
const sorted = (a) => [...a].sort();
const norm = (s) => s.replace(/\s+/g, ' ').trim();

/** Astro の島の props（[0, 値]／[1, 配列] の入れ子）を普通の値に戻す */
function reviveProp(v) {
  if (!Array.isArray(v)) return v;
  const [t, x] = v;
  if (t === 1) {
    const arr = typeof x === 'string' ? JSON.parse(x) : x;
    return arr.map(reviveProp);
  }
  if (x !== null && typeof x === 'object' && !Array.isArray(x)) {
    return Object.fromEntries(Object.entries(x).map(([k, val]) => [k, reviveProp(val)]));
  }
  if (Array.isArray(x)) return x.map(reviveProp);
  return x;
}
function islandProps(doc) {
  const out = [];
  for (const el of doc.querySelectorAll('astro-island')) {
    const raw = el.getAttribute('props');
    if (!raw) continue;
    const parsed = JSON.parse(raw);
    out.push(Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, reviveProp(v)])));
  }
  return out;
}

/** ページの HTML と、そこから読み込まれる CSS ファイルの中身 */
function htmlWithCss(dir, rel) {
  const html = read(dir, rel);
  const doc = docOf(dir, rel);
  const cssFiles = [];
  for (const l of doc.querySelectorAll('link[rel~="stylesheet"]')) {
    const href = l.getAttribute('href');
    if (!href || /^https?:\/\//.test(href) && !href.startsWith('https://farmeolica.com/')) continue;
    const p = decodeURIComponent(new URL(href, 'https://farmeolica.com' + (rel.endsWith('index.html') ? '/' + rel.replace(/index\.html$/, '') : '/')).pathname);
    if (fs.existsSync(path.join(dir, p))) cssFiles.push(p);
  }
  const css = cssFiles.map((p) => fs.readFileSync(path.join(dir, p), 'utf8')).join('\n');
  return { html, cssFiles, text: `${html}\n${css}` };
}

// ---------------------------------------------------------------- ビルドの準備

let wc;
let b1; // A-B1：正しい見本
const timings = {};
let pollutedBefore = [];
let realBefore = null;
let photoHashes = [];

const REAL_ASTRO_CACHE = path.join(REPO_ROOT, 'node_modules', '.astro');
/** 本物の node_modules/.astro に Tst- を含むファイルが入っていないか */
function scanRealCache() {
  const bad = [];
  for (const f of walkFiles(REAL_ASTRO_CACHE)) {
    if (fs.readFileSync(f).includes('Tst-')) bad.push(f);
  }
  return bad;
}

/** 本物の src にあるキャンドルの記録・台帳・値段の表（パス→中身の指紋）。試しの前後で1つも変わらないことを見る */
function realCandleFiles() {
  const src = path.join(REPO_ROOT, 'src');
  const files = [
    ...walkFiles(path.join(src, 'content', 'candles')),
    ...walkFiles(path.join(src, 'content', 'candle-series')),
    path.join(src, 'data', 'candleNumbers.json'),
    path.join(src, 'data', 'candlePrices.json'),
  ];
  return Object.fromEntries(files.map((f) => [path.relative(src, f), crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex')]));
}

beforeAll(async () => {
  pollutedBefore = scanRealCache();
  realBefore = realCandleFiles();
  wc = createWorkCopy();
  await wc.writeRecords({});
  photoHashes = wc
    .photoFiles()
    .map((f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex'));
  b1 = wc.build({ name: 'b1' });
  timings.b1 = b1.ms;
});
afterAll(() => {
  // 先に junction を外してから消す。外せなければ消さず、ここで失敗として知らせる
  if (wc) wc.cleanup();
  // eslint-disable-next-line no-console
  console.log('[candle-build] 1回のビルド時間(ms):', JSON.stringify(timings));
});

let b6bPromise = null;
/** A-B6(b)（記録0件）のビルド。D の「同じページが1文字も違わない」の相手にもなるので、初めて要るときに1回だけ回す */
async function getB6b() {
  if (!b6bPromise) {
    b6bPromise = (async () => {
      await wc.writeRecords({ records: [], ledger: [] });
      const r = wc.build({ name: 'b6b' });
      timings.b6b = r.ms;
      return r;
    })();
  }
  return b6bPromise;
}

// ---------------------------------------------------------------- 道具が生きていること

describe('道具：作業用コピーと本物への書き込みの有無', () => {
  test('T-0 ダミー写真は33枚（シリーズの表紙3＋10点×3）あり、中身が全部違う（同じ画像にまとめられない）', () => {
    expect(photoHashes.length).toBe(33);
    expect(new Set(photoHashes).size).toBe(33);
  });
  test('T-1 試しの前に、本物の node_modules/.astro に Tst- が入っていない', () => {
    expect(pollutedBefore).toEqual([]);
  });
});

// ---------------------------------------------------------------- A-3 本物のビルド

describe('A-B1 正しい見本は出来上がる', () => {
  test('A-B1 終了コード0・dist/products/candle/index.html がある', () => {
    expect(b1.status, b1.output.slice(-3000)).toBe(0);
    expect(exists(b1.outDir, 'products/candle/index.html'), 'products/candle/index.html が出来ていません').toBe(true);
  });
  test('A-B1 選べる物があるので [data-candle-none] は出さない', () => {
    const doc = docOf(b1.outDir, 'products/candle/index.html');
    expect(doc.querySelector('[data-candle-page]'), '[data-candle-page] がありません').not.toBeNull();
    expect(doc.querySelector('[data-candle-none]')).toBeNull();
  });
});

describe('A-B2 写真が2枚の1点があると本物のビルドが止まる', () => {
  test('A-B2 終了コード≠0・出力に Tst-LT-001 と「写真」を同じ行に・ページが出来ていない', async () => {
    const records = SAMPLE_RECORDS.map((r) => (r.no === 'Tst-LT-001' ? { ...r, photoCount: 2 } : r));
    await wc.writeRecords({ records });
    const r = wc.build({ name: 'b2' });
    timings.b2 = r.ms;
    expect(r.status, '止まらずに終了コード0でした').not.toBe(0);
    const line = r.output.split('\n').find((l) => l.includes('Tst-LT-001') && l.includes('写真'));
    expect(line, `Tst-LT-001 と「写真」を含む行が出力にありません:\n${r.output.slice(-2500)}`).toBeTruthy();
    expect(exists(r.outDir, 'products/candle/index.html'), '止まったのにページが出来ています').toBe(false);
  });
});

describe('A-B3 台帳に無いフォルダがあると止まる', () => {
  test('A-B3 終了コード≠0・出力に Tst-LT-099 と「台帳」を同じ行に・ページが出来ていない', async () => {
    const extra = { no: 'Tst-LT-099', series: 'tst-a', form: 'LT', size: '大', colors: ['red'], kind: 'single', state: 'available' };
    await wc.writeRecords({ records: [...SAMPLE_RECORDS, extra], ledger: NOS });
    const r = wc.build({ name: 'b3' });
    timings.b3 = r.ms;
    expect(r.status, '止まらずに終了コード0でした').not.toBe(0);
    const line = r.output.split('\n').find((l) => l.includes('Tst-LT-099') && l.includes('台帳'));
    expect(line, `Tst-LT-099 と「台帳」を含む行が出力にありません:\n${r.output.slice(-2500)}`).toBeTruthy();
    expect(exists(r.outDir, 'products/candle/index.html'), '止まったのにページが出来ています').toBe(false);
  });
});

describe('A-B6 選べる物が0点・記録0件のときは出来上がり、警告1行とページ文言', () => {
  const WARN = '警告: 選べるキャンドルが0点です';
  const warnMsg = (out) => `警告の行がちょうど1回ではありません（回数 ${countOf(out, WARN)}。「警告」を含む行: ${JSON.stringify(out.split('\n').filter((l) => l.includes('警告')))}）`;
  test('A-B6(a) 全10点を sold／none にしても終了コード0・警告ちょうど1回・ページに「いま選べる物はありません」・棚と一覧に10点', async () => {
    const records = SAMPLE_RECORDS.map((r) => ({ ...r, state: r.kind === 'single' ? 'sold' : 'none' }));
    await wc.writeRecords({ records });
    const r = wc.build({ name: 'b6a' });
    timings.b6a = r.ms;
    expect(r.status, r.output.slice(-3000)).toBe(0);
    expect(countOf(r.output, WARN), warnMsg(r.output)).toBe(1);
    const doc = docOf(r.outDir, 'products/candle/index.html');
    const none = doc.querySelector('[data-candle-none]');
    expect(none, '[data-candle-none] がありません').not.toBeNull();
    expect(none.textContent).toContain('いま選べる物はありません');
    expect(sorted(nosIn(doc.querySelector('[data-candle-shelves]')))).toEqual(sorted(NOS));
    expect(sorted(nosIn(doc.querySelector('[data-candle-grid]')))).toEqual(sorted(NOS));
  });

  test('A-B6(b) 記録0件でも終了コード0（代表作の検査で止まらない）・警告ちょうど1回・ページに「いま選べる物はありません」・番号の付いた要素が0個', async () => {
    const r = await getB6b();
    expect(r.status, r.output.slice(-3000)).toBe(0);
    expect(countOf(r.output, WARN), warnMsg(r.output)).toBe(1);
    const doc = docOf(r.outDir, 'products/candle/index.html');
    const none = doc.querySelector('[data-candle-none]');
    expect(none, '[data-candle-none] がありません').not.toBeNull();
    expect(none.textContent).toContain('いま選べる物はありません');
    expect(doc.querySelectorAll('[data-no]').length).toBe(0);
  });
});

// ---------------------------------------------------------------- I 出来上がった /products/candle/ を開いて数える

describe('I 出来上がった /products/candle/ を開いて数える（A-B1 の出力）', () => {
  const PAGE = 'products/candle/index.html';
  const doc = () => docOf(b1.outDir, PAGE);
  const shelves = () => doc().querySelector('[data-candle-shelves]');
  const grid = () => doc().querySelector('[data-candle-grid]');
  const panel = () => doc().querySelector('[data-candle-panel]');

  test('I-01 棚と一覧に10点が1回ずつ（番号の組が合う）・一覧の並びが手計算どおり・棚はシリーズ→形→物の入れ子で選べない物が後ろ', () => {
    expect(shelves(), '[data-candle-shelves] がありません').not.toBeNull();
    expect(grid(), '[data-candle-grid] がありません').not.toBeNull();
    const shelfNos = nosIn(shelves());
    expect(shelfNos.length).toBe(10);
    expect(sorted(shelfNos)).toEqual(sorted(NOS));
    expect(nosIn(grid())).toEqual(GRID_ORDER);
    const seriesEls = [...shelves().querySelectorAll('[data-series]')];
    expect(seriesEls.map((e) => e.getAttribute('data-series'))).toEqual(SHELF_EXPECTED.map((s) => s.series));
    SHELF_EXPECTED.forEach((s, i) => {
      const formEls = [...seriesEls[i].querySelectorAll('[data-form]')];
      expect(formEls.map((e) => e.getAttribute('data-form'))).toEqual(s.forms.map((f) => f[0]));
      s.forms.forEach(([code, nos], j) => {
        expect(nosIn(formEls[j]), `${s.series} の ${code} の線`).toEqual(nos);
        expect(formEls[j].querySelector('h3'), `${s.series} の ${code} の h3`).not.toBeNull();
      });
    });
  });

  test('I-01 選んだ1点の入れ物は、選べる7点の写真と説明だけ（選べない3点の分は作らない）・最初は hidden', () => {
    expect(panel(), '[data-candle-panel] がありません').not.toBeNull();
    expect(panel().hasAttribute('hidden')).toBe(true);
    const photos = [...panel().querySelectorAll('[data-panel-photos]')].map((e) => e.getAttribute('data-panel-photos'));
    const infos = [...panel().querySelectorAll('[data-panel-info]')].map((e) => e.getAttribute('data-panel-info'));
    expect(sorted(photos)).toEqual(sorted(SELECTABLE));
    expect(sorted(infos)).toEqual(sorted(SELECTABLE));
  });

  test('I-02 状態の札が個数どおり・どの番号に付いたかまで（販売中の一点もの5点には要素が無い）', () => {
    const got = {};
    for (const item of grid().querySelectorAll('[data-no]')) {
      const labels = item.querySelectorAll('[data-state-label]');
      const no = item.getAttribute('data-no');
      expect(labels.length, `${no} の札の数`).toBeLessThanOrEqual(1);
      if (labels.length === 1) got[no] = norm(labels[0].textContent);
    }
    expect(got).toEqual(LABELS);
    expect(grid().querySelectorAll('[data-state-label]').length).toBe(5);
    for (const no of ['Tst-LT-001', 'Tst-LT-002', 'Tst-LT-004', 'Tst-LT-005', 'Tst-LT-006']) expect(got[no], `${no} に札が付いています`).toBeUndefined();
  });

  test('I-03 「この1点について問い合わせる」のリンクが、選べる7点だけ正しい番号で出る・選べない3点の番号を candle= に持つリンクがどこにも無い', () => {
    const asks = [...doc().querySelectorAll('a[data-ask-one]')];
    expect(asks.length).toBe(7);
    const byNo = {};
    for (const a of asks) {
      const info = a.closest('[data-panel-info]');
      expect(info, 'a[data-ask-one] が [data-panel-info] の中にありません').not.toBeNull();
      byNo[info.getAttribute('data-panel-info')] = a.getAttribute('href');
    }
    const expected = Object.fromEntries(SELECTABLE.map((no) => [no, `/contact?type=purchase&candle=${no}`]));
    expect(byNo).toEqual(expected);
    for (const a of doc().querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      const m = href.match(/[?&]candle=([^&#]*)/);
      if (!m) continue;
      const nos = decodeURIComponent(m[1]).split(',');
      for (const un of UNSELECTABLE) expect(nos, `選べない ${un} のリンクがあります: ${href}`).not.toContain(un);
    }
  });

  test('I-04 帯の「まとめて問い合わせる」の行き先の頭が正しい・数の要素がある', () => {
    const bar = doc().querySelector('[data-wish-bar]');
    expect(bar, '[data-wish-bar] がありません').not.toBeNull();
    expect(bar.hasAttribute('hidden')).toBe(true);
    expect(bar.querySelector('[data-wish-count]'), '[data-wish-count] がありません').not.toBeNull();
    const many = bar.querySelector('a[data-ask-many]');
    expect(many, 'a[data-ask-many] がありません').not.toBeNull();
    expect(many.getAttribute('href').startsWith('/contact?type=purchase&candle=')).toBe(true);
  });

  test('I-05 入口が2本立てで、見本の見出し（h2）が順に出る', () => {
    const page = doc().querySelector('[data-candle-page]');
    expect(page, '[data-candle-page] がありません').not.toBeNull();
    expect([...page.querySelectorAll('h2')].map((h) => norm(h.textContent))).toEqual(H2);
  });

  test('I-06 境目の文が1回・夜の色はこのページだけ（HTML とそこから読み込まれる CSS）', () => {
    const cand = htmlWithCss(b1.outDir, PAGE);
    expect(countOf(cand.html, BORDER_SENTENCE), '境目の文の回数').toBe(1);
    const lower = cand.text.toLowerCase();
    for (const c of NIGHT_COLORS) expect(lower.includes(c.toLowerCase()), `候補のページに ${c} が出ません`).toBe(true);
    for (const rel of ['index.html', 'products/index.html', 'contact/index.html']) {
      const o = htmlWithCss(b1.outDir, rel);
      expect(o.cssFiles.length, `${rel} から CSS を1つも読めませんでした（空の緑を防ぐ）`).toBeGreaterThan(0);
      const low = o.text.toLowerCase();
      for (const c of NIGHT_COLORS) expect(countOf(low, c.toLowerCase()), `${rel} に ${c} が出ています`).toBe(0);
    }
  });

  test('I-07 「仮の写真」の表示が出力全体に0回', () => {
    expect(exists(b1.outDir, PAGE), `${PAGE} が出来ていません（キャンドルのページが無いまま「0回」を緑にしない）`).toBe(true);
    const htmls = walkFiles(b1.outDir).filter((f) => f.endsWith('.html'));
    expect(htmls.length, 'HTML が1つも無い（空の緑を防ぐ）').toBeGreaterThan(50);
    let n = 0;
    for (const f of htmls) n += countOf(fs.readFileSync(f, 'utf8'), '仮の写真');
    expect(n).toBe(0);
  });

  test('I-08 問い合わせ画面に渡す候補の一覧が10点で、番号・題・値段・選べるかが合っている', () => {
    const d = docOf(b1.outDir, 'contact/index.html');
    const withCandles = islandProps(d).filter((p) => Array.isArray(p.candles));
    expect(withCandles.length, '候補（candles）を持つ島が1つではありません').toBe(1);
    const list = withCandles[0].candles;
    expect(list.length).toBe(10);
    const got = Object.fromEntries(list.map((c) => [c.no, { title: c.title, yen: c.yen, selectable: c.selectable }]));
    expect(got).toEqual(CANDIDATES);
    expect(list.filter((c) => c.selectable).length).toBe(7);
  });

  test('I-09 「申し込みではない」の短文が2回（帯の中に1つ・選んだ1点の列の中に共有で1つ。[data-panel-info] ごとには繰り返さない）', () => {
    const html = read(b1.outDir, PAGE);
    expect(countOf(html, NOT_AN_ORDER)).toBe(2);
    expect(countOf(doc().querySelector('[data-wish-bar]').textContent, NOT_AN_ORDER)).toBe(1);
    expect(countOf(panel().textContent, NOT_AN_ORDER)).toBe(1);
    let inInfo = 0;
    for (const el of panel().querySelectorAll('[data-panel-info]')) inInfo += countOf(el.textContent, NOT_AN_ORDER);
    expect(inInfo, '[data-panel-info] ごとに繰り返しています').toBeLessThanOrEqual(1);
  });

  test('I-10 参照している画像が全部実在する・キャンドルの写真は /_astro/ 配下・棚の10点の写真は互いに違うファイル', () => {
    const imgs = [...doc().querySelectorAll('img')];
    expect(imgs.length, '<img> が0個（空の緑を防ぐ）').toBeGreaterThan(0);
    const refs = [];
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (src) refs.push(src);
      const ss = img.getAttribute('srcset');
      if (ss) for (const part of ss.split(',')) refs.push(part.trim().split(/\s+/)[0]);
    }
    const missing = [];
    for (const ref of refs) {
      if (!ref || ref.startsWith('data:')) continue;
      let p;
      if (/^https?:\/\//.test(ref)) {
        if (!ref.startsWith('https://farmeolica.com/')) continue;
        p = new URL(ref).pathname;
      } else if (ref.startsWith('/')) p = ref.split('?')[0].split('#')[0];
      else p = '/products/candle/' + ref.split('?')[0];
      if (!fs.existsSync(path.join(b1.outDir, decodeURIComponent(p)))) missing.push(ref);
    }
    expect(missing).toEqual([]);
    for (const [name, root] of [['棚', shelves()], ['一覧', grid()], ['選んだ1点', panel()]]) {
      const rimgs = [...root.querySelectorAll('img')];
      expect(rimgs.length, `${name} の <img> が0個`).toBeGreaterThan(0);
      for (const img of rimgs) expect(img.getAttribute('src').startsWith('/_astro/'), `${name} の写真が /_astro/ 配下ではありません: ${img.getAttribute('src')}`).toBe(true);
    }
    const shelfSrcs = [];
    for (const item of shelves().querySelectorAll('[data-no]')) {
      const img = item.querySelector('img');
      expect(img, `棚の ${item.getAttribute('data-no')} に写真がありません`).not.toBeNull();
      shelfSrcs.push(img.getAttribute('src'));
    }
    expect(shelfSrcs.length).toBe(10);
    expect(new Set(shelfSrcs).size, '棚の写真に同じファイルが混ざっています').toBe(10);
    // 選んだ1点：1点につき違う写真が3枚とも出ている（1枚目の使い回し・欠けを見つける）
    for (const el of panel().querySelectorAll('[data-panel-photos]')) {
      const big = [...el.querySelectorAll('img[data-panel-big]')].map((i) => i.getAttribute('src'));
      expect(big.length, `${el.getAttribute('data-panel-photos')} の大きな写真`).toBe(3);
      expect(new Set(big).size, `${el.getAttribute('data-panel-photos')} の写真に同じ物があります`).toBe(3);
    }
  });

  test('I-12 棚・一覧とも「気になる」が10個ずつあり、選べない3点だけ押せない（disabled）', () => {
    for (const [name, root] of [['棚', shelves()], ['一覧', grid()]]) {
      const boxes = [...root.querySelectorAll('input[data-wish]')];
      expect(boxes.length, `${name} の input[data-wish]`).toBe(10);
      expect(sorted(boxes.map((b) => b.getAttribute('data-wish')))).toEqual(sorted(NOS));
      for (const b of boxes) expect(b.getAttribute('type')).toBe('checkbox');
      const disabled = boxes.filter((b) => b.hasAttribute('disabled')).map((b) => b.getAttribute('data-wish'));
      expect(sorted(disabled), `${name} の disabled`).toEqual(sorted(UNSELECTABLE));
    }
  });
});

// ---------------------------------------------------------------- C-11・E-08・E-09・F-704

describe('C-11・E-08・E-09・F-704（A-B1 の出力）', () => {
  const PAGE = 'products/candle/index.html';
  const doc = () => docOf(b1.outDir, PAGE);

  test('C-11 「該当する物はありません」の要素が1つあり、最初は隠れている', () => {
    const els = [...doc().querySelectorAll('[data-candle-empty]')];
    expect(els.length).toBe(1);
    expect(els[0].textContent).toContain('該当する物はありません');
    expect(els[0].hasAttribute('hidden')).toBe(true);
  });

  test('E-08 棚・一覧・選んだ1点のどこにも 2,222円 が出て、2,200円 がページに0回', () => {
    for (const [name, sel] of [['棚', '[data-candle-shelves]'], ['一覧', '[data-candle-grid]'], ['選んだ1点', '[data-candle-panel]']]) {
      const root = doc().querySelector(sel);
      expect(root, `${name} がありません`).not.toBeNull();
      expect(root.textContent.includes('2,222円'), `${name} に 2,222円 がありません`).toBe(true);
    }
    expect(countOf(read(b1.outDir, PAGE), '2,200円')).toBe(0);
  });

  test('E-09 棚の形の見出し：ランタンに 2,222円（税込）・ミニに 1,100円（税込）', () => {
    const lt = [...doc().querySelectorAll('[data-candle-shelves] [data-form="LT"] h3')];
    const mn = [...doc().querySelectorAll('[data-candle-shelves] [data-form="MN"] h3')];
    expect(lt.length).toBe(3);
    expect(mn.length).toBe(3);
    for (const h of lt) {
      expect(h.textContent).toContain('ランタン');
      expect(h.textContent).toContain('2,222円（税込）');
    }
    for (const h of mn) {
      expect(h.textContent).toContain('ミニキャンドル');
      expect(h.textContent).toContain('1,100円（税込）');
    }
  });

  test('F-704 「申し込みではない」の短文が、帯のそばと選んだ1点の問い合わせのそばに計2回', () => {
    expect(countOf(read(b1.outDir, PAGE), NOT_AN_ORDER)).toBe(2);
    expect(countOf(doc().querySelector('[data-wish-bar]').textContent, NOT_AN_ORDER)).toBe(1);
    expect(countOf(doc().querySelector('[data-candle-panel]').textContent, NOT_AN_ORDER)).toBe(1);
  });
});

// ---------------------------------------------------------------- まとめページ /products/dry-flower/（段5）

describe('まとめページ /products/dry-flower/（段5・A-B1 の出力）', () => {
  const PAGE = 'products/dry-flower/index.html';
  const doc = () => docOf(b1.outDir, PAGE);
  const story = () => doc().querySelector('[data-candle-story]');
  const squash = (s) => s.replace(/\s+/g, '');
  const mainText = () => squash(doc().querySelector('main').textContent);

  test('I-11 題：h1 がちょうど1つで「キャンドル・ドライフラワー」・title の頭・canonical', () => {
    const h1s = [...doc().querySelectorAll('h1')];
    expect(h1s.length).toBe(1);
    expect(squash(h1s[0].textContent)).toBe('キャンドル・ドライフラワー');
    expect(doc().title.startsWith('キャンドル・ドライフラワー')).toBe(true);
    expect(doc().querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://farmeolica.com/products/dry-flower/');
  });

  test('I-11 流れ：[data-candle-story] の h2 が 摘む・乾かす・ロウに閉じ込める の順に3つちょうど・流れはドライフラワーの見出しより前', () => {
    expect(story(), '[data-candle-story] がありません').not.toBeNull();
    expect([...story().querySelectorAll('h2')].map((h) => squash(h.textContent))).toEqual(['摘む', '乾かす', 'ロウに閉じ込める']);
    const h2s = [...doc().querySelectorAll('main h2')];
    const dryIdx = h2s.findIndex((h) => squash(h.textContent) === 'ドライフラワー');
    expect(dryIdx, 'h2「ドライフラワー」がありません').toBeGreaterThanOrEqual(0);
    const first = h2s.findIndex((h) => story() && story().contains(h));
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(dryIdx);
    expect(story().compareDocumentPosition(h2s[dryIdx]) & 4, '流れが見出しより後ろにある').toBeTruthy();
  });

  test('I-11 入口：/products/candle/ へのリンクが流れの3つ目の段の中に1つ・先のファイルが出来ている', () => {
    expect(story(), '[data-candle-story] がありません').not.toBeNull();
    const links = [...story().querySelectorAll('a[href="/products/candle/"]')];
    expect(links.length).toBe(1);
    const h2s = [...story().querySelectorAll('h2')];
    expect(h2s.length).toBe(3);
    // 3つ目の h2 と同じ段（同じ親）の中にあること
    const step = h2s[2].parentElement;
    expect(step.contains(links[0]), 'リンクが3つ目の段の外にあります').toBe(true);
    expect(step.contains(h2s[0])).toBe(false);
    expect(exists(b1.outDir, 'products/candle/index.html')).toBe(true);
  });

  test('D-04 流れが1つあり、中に class pc/row/pp/li が0個・/products/<a>/<b> 形のリンクが0個', () => {
    expect(doc().querySelectorAll('[data-candle-story]').length).toBe(1);
    const s = story();
    const bad = [...s.querySelectorAll('.pc, .row, .pp, .li')];
    expect(bad.length).toBe(0);
    const all = [...s.querySelectorAll('a[href]')];
    expect(all.length, '流れの中にリンクが無い（空の緑を防ぐ）').toBeGreaterThan(0);
    expect(all.filter((a) => /^\/products\/[^/]+\/[^/]+\/?$/.test(a.getAttribute('href'))).length).toBe(0);
  });

  test('D-03 商品の組：日本語の区画＝英語ページの区画・content のフォルダ名の組＝日本語の棚＋これから＋これまで・0件でない', () => {
    const ja = plain(jaAreas(read(b1.outDir, PAGE)));
    const en = plain(enAreas(read(b1.outDir, 'en/products/dry-flower/index.html')));
    expect(ja).toEqual(en);
    const dir = path.join(REPO_ROOT, 'src', 'content', 'products', 'dry-flower');
    const folders = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('_')).map((d) => `dry-flower/${d.name}`);
    expect(folders.length, '商品のフォルダが0件（空の緑を防ぐ）').toBeGreaterThan(0);
    const inPage = [...ja.shelf, ...ja.later, ...ja.past].map(([slug]) => slug);
    expect(sorted(inPage)).toEqual(sorted(folders));
  });

  test('I-13 ドライフラワーの文が作り替えで消えていない', () => {
    const must = [
      '咲き終わりじゃない、ここからが美しい。',
      '花農家には、出荷できない花があります。市場の規格に満たなかった花を、風通しの良い暗所で数週間かけてじっくり自然乾燥。生花とは違う、静かな美しさが引き出されます。',
      'クラフト素材に、インテリアに、スワッグに。農場から直接お届けします。',
      'ヘッド（花頭のみ）',
      '花頭だけを乾燥させた詰め合わせ。レジン封入・ハーバリウム・ポプリなどクラフト素材に。¥700〜（送料別）',
      'ロングステム（茎付き）',
      '40〜50cm規格の茎付き。花瓶に挿してインテリアに、スワッグやリースにも。¥88/本〜（送料別）',
      '値段と配送',
      '価格について',
      '商品価格（花代＋梱包料込）に送料が別途加算されます。品目・サイズ・色の詳細は各商品ページをご覧ください。',
      'ヘッド商品の配送',
      'クリックポストにて、全国一律¥185でお届けします。',
      '厚さ3cmまでのハードケースで発送',
      'お受け取り時のご在宅不要（郵便ポストへ投函）',
      '追跡番号付き、緩衝材で花を保護',
      '到着日時のご指定はできません',
      'ロングステム商品の配送',
      '宅配便80サイズでお届けします。送料は地域別運賃、日時指定可能。',
      '規格外切花の出荷規格に準じ、80サイズ箱で発送するため茎長30cmで切り揃え',
      '茎付きで厚みがあるためクリックポスト対象外',
      '緩衝材で花と茎を保護してダンボールに梱包',
      '到着後はすみやかに取り出し風通しの良い場所へ',
      '大容量のご相談',
      '業務用・イベント用などの大容量注文は別途お見積もりいたします。大容量・業務用のご相談 →',
      '活用アイデア',
      'クラフト素材（ヘッド）：レジン・アクセサリー・ハーバリウムに',
      'インテリア（ロングステム）：花瓶に挿してナチュラルな空間づくりに',
      'スワッグ・リース（ヘッド・ロングステム）：壁飾りや贈り物の素材として',
      'ご注意',
      '商品特性',
      '自然素材のため、色味・形状・大きさに個体差があります',
      '農場での収穫量・乾燥状態により、在庫に限りがあります',
      'ドライ加工品のため、デリケートな取り扱いをお願いします',
      '保管方法',
      '直射日光・高湿度を避け、風通しの良い場所で保管してください。湿気が多い場所ではカビの原因になりますのでご注意ください。',
      '梱包方法',
      'ハードケースに入れ、緩衝材で花を保護した上でクリックポスト用ダンボールに梱包してお届けします。到着後はすみやかに取り出し、風通しの良い場所に保管してください。',
      'クリックポスト配送について',
      '厚さ3cmまでのハードケースに梱包し、郵便ポストへ投函します',
      'お受け取り時のご在宅は不要です（対面受取なし）',
      '日時指定はできません（クリックポスト仕様のため）',
      '追跡番号を発送完了時にお知らせします',
      'ロングステム商品は対象外となります（宅配便80サイズで別途お届け）',
      'お支払い・ご購入の流れ',
    ];
    const text = mainText();
    const missing = must.filter((m) => !text.includes(squash(m)));
    expect(missing).toEqual([]);
  });

  test('I-14 参照する画像が全部実在・流れの3枚は別ファイルで alt が空でない', () => {
    const refs = new Set();
    for (const img of doc().querySelectorAll('img')) {
      const src = img.getAttribute('src');
      if (src) refs.add(src);
      for (const part of (img.getAttribute('srcset') ?? '').split(',')) {
        const u = part.trim().split(/\s+/)[0];
        if (u) refs.add(u);
      }
    }
    expect(refs.size, '画像が0枚（空の緑を防ぐ）').toBeGreaterThan(0);
    const missing = [...refs].filter((u) => u.startsWith('/') && !exists(b1.outDir, decodeURIComponent(u.split('?')[0].slice(1))));
    expect(missing).toEqual([]);
    expect(story(), '[data-candle-story] がありません').not.toBeNull();
    const imgs = [...story().querySelectorAll('img')];
    expect(imgs.length).toBe(3);
    expect(new Set(imgs.map((i) => i.getAttribute('src'))).size).toBe(3);
    for (const i of imgs) expect(squash(i.getAttribute('alt') ?? '').length).toBeGreaterThan(0);
  });

  // 12/14 に実際に起きた：商品ページと同じ中身の写真をまとめページで使うと、組み立ての道具が元の写真を消し、商品ページの写真が欠ける
  test('I-15 まとめページの写真のせいで、ほかのページの写真が欠けない（全ページの /_astro/ の写真が実在する）', () => {
    // 段5より前から欠けている2枚（トルコギキョウのロスフラワー2ページ。キャンドルとは別の話）だけは名指しで外す。直ったら消す
    const KNOWN = [/\/sub5\.[^/]*\.jpg$/, /\/hero\.DWM8rSgV\.jpg$/];
    const missing = new Map();
    let seen = 0;
    for (const f of walkFiles(b1.outDir).filter((x) => x.endsWith('.html'))) {
      for (const [u] of fs.readFileSync(f, 'utf8').matchAll(/\/_astro\/[^"'\s)<>\\&,]+\.(?:jpe?g|png|webp|avif|svg)/g)) {
        seen++;
        if (exists(b1.outDir, decodeURIComponent(u.slice(1))) || KNOWN.some((k) => k.test(u))) continue;
        missing.set(u, path.relative(b1.outDir, f));
      }
    }
    expect(seen, '写真の参照が少なすぎる（空の緑を防ぐ）').toBeGreaterThan(100);
    expect([...missing]).toEqual([]);
  });
});

// ---------------------------------------------------------------- D 花に混ざらない

describe('D 花に混ざらない（A-B1 の出力）', () => {
  const leaks = (s) => ({ tst: countOf(s, 'Tst-'), shiken: countOf(s, '試験') });

  test('D-00 相方：キャンドルの番号と題は /products/candle/ には出ている（空の緑を防ぐ）', () => {
    const html = read(b1.outDir, 'products/candle/index.html');
    expect(html.includes('Tst-LT-001')).toBe(true);
    expect(html.includes('試験｜ランタン')).toBe(true);
  });

  test('D-01 トップに Tst- も 試験 も出ない', () => {
    expect(exists(b1.outDir, 'index.html')).toBe(true);
    expect(leaks(read(b1.outDir, 'index.html'))).toEqual({ tst: 0, shiken: 0 });
  });

  test('D-02 商品一覧に出ない・商品へのリンクの数は0でない', () => {
    const html = read(b1.outDir, 'products/index.html');
    expect(leaks(html)).toEqual({ tst: 0, shiken: 0 });
    const links = [...docOf(b1.outDir, 'products/index.html').querySelectorAll('a[href^="/products/"]')];
    expect(links.length, '商品へのリンクが0個（空の緑を防ぐ）').toBeGreaterThan(0);
  });

  test('D-01・D-02 トップ・商品一覧・ドライフラワーの3ページは、A-B6(b)（記録0件）の同じページと1文字も違わない', async () => {
    const z = await getB6b();
    expect(z.status, z.output.slice(-2000)).toBe(0);
    for (const rel of ['index.html', 'products/index.html', 'products/dry-flower/index.html']) {
      const a = read(b1.outDir, rel);
      const b = read(z.outDir, rel);
      expect(a.length, `${rel} が空`).toBeGreaterThan(1000);
      expect(a === b, `${rel} が記録0件のビルドと違う（長さ ${a.length} と ${b.length}）`).toBe(true);
    }
    const links = (dir) => docOf(dir, 'products/index.html').querySelectorAll('a[href^="/products/"]').length;
    expect(links(b1.outDir)).toBe(links(z.outDir));
  });

  test('D-05 英語の各ページ（12ページ）に Tst-・試験・/products/candle が出ない', () => {
    const pages = walkFiles(path.join(b1.outDir, 'en')).filter((f) => f.endsWith('index.html'));
    expect(pages.length).toBe(EN_PAGE_COUNT);
    for (const f of pages) {
      const s = fs.readFileSync(f, 'utf8');
      expect(countOf(s, 'Tst-'), `${f} に Tst-`).toBe(0);
      expect(countOf(s, '試験'), `${f} に 試験`).toBe(0);
      expect(countOf(s, '/products/candle'), `${f} に /products/candle`).toBe(0);
    }
  });

  test('D-06 サイトマップにキャンドルの1ページだけ：/products/candle/ が1件・番号入りのアドレスは0件', () => {
    expect(exists(b1.outDir, 'sitemap-0.xml')).toBe(true);
    const xml = read(b1.outDir, 'sitemap-0.xml');
    const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length, 'loc が少なすぎる（空の緑を防ぐ）').toBeGreaterThan(10);
    expect(locs.filter((l) => l === 'https://farmeolica.com/products/candle/').length).toBe(1);
    expect(locs.filter((l) => /tst-/i.test(l)).length).toBe(0);
    expect(locs.filter((l) => /\/products\/candle\/./.test(l)).length).toBe(0);
  });

  test('D-07 llms.txt に Tst-・試験 が出ない', () => {
    expect(exists(b1.outDir, 'llms.txt')).toBe(true);
    const s = read(b1.outDir, 'llms.txt');
    expect(s.length).toBeGreaterThan(100);
    expect(leaks(s)).toEqual({ tst: 0, shiken: 0 });
  });

  test('D-08 1点ごとの個別ページを作らない：/products/candle/ 配下は index.html のみ・/products/<a>/<b>/ 形は記録0件のときと同じ顔ぶれ', async () => {
    const files = walkFiles(b1.outDir).map((f) => path.relative(b1.outDir, f).split(path.sep).join('/'));
    // 空の緑を防ぐため、キャンドルのページがあることも条件に入れる（あらすじは「実装前は空の緑」としていた）
    expect(files.filter((f) => f.startsWith('products/candle/'))).toEqual(['products/candle/index.html']);
    // 花の商品は増減するので件数は決め打ちしない。キャンドルを1点も置かないビルドと、住所の顔ぶれが同じことを見る
    const isDetail = (f) => /^products\/[^/]+\/[^/]+\/index\.html$/.test(f);
    const z = await getB6b();
    const zFiles = walkFiles(z.outDir).map((f) => path.relative(z.outDir, f).split(path.sep).join('/'));
    expect(zFiles.filter(isDetail).length, '商品のページが少なすぎる（空の緑を防ぐ）').toBeGreaterThan(20);
    expect(sorted(files.filter(isDetail))).toEqual(sorted(zFiles.filter(isDetail)));
  });

  test('D-12 Tst- を含むファイルは /products/candle/ と /contact/（とそれらが読み込む JS・CSS）だけ', () => {
    const pages = ['products/candle/index.html', 'contact/index.html'];
    for (const p of pages) expect(exists(b1.outDir, p), `${p} が無い`).toBe(true);
    // その2ページから /_astro/ のファイルをたどる（JS・CSS はさらに読み込むファイルもたどる）
    const allowed = new Set(pages);
    const queue = [];
    const addRefs = (text, baseRel) => {
      for (const m of text.matchAll(/\/_astro\/[^"'\s)<>\\]+/g)) queue.push(decodeURIComponent(m[0].slice(1)));
      for (const m of text.matchAll(/["'(](\.\/[^"'\s)]+\.(?:js|css|mjs))/g)) queue.push(path.posix.join(path.posix.dirname(baseRel), m[1]));
    };
    for (const p of pages) addRefs(read(b1.outDir, p), p);
    while (queue.length) {
      const rel = queue.pop().split('?')[0];
      if (allowed.has(rel)) continue;
      if (!exists(b1.outDir, rel)) continue;
      allowed.add(rel);
      if (/\.(js|mjs|css)$/.test(rel)) addRefs(read(b1.outDir, rel), rel);
    }
    const holders = walkFiles(b1.outDir)
      .filter((f) => fs.readFileSync(f).includes('Tst-'))
      .map((f) => path.relative(b1.outDir, f).split(path.sep).join('/'));
    // 2ページとも Tst- を含む（候補の島・ページ本体）。含まないなら空の緑
    for (const p of pages) expect(holders.includes(p), `${p} に Tst- が出ていません（空の緑を防ぐ）`).toBe(true);
    const outside = holders.filter((h) => !allowed.has(h));
    expect(outside).toEqual([]);
  });
});

// ---------------------------------------------------------------- 本物への書き込みが無かったこと（最後）

describe('道具：本物への書き込みが無かったこと', () => {
  test('T-2 試しのあとも、本物の node_modules/.astro に Tst- が入っていない', () => {
    expect(scanRealCache()).toEqual([]);
  });
  test('T-3 リポジトリの記録・台帳・値段の表は、試しの前後で1つも変わっていない・見本（Tst-）も入っていない', () => {
    expect(Object.keys(realBefore).length, '見る対象が無い（空の緑を防ぐ）').toBeGreaterThanOrEqual(2);
    expect(realCandleFiles()).toEqual(realBefore);
    expect(Object.keys(realBefore).filter((f) => f.includes('Tst-'))).toEqual([]);
    expect(fs.readFileSync(path.join(REPO_ROOT, 'src', 'data', 'candleNumbers.json'), 'utf8')).not.toContain('Tst-');
  });
});

// SAMPLE_SERIES・SAMPLE_PRICES は作業用コピーの入力（期待ではない）。上の期待は読み込まずに手で書いてある
void SAMPLE_SERIES;
void SAMPLE_PRICES;
