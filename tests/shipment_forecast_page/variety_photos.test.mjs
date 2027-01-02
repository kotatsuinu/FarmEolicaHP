// 出荷予報の写真 段2：園主が選んだ写真の表・写真のファイル・商品ページの varietyPhotos の検査（あらすじ 6章の M-2〜M-5）。
// M-1（今の写真の表の検査）は photos_map.test.mjs のまま。
// 「問題なし」を見る検査には、壊れた見本を見つけることの確かめを必ず付ける
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { findVarietyPhotoProblems, loadVarietyPhotos } from '../../src/lib/shipmentForecast/varietyPhotos.ts';
import { realNames } from './helpers/calendar_inputs.mjs';
import { jpegInfo, selectedPhotoProblems, sharp } from './helpers/jpeg_info.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PHOTO_DIR = path.join(PUBLIC_DIR, 'images/forecast');
const PRODUCTS_DIR = path.join(ROOT, 'src/content/products');
const realTable = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/shipment_forecast_variety_photos.json'), 'utf8'));

const req = createRequire(import.meta.url);
const yaml = createRequire(req.resolve('astro/package.json'))('js-yaml');

let tmp;
let pub; // 作り物の public
beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfp-variety-'));
  pub = path.join(tmp, 'public');
  for (const f of ['images/forecast/ok.jpg', 'images/forecast/ok2.jpg', 'images/top/a.jpg']) {
    fs.mkdirSync(path.dirname(path.join(pub, f)), { recursive: true });
    fs.writeFileSync(path.join(pub, f), 'x');
  }
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const OK = { src: '/images/forecast/ok.jpg', alt: 'カルテット ローズの花（過去の栽培）' };
const stock = (varieties) => ({ crops: { ストック: { varieties } } });
const problems = (table) => findVarietyPhotoProblems(table, realNames(), pub);

describe('M-2 写真の表の形（違えばビルドを止める）', () => {
  test('品種の写真だけの表・0件の表は通る', () => {
    expect(problems(stock({ カルテットローズ: OK, 'ハイカルテット マリン': { src: '/images/forecast/ok2.jpg', alt: 'x' } }))).toEqual([]);
    expect(problems({ crops: {} })).toEqual([]);
  });

  test.each([
    ['ファイルが無い', { src: '/images/forecast/none.jpg', alt: 'x' }, 'ファイルが無い'],
    ['大文字小文字だけ違う', { src: '/images/forecast/OK.jpg', alt: 'x' }, 'ファイルが無い'],
    ['説明が無い', { src: OK.src }, '説明が無い'],
    ['説明が空白だけ', { src: OK.src, alt: ' ' }, '説明が無い'],
    ['置き場の外（実在する）', { src: '/images/top/a.jpg', alt: 'x' }, '置き場の外'],
    ['置き場の外へ戻る書き方（実在する）', { src: '/images/forecast/../top/a.jpg', alt: 'x' }, '置き場の外'],
    ['写真の場所が無い', { alt: 'x' }, '写真の場所が無い'],
    ['写真が文字だけ', '/images/forecast/ok.jpg', '写真の場所が無い'],
  ])('品種の写真の欠けを見つける：%s', (_n, entry, why) => {
    const bad = problems(stock({ カルテットローズ: entry, カルテットマリン: { src: '/images/forecast/ok2.jpg', alt: 'x' } }));
    expect(bad).toEqual([expect.stringContaining(why)]);
    expect(bad[0]).toContain('カルテットローズ');
  });

  test.each([
    ['最上位が配列', []],
    ['crops が無い', {}],
    ['crops が配列', { crops: [] }],
    ['花の中身が無い', { crops: { ストック: null } }],
    ['varieties が無い', { crops: { ストック: {} } }],
    ['varieties が配列', { crops: { ストック: { varieties: [OK] } } }],
    ['品目の写真が書いてある（今の表の形）', { crops: { ストック: { ...OK, varieties: { カルテットローズ: OK } } } }],
  ])('形の違いを見つける：%s', (_n, table) => {
    expect(problems(table).length).toBeGreaterThan(0);
  });

  test('読み込みは、問題があれば表のファイル名と問題を全部書いて止まる。無ければそのまま返す', () => {
    const good = stock({ カルテットローズ: OK });
    expect(loadVarietyPhotos(good, realNames(), pub)).toEqual(good);
    const load = () => loadVarietyPhotos(stock({ カルテットローズ: { src: OK.src }, カルテットマリン: { src: '/images/forecast/none.jpg', alt: 'x' } }), realNames(), pub);
    expect(load).toThrow('shipment_forecast_variety_photos.json');
    expect(load).toThrow(/カルテットローズ[\s\S]*カルテットマリン/);
  });
});

