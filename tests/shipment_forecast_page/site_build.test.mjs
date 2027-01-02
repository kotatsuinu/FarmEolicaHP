// 出荷予報の差し替え 段4：本物の組み立てで、予報・商品ページ・選んだ写真がページまで届くか（あらすじ 8章の W-1・W-2・W-5・W-6・W-11）。
// 遅い・重い層。流し方: npm run test:build（vitest の page-build 層）
// 商品ページと写真は、サイトの写しの中で見本（G0）に置き換える（生きた商品ページに頼ると、販売が終わった日に落ちるため）。
// 見本の写真は1枚ずつ色を変えてあり、ページに出た写真のファイルの色で、品種の取り違えを見つける
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { copySite } from '../helpers/site_copy.mjs';
import { attr, readHtml, select, selectOne, text } from '../note_map/helpers/html_read.mjs';
import { checkPhotos } from '../site_images/helpers/check_photos.mjs';
import { dec, f0, item, r } from './helpers/calendar_inputs.mjs';
import { sharp } from './helpers/jpeg_info.mjs';
import { g0, G0_IMPERFECT, G0_MARKET, selected } from './helpers/product_inputs.mjs';

const TITLE = '出荷予報 | Farm Eolica';
// 見本の写真の中身（赤・緑・青）
const COLORS = {
  'shu-marine-04.jpg': [120, 80, 200],
  'shu-white-03.jpg': [240, 240, 240],
  'shu-cherry-05.jpg': [230, 90, 140],
  'iron-marine.jpg': [20, 140, 160],
  'quartet-rose.jpg': [150, 20, 40],
};
const photoOf = (file) => {
  const [red, g, b] = COLORS[file];
  return sharp({ create: { width: 1200, height: 1600, channels: 3, background: { r: red, g, b } } }).jpeg().toBuffer();
};

const squash = (n) => text(n).replace(/\s+/g, ' ').trim();
const page = (b) => fs.readFileSync(path.join(b.outDir, 'cultivation/index.html'), 'utf8');
const all = (doc, sel) => select(doc, sel).map(squash);
const count = (doc, sel) => select(doc, sel).length;
/** ページに出た写真のファイルを開いて、見本のどの写真かを色で当てる */
async function photoShown(b, el) {
  const src = attr(selectOne(el, 'img'), 'src');
  // 場所でなく中身を渡す（場所を渡すと、ファイルを開いたままにして後片付けできなくなる）
  const { data } = await sharp(fs.readFileSync(path.join(b.outDir, decodeURIComponent(src)))).resize(1, 1).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return Object.keys(COLORS).find((k) => COLORS[k].every((v, i) => Math.abs(v - data[i]) <= 6)) ?? `知らない写真 ${src}`;
}

let copy;
beforeAll(async () => {
  copy = copySite();
  const products = path.join(copy.site, 'src/content/products');
  // 本物の商品は、全部「販売中でない」にしてから、G0 の2つだけを置く
  for (const e of fs.readdirSync(products, { recursive: true, withFileTypes: true })) {
    if (e.name !== 'index.md') continue;
    const file = path.join(e.parentPath, e.name);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^saleStatus:.*$/m, 'saleStatus: "discontinued"'));
  }
  for (const { slug, data } of g0()) {
    const dir = path.join(products, slug);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const files = ['shu-marine-04.jpg', 'shu-white-03.jpg', 'shu-cherry-05.jpg'];
    const varietyPhotos = data.varietyPhotos?.map(({ variety, image }) => ({ variety, image: `./${files.find((f) => image.src.includes(f.replace('.jpg', '')))}` }));
    const front = { name: '見本の商品', description: '見本の商品です。', availableSeason: '2026年12月', image: `./${files[0]}`, gallery: [`./${files[1]}`, `./${files[2]}`], ...data, varietyPhotos };
    for (const f of files) fs.writeFileSync(path.join(dir, f), await photoOf(f));
    fs.writeFileSync(path.join(dir, 'index.md'), `---\n${JSON.stringify(front)}\n---\n本文\n`);
  }
  // 園主が選んだ写真は2品種だけ
  const dir = path.join(copy.site, 'public/images/forecast');
  for (const f of ['iron-marine.jpg', 'quartet-rose.jpg']) fs.writeFileSync(path.join(dir, f), await photoOf(f));
  fs.writeFileSync(
    path.join(copy.site, 'src/data/shipment_forecast_variety_photos.json'),
    JSON.stringify(selected({ ストック: { アーリーアイアンマリン: 'iron-marine.jpg', カルテットローズ: 'quartet-rose.jpg' } })),
  );
});
afterAll(() => copy?.remove());