describe('M-4 品種名は、名前の表にあるものだけ', () => {
  test.each([
    ['色の書き間違い', stock({ カルテットマリーン: OK }), 'カルテットマリーン'],
    ['シリーズの書き間違い', stock({ カルテトローズ: OK }), 'カルテトローズ'],
    ['花の書き間違い', { crops: { ストツク: { varieties: { カルテットローズ: OK } } } }, 'ストツク'],
    ['別の花の品種', { crops: { キンギョソウ: { varieties: { カルテットローズ: OK } } } }, 'カルテットローズ'],
  ])('%s を見つける', (_n, table, name) => {
    expect(problems(table)).toEqual([expect.stringContaining(name)]);
  });
  test('同じ写真を2品種に使った表を見つける（花が違っても）', () => {
    expect(problems(stock({ カルテットローズ: OK, カルテットマリン: OK }))).toEqual([expect.stringContaining('同じ写真')]);
    expect(problems({ crops: { ストック: { varieties: { カルテットローズ: OK } }, キンギョソウ: { varieties: { レジェピンク: OK } } } })).toEqual([expect.stringContaining('同じ写真')]);
  });
  test('空白だけ違う同じ品種が2つある表を見つける', () => {
    expect(problems(stock({ カルテットローズ: OK, 'カルテット ローズ': { src: '/images/forecast/ok2.jpg', alt: 'x' } }))).toEqual([expect.stringContaining('同じ品種')]);
  });
  test('実物の表は問題0件（実物の名前の表・実物の写真の置き場で）', () => {
    expect(findVarietyPhotoProblems(realTable(), realNames(), PUBLIC_DIR)).toEqual([]);
  });
});