describe('W-1・W-2 実物の予報（F0）と商品の見本（G0）と、選んだ写真2枚', () => {
  let b;
  let doc;
  test('組み立てが成功し、新しい画面が出る', async () => {
    b = await copy.build(f0());
    expect(b.status, b.output.slice(-3000)).toBe(0);
    doc = readHtml(page(b));
    expect(attr(selectOne(doc, '[data-forecast-state]'), 'data-forecast-state')).toBe('present');
    expect(all(doc, 'h1')).toEqual(['12月から4月までに出る花']);
  });

  test('W-1 花2・帯4・品種の行16・「出荷中」の帯1が、ページまで届く', () => {
    expect(all(doc, '[data-spoken]')).toEqual([
      'ストック ハイカルテット、12月、出荷中',
      'ストック アーリーアイアン、1月から2月、生育中',
      'ストック カルテット、3月、生育中',
      'キンギョソウ レジェ、3月から4月、生育中',
    ]);
    expect([count(doc, '[data-bar]'), count(doc, '[data-row]')]).toEqual([4, 16]);
    expect(all(doc, '[data-bar-status]').filter((s) => s === '出荷中')).toHaveLength(1);
    expect(all(doc, '[data-count]')).toHaveLength(16);
  });

  test('W-1 いまの花の3枚が、それぞれの品種の写真で「今作の花」', async () => {
    const figures = select(doc, '[data-now-photo]');
    const got = [];
    for (const f of figures) got.push([squash(f), await photoShown(b, f)]);
    expect(got).toEqual([
      ['今作の花 マリン', 'shu-marine-04.jpg'],
      ['今作の花 ホワイト', 'shu-white-03.jpg'],
      ['今作の花 チェリー', 'shu-cherry-05.jpg'],
    ]);
  });

  test('W-1 商品ページへのボタンは2つで、行き先のページが出来上がりにある', () => {
    const links = select(doc, '[data-forecast-state] a[href^="/products/"]');
    expect(links.map((a) => attr(a, 'href'))).toEqual([`/products/${G0_IMPERFECT}/`, `/products/${G0_MARKET}/`]);
    expect(links.map(squash)).toEqual([expect.stringContaining('10本から買う'), expect.stringContaining('等級と規格を見る')]);
    for (const a of links) expect(fs.existsSync(path.join(b.outDir, attr(a, 'href'), 'index.html'))).toBe(true);
  });

  test('W-2 選んだ2品種だけ「過去の栽培」、残りの11品種は「写真は準備中」', async () => {
    const rows = [];
    for (const li of select(doc, '[data-row]')) if (selectOne(li, 'img')) rows.push([squash(li), await photoShown(b, li)]);
    expect(rows).toEqual([
      ['今作の花 マリン 薄紫 約1千本', 'shu-marine-04.jpg'],
      ['今作の花 ホワイト 白 約1千本', 'shu-white-03.jpg'],
      ['今作の花 チェリー ピンク 約1千本', 'shu-cherry-05.jpg'],
      ['過去の栽培 マリン 淡い紫 約2千本', 'iron-marine.jpg'],
      ['過去の栽培 ローズ 濃いピンク 約1千本', 'quartet-rose.jpg'],
    ]);
    expect(all(doc, '[data-no-photo]')).toEqual(Array(11).fill('写真は準備中'));
  });

  test('W-6 ブラウザの題と、共有したときの題', () => {
    expect(all(doc, 'title')[0]).toBe(TITLE);
    expect(attr(selectOne(doc, 'meta[property="og:title"]'), 'content')).toBe(TITLE);
  });

  test('W-11 出荷予報と同じ写真を使う商品ページの写真が消えない（全ページの写真の参照先が実在する）', () => {
    const market = fs.readFileSync(path.join(b.outDir, 'products', G0_MARKET, 'index.html'), 'utf8');
    for (const f of ['shu-marine-04', 'shu-white-03', 'shu-cherry-05']) expect(market).toContain(`/_astro/${f}.`);
    const got = checkPhotos(b.outDir);
    expect(got.pages).toBeGreaterThan(50);
    expect(got.refs).toBeGreaterThan(800);
    expect(got.missing).toEqual([]);
  });
});

test('W-5 表に無い品種・シリーズ・花だけのデータでも組み立てが成功し、名前がそのまま・「写真は準備中」で出る', async () => {
  const b = await copy.build(
    dec([
      item('ストック', [r('トツゼンノシリーズアカ', '2026-12', '2027-01', 'harvesting')]),
      item('アネモネ', [r('ミストラル ブルー', '2027-01', '2027-02'), r('ポルト', '2027-02', null, 'seedling')]),
    ]),
  );
  expect(b.status, b.output.slice(-3000)).toBe(0);
  const doc = readHtml(page(b));
  expect(all(doc, '[data-row]')).toEqual(['写真は準備中 トツゼンノシリーズアカ 約1千本', '写真は準備中 ミストラル ブルー 約1千本', '写真は準備中 ポルト 約1千本']);
  expect(count(doc, '[data-bar]')).toBe(3);
});