const jpeg = (width, height, exif) => {
  const img = sharp({ create: { width, height, channels: 3, background: '#a08' } });
  return (exif ? img.withExif(exif) : img).jpeg().toBuffer();
};
const GPS = { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '37/1 29/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '141/1 0/1 0/1' } };

describe('M-3 選んだ写真のファイル（公開のリポジトリに置くので、付帯情報を残さない）', () => {
  test('位置情報入り・機種名入りの写真を見つける。付帯情報の無い写真は通る', async () => {
    expect(selectedPhotoProblems(await jpeg(40, 30, GPS))).toEqual([expect.stringContaining('付帯情報 e1:Exif'), '位置情報']);
    expect(selectedPhotoProblems(await jpeg(40, 30, { IFD0: { Model: 'iPhone 14 Pro' } }))).toEqual([expect.stringContaining('付帯情報 e1:Exif')]);
    expect(selectedPhotoProblems(await jpeg(40, 30))).toEqual([]);
  });
  test('実物の stock.jpg（機種名入り・位置情報なし）で、読み取りが働いていることを見る', () => {
    const buf = fs.readFileSync(path.join(PHOTO_DIR, 'stock.jpg'));
    expect(buf.includes('iPhone 14 Pro')).toBe(true);
    expect(selectedPhotoProblems(buf).join()).toContain('付帯情報 e1:Exif');
    expect(jpegInfo(buf)).toMatchObject({ width: 1190, height: 1272, hasLocation: false });
  });
  test('長い辺 1200 は通り、1201 は落ちる（縦・横とも）', async () => {
    expect(selectedPhotoProblems(await jpeg(1200, 30))).toEqual([]);
    expect(selectedPhotoProblems(await jpeg(30, 1200))).toEqual([]);
    expect(selectedPhotoProblems(await jpeg(1201, 30))).toEqual(['長い辺 1201px']);
    expect(selectedPhotoProblems(await jpeg(30, 1201))).toEqual(['長い辺 1201px']);
  });
  test('実物：置き場の全部のファイル（今の品目の写真 stock.jpg のほか）が決まりどおりで、表に載っている', () => {
    const files = fs.readdirSync(PHOTO_DIR).filter((f) => f !== 'stock.jpg');
    expect(files.flatMap((f) => selectedPhotoProblems(fs.readFileSync(path.join(PHOTO_DIR, f))).map((x) => `${f}: ${x}`))).toEqual([]);
    const listed = Object.values(realTable().crops).flatMap((c) => Object.values(c.varieties).map((v) => path.posix.basename(v.src)));
    expect(files.sort()).toEqual(listed.sort());
  });
});

// ── 商品ページの側 ──
const plain = (s) => s.replace(/[\s　]/g, '');
/** 商品ページ1つ（index.md のあるフォルダ）の varietyPhotos の件数と問題 */
function checkProduct(dir) {
  const md = fs.readFileSync(path.join(dir, 'index.md'), 'utf8');
  const data = yaml.load(/^---\r?\n([\s\S]*?)\r?\n---/.exec(md)[1]);
  const list = data.varietyPhotos ?? [];
  const known = (data.varieties ?? []).map((v) => plain(v).replace(/[（(][^（()）]*[)）]$/, ''));
  const bad = [];
  for (const { variety, image } of list) {
    if (!known.includes(plain(variety))) bad.push(`${variety}: この商品の品種に無い`);
    const file = path.join(dir, image);
    if (!fs.readdirSync(path.dirname(file)).includes(path.basename(file))) bad.push(`${variety}: 写真が無い`);
    else if (jpegInfo(fs.readFileSync(file)).hasLocation) bad.push(`${variety}: 位置情報`);
  }
  if (new Set(list.map((x) => path.posix.normalize(x.image))).size < list.length) bad.push('同じ写真を2品種に使っている');
  if (new Set(list.map((x) => plain(x.variety))).size < list.length) bad.push('同じ品種が2つある');
  return { count: list.length, bad };
}

describe('M-5 商品ページの varietyPhotos', () => {
  test('検査器が、書き間違い・無い写真・位置情報・使い回しを見つける', async () => {
    const dir = path.join(tmp, 'product');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'a.jpg'), await jpeg(40, 30));
    fs.writeFileSync(path.join(dir, 'gps.jpg'), await jpeg(40, 30, GPS));
    const check = (photos) => {
      const list = photos.map(([v, f]) => `  - variety: "${v}"\n    image: "./${f}"`).join('\n');
      fs.writeFileSync(path.join(dir, 'index.md'), `---\nname: "x"\nvarieties:\n  - "ハイカルテット マリン（薄紫）"\n  - "ハイカルテット ホワイト"\nvarietyPhotos:\n${list}\n---\n本文\n`);
      return checkProduct(dir);
    };
    expect(check([['ハイカルテットマリン', 'a.jpg']])).toEqual({ count: 1, bad: [] });
    expect(check([['ハイカルテットマリーン', 'a.jpg']]).bad).toEqual(['ハイカルテットマリーン: この商品の品種に無い']);
    expect(check([['ハイカルテットマリン', 'A.jpg']]).bad).toEqual(['ハイカルテットマリン: 写真が無い']);
    expect(check([['ハイカルテットマリン', 'gps.jpg']]).bad).toEqual(['ハイカルテットマリン: 位置情報']);
    expect(check([['ハイカルテットマリン', 'a.jpg'], ['ハイカルテットホワイト', 'a.jpg']]).bad).toEqual(['同じ写真を2品種に使っている']);
  });

  test('実物：varietyPhotos を書いた商品が1つ以上あり、全部問題なし（販売が終わった商品も読む。ひな形は除く）', () => {
    const dirs = fs
      .readdirSync(PRODUCTS_DIR, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name === 'index.md' && !e.parentPath.includes('_template'))
      .map((e) => e.parentPath);
    expect(dirs.length).toBeGreaterThan(20);
    const got = dirs.map((d) => ({ dir: path.basename(d), ...checkProduct(d) })).filter((x) => x.count > 0);
    expect(got.length).toBeGreaterThan(0);
    expect(got.filter((x) => x.bad.length > 0)).toEqual([]);
  });

  test('実物：ハイカルテット3色は、園主が商品ページのために選んだ3枚', () => {
    const md = fs.readFileSync(path.join(PRODUCTS_DIR, 'market/07_202701-spray-stock/index.md'), 'utf8');
    expect(yaml.load(/^---\r?\n([\s\S]*?)\r?\n---/.exec(md)[1]).varietyPhotos).toEqual([
      { variety: 'ハイカルテットマリン', image: './shu-marine-04.jpg' },
      { variety: 'ハイカルテットホワイト', image: './shu-white-03.jpg' },
      { variety: 'ハイカルテットチェリー', image: './shu-cherry-05.jpg' },
    ]);
  });
});
