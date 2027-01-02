// 出荷予報の写真と買うボタン 段2：どの品種に、どの写真と商品ページを当てるか（あらすじ 6章の P-1〜P-10）。
// 期待値は、実物の見本（F0・G0）から手で書く。
// 「当てない」を見るテストには、同じテストの中に「当たる」例を必ず置く（何も返さない関数で緑にならないように）
import { describe, test, expect } from 'vitest';
import { f0, dec, r, item } from './helpers/calendar_inputs.mjs';
import { deepFreeze } from './helpers/builders.mjs';
import { f0With, g0, image, linkShape, photosByRow, product, selected, setStatus, view, G0_IMPERFECT, G0_MARKET } from './helpers/product_inputs.mjs';

const BUY = `/products/${G0_IMPERFECT}/`;
const GRADES = `/products/${G0_MARKET}/`;
const H = 'ハイカルテット';
const harvesting = (variety) => r(variety, '2026-12', '2026-12', 'harvesting');
/** ストックの、出荷中の1品種だけの予報 */
const one = (variety, crop = 'ストック') => dec([item(crop, [harvesting(variety)])]);
/** 1品種だけの予報に当たった写真 */
const photoOf = (v) => Object.values(photosByRow(v))[0];
const photoSrc = (v) => photoOf(v)?.[0] ?? null;

describe('P 写真と商品ページの当て方', () => {
  test('P-1 出荷中・販売中・同じ品種なら、商品の写真で「今作の花」。3つとも違う写真', () => {
    expect(photosByRow(view(f0()))).toEqual({
      'ハイカルテット マリン': ['/_astro/shu-marine-04.g0a.jpg', '今作の花'],
      'ハイカルテット ホワイト': ['/_astro/shu-white-03.g0b.jpg', '今作の花'],
      'ハイカルテット チェリー': ['/_astro/shu-cherry-05.g0c.jpg', '今作の花'],
      'アーリーアイアン マリン': null,
      'アーリーアイアン ホワイト': null,
      'アーリーアイアン チェリー': null,
      'カルテット マリン': null,
      'カルテット ホワイト': null,
      'カルテット ディープイエロー': null,
      'カルテット アプリコット2': null,
      'カルテット ローズ': null,
      'レジェ ホワイト': null,
      'レジェ イエロー': null,
      'レジェ ピンク': null,
      'レジェ ゴールド': null,
      'レジェ ピンクソーダ': null,
    });
  });

  test('P-1b 写真の説明は、花・シリーズ・色の名前が入る', () => {
    const rows = view(f0()).monthList[0].groups[0].rows;
    expect(rows.map((x) => x.photo.alt)).toEqual(['ストック ハイカルテット マリンの花', 'ストック ハイカルテット ホワイトの花', 'ストック ハイカルテット チェリーの花']);
  });

  test('P-2 似た名前には当てない：カルテットも出荷中のとき、ハイカルテットの写真と商品ページがカルテットに付かない', () => {
    const v = view(setStatus('カルテット', 'harvesting'));
    const got = photosByRow(v);
    for (const color of ['マリン', 'ホワイト', 'ディープイエロー', 'アプリコット2', 'ローズ']) expect(got[`カルテット ${color}`], color).toBeNull();
    for (const color of ['マリン', 'ホワイト', 'チェリー']) expect(got[`${H} ${color}`][1], color).toBe('今作の花');
    expect(v.now.links.map((l) => [l.href, l.flowers])).toEqual([
      [BUY, [H]],
      [GRADES, [H]],
    ]);
  });

  test('P-2b 反対の向き：カルテットの商品が、出荷中のハイカルテットに付かない', () => {
    const products = [product('market/1', { varieties: ['カルテット マリン'], varietyPhotos: [{ variety: 'カルテットマリン', image: image('quartet') }] })];
    const both = dec([item('ストック', [harvesting('ハイカルテットマリン'), harvesting('カルテットマリン')])]);
    const v = view(both, { products });
    expect(photosByRow(v)).toEqual({ 'ハイカルテット マリン': null, 'カルテット マリン': ['/_astro/quartet.jpg', '今作の花'] });
    expect(v.now.links.map((l) => l.flowers)).toEqual([['カルテット']]);
  });

  test('P-3 出荷中でなければ商品の写真を使わない（選んだ写真があれば「過去の栽培」、無ければ準備中）', () => {
    const photos = selected({ ストック: { ハイカルテットマリン: 'h-marine.jpg' } });
    const got = photosByRow(view(setStatus(H, 'growing'), { photos }));
    expect(got['ハイカルテット マリン']).toEqual(['/images/forecast/h-marine.jpg', '過去の栽培']);
    expect(got['ハイカルテット ホワイト']).toBeNull();
    expect(got['ハイカルテット チェリー']).toBeNull();
    expect(photosByRow(view(f0(), { photos }))['ハイカルテット マリン']).toEqual(['/_astro/shu-marine-04.g0a.jpg', '今作の花']);
  });

  test.each(['growing', 'bud', 'seedling'])('P-3b 出荷中でなければ買うボタンを出さない（%s）。出荷中に戻すと2つ', (status) => {
    // 選んだ写真を渡し、「いまの花」の場所そのものは出る形にする（場所ごと消えて緑にならないように）
    const photos = selected({ ストック: { ハイカルテットマリン: 'h-marine.jpg' } });
    const off = view(setStatus(H, status), { photos });
    expect(off.now.links).toEqual([]);
    expect(JSON.stringify(off)).not.toContain('/products/');
    expect(linkShape(view(f0(), { photos }))).toHaveLength(2);
  });

  test.each(['out_of_stock', 'seasonal', 'preparing', 'discontinued'])('P-4 販売中でなければ使わない（%s）', (saleStatus) => {
    const products = g0();
    products.forEach((p) => (p.data.saleStatus = saleStatus));
    const v = view(f0(), { products });
    expect(Object.values(photosByRow(v)).filter(Boolean)).toEqual([]);
    expect(v.now.links).toEqual([]);
    products.forEach((p) => (p.data.saleStatus = 'available'));
    const back = view(f0(), { products });
    expect(Object.values(photosByRow(back)).filter(Boolean)).toHaveLength(3);
    expect(back.now.links).toHaveLength(2);
  });

  test.each(['loss_flower', 'dried_flower', 'bouquet', 'craft', 'aroma', 'experience'])('P-4b 切り花でない商品（%s）の写真とページは使わない', (category) => {
    const p = product('x/1', { category, varieties: ['ハイカルテット マリン'], varietyPhotos: [{ variety: 'ハイカルテットマリン', image: image('dried') }] });
    const v = view(one('ハイカルテットマリン'), { products: [p] });
    expect(photoOf(v)).toBeNull();
    expect(v.now.links).toEqual([]);
    p.data.category = 'market';
    const back = view(one('ハイカルテットマリン'), { products: [p] });
    expect(photoOf(back)).toEqual(['/_astro/dried.jpg', '今作の花']);
    expect(back.now.links).toHaveLength(1);
  });

  test('P-5 商品の写真が先、選んだ写真が後', () => {
    const photos = selected({ ストック: { ハイカルテットマリン: 'h-marine.jpg', アーリーアイアンマリン: 'e-marine.jpg' } });
    const got = photosByRow(view(f0(), { photos }));
    expect(got['ハイカルテット マリン']).toEqual(['/_astro/shu-marine-04.g0a.jpg', '今作の花']);
    expect(got['アーリーアイアン マリン']).toEqual(['/images/forecast/e-marine.jpg', '過去の栽培']);
    // 出荷中でも、商品ページに写真が無ければ、選んだ写真は「過去の栽培」
    expect(photosByRow(view(f0(), { products: [], photos }))['ハイカルテット マリン']).toEqual(['/images/forecast/h-marine.jpg', '過去の栽培']);
  });

  test('P-5b 選んだ写真も、花と品種が両方合うときだけ。説明は表のとおり', () => {
    const photos = selected({ キンギョソウ: { アーリーアイアンマリン: 'wrong.jpg', 'レジェ ピンク': 'l-pink.jpg' } });
    const v = view(f0(), { photos });
    const got = photosByRow(v);
    expect(got['アーリーアイアン マリン']).toBeNull();
    expect(got['レジェ ピンク']).toEqual(['/images/forecast/l-pink.jpg', '過去の栽培']);
    expect(got['レジェ ピンクソーダ']).toBeNull();
    const pink = v.monthList.flatMap((m) => m.groups).find((g) => g.series === 'レジェ').rows.find((x) => x.name === 'ピンク');
    expect(pink.photo.alt).toBe('レジェ ピンクの花（過去の栽培）');
  });

  test('P-6 品目の写真で埋めない', () => {
    const photos = { crops: { ストック: { src: '/images/forecast/stock.jpg', alt: 'ストックの花（過去の栽培）', varieties: { カルテットローズ: { src: '/images/forecast/rose.jpg', alt: 'ローズ' } } } } };
    const v = view(f0(), { products: [], photos });
    const got = photosByRow(v);
    expect(Object.entries(got).filter(([, p]) => p !== null)).toEqual([['カルテット ローズ', ['/images/forecast/rose.jpg', '過去の栽培']]]);
    expect(JSON.stringify(v)).not.toContain('stock.jpg');
  });

  describe('P-7 当たる商品が2つのとき（商品の並びを逆にしても同じ）', () => {
    const marine = (slug, cultivationNo, photo) =>
      product(slug, { cultivationNo, varieties: ['ハイカルテット マリン（薄紫）'], varietyPhotos: photo ? [{ variety: 'ハイカルテットマリン', image: image(photo) }] : undefined });
    const both = (products, check) => {
      check(view(one('ハイカルテットマリン'), { products }));
      check(view(one('ハイカルテットマリン'), { products: [...products].reverse() }));
    };

    test('写真：作付け番号の新しいもの', () => {
      both([marine('market/a', '202608', 'old'), marine('market/b', '202701', 'new')], (v) => expect(photoSrc(v)).toBe('/_astro/new.jpg'));
      // 番号の新しさは、市場出荷品かどうかより先
      both([marine('market/a', '202608', 'old'), marine('imperfect/b', '202701', 'new')], (v) => expect(photoSrc(v)).toBe('/_astro/new.jpg'));
    });
    test('写真：同じ番号なら市場出荷品', () => {
      both([marine('imperfect/a', '202701', 'kikakugai'), marine('market/b', '202701', 'ichiba')], (v) => expect(photoSrc(v)).toBe('/_astro/ichiba.jpg'));
    });
    test('写真：番号の新しい商品に写真が無ければ、写真のある商品のもの', () => {
      both([marine('market/a', '202608', 'old'), marine('market/b', '202701', null)], (v) => expect(photoSrc(v)).toBe('/_astro/old.jpg'));
    });
    test('番号が2つ書いてある商品（実物の「202605・202611」）は、新しいほうの番号で比べる', () => {
      both([marine('market/a', '202605・202611', 'two'), marine('market/b', '202607', 'one')], (v) => expect(photoSrc(v)).toBe('/_astro/two.jpg'));
    });
    test('番号の無い商品は後ろ', () => {
      both([marine('market/a', undefined, 'none'), marine('market/b', '202501', 'some')], (v) => expect(photoSrc(v)).toBe('/_astro/some.jpg'));
    });
    test.each(['imperfect', 'market'])('ページ：販売中の %s が2つなら、番号の新しいほうだけ', (category) => {
      both([marine(`${category}/a`, '202608'), marine(`${category}/b`, '202701')], (v) => expect(v.now.links.map((l) => l.href)).toEqual([`/products/${category}/b/`]));
    });
    test('ページ：同じシリーズの色が、別々の規格外品ページに分かれていても、新しいほう1つ', () => {
      const products = [product('imperfect/a', { cultivationNo: '202608', varieties: ['ハイカルテット ホワイト'] }), product('imperfect/b', { cultivationNo: '202701', varieties: ['ハイカルテット マリン'] })];
      const f = dec([item('ストック', [harvesting('ハイカルテットホワイト'), harvesting('ハイカルテットマリン')])]);
      for (const ps of [products, [...products].reverse()]) expect(view(f, { products: ps }).now.links.map((l) => l.href)).toEqual(['/products/imperfect/b/']);
    });
  });

  test.each([
    ['ヒマワリの商品とストック', 'ヒマワリ', 'ストック', false],
    ['スプレーストックの商品とストック', 'スプレーストック', 'ストック', true],
    ['ストックの商品とスプレーストック', 'ストック', 'スプレーストック', false],
    ['トルコキキョウ（ユーストマ）の商品とトルコギキョウ', 'トルコキキョウ（ユーストマ）', 'トルコギキョウ', true],
    ['トルコギキョウの商品とトルコキキョウ', 'トルコギキョウ', 'トルコキキョウ', true],
    ['花の種類の無い商品', undefined, 'ストック', false],
  ])('P-8 違う花とつながない：%s', (_n, flowerType, crop, hit) => {
    const p = product('market/1', { flowerType, varieties: ['マリン'], varietyPhotos: [{ variety: 'マリン', image: image('m') }] });
    // 同じ画面に必ず当たる花を1つ置き、当たらない理由が花の種類だけだと分かるようにする
    const always = product('market/2', { flowerType: 'ダリア', varieties: ['マリン'], varietyPhotos: [{ variety: 'マリン', image: image('dahlia') }] });
    const v = view(dec([item(crop, [harvesting('マリン')]), item('ダリア', [harvesting('マリン')])]), { products: [p, always], names: { crops: {} } });
    const shown = v.monthList[0].groups.map((g) => [g.crop, g.rows[0].photo?.image.src ?? null]);
    expect(Object.fromEntries(shown)).toEqual({ [crop]: hit ? '/_astro/m.jpg' : null, ダリア: '/_astro/dahlia.jpg' });
    expect(v.now.links.map((l) => l.href).sort()).toEqual(hit ? ['/products/market/1/', '/products/market/2/'] : ['/products/market/2/']);
  });

  describe('P-9 「出荷終了」と書いた品種', () => {
    const marineOnly = () => f0With((x) => (x.variety === 'ハイカルテットマリン' ? x : null));
    const write = (products, text) => {
      products.forEach((p) => (p.data.varieties = p.data.varieties.map((v) => (v.includes('マリン') ? text : v))));
      return products;
    };
    test('買うボタンを出さない。写真は「今作の花」のまま', () => {
      const v = view(marineOnly(), { products: write(g0(), 'ハイカルテット マリン（薄紫・出荷終了）') });
      expect(v.now.links).toEqual([]);
      expect(photosByRow(v)).toEqual({ 'ハイカルテット マリン': ['/_astro/shu-marine-04.g0a.jpg', '今作の花'] });
      expect(linkShape(view(marineOnly(), { products: write(g0(), 'ハイカルテット マリン（薄紫）') }))).toEqual([
        ['10本から買う', BUY],
        ['等級と規格を見る', GRADES],
      ]);
    });
    test('終わった品種が1つだけなら、ほかの色のためにボタンは残る', () => {
      const v = view(f0(), { products: write(g0(), 'ハイカルテット マリン（薄紫・出荷終了）') });
      expect(v.now.links.map((l) => l.href)).toEqual([BUY, GRADES]);
    });
    test('片方の商品だけ終わったら、残りの商品のボタンだけ', () => {
      const [imperfect, market] = g0();
      write([imperfect], 'ハイカルテット マリン（薄紫・出荷終了）');
      expect(view(marineOnly(), { products: [imperfect, market] }).now.links.map((l) => l.href)).toEqual([GRADES]);
    });
  });

  test.each([
    ['実物：空白だけ', 'ハイカルテット ホワイト', 'ハイカルテットホワイト'],
    ['実物：空白とかっこ', 'ハイカルテット マリン（薄紫）', 'ハイカルテットマリン'],
    ['実物：空白とかっこ', 'ハイカルテット チェリー（ピンク）', 'ハイカルテットチェリー'],
    ['全角の空白', 'ハイカルテット　マリン（薄紫）', 'ハイカルテットマリン'],
    ['半角のかっこ', 'ハイカルテット マリン(薄紫)', 'ハイカルテットマリン'],
    ['予報の側に空白', 'ハイカルテットマリン', 'ハイカルテット　マリン'],
  ])('P-10 かっこと空白を外して比べる（%s：%s）', (_n, written, variety) => {
    const products = [product('market/1', { varieties: [written], varietyPhotos: [{ variety: written.replace(/[（(].*$/, ''), image: image('hit') }] })];
    const v = view(one(variety), { products });
    expect(photoSrc(v)).toBe('/_astro/hit.jpg');
    expect(v.now.links.map((l) => l.href)).toEqual(['/products/market/1/']);
  });

  test('P-11 入力を書き換えない。商品と写真を渡しても、暦と一覧の並び・本数は段1と同じ', () => {
    const photos = selected({ ストック: { アーリーアイアンマリン: 'e-marine.jpg' } });
    const input = deepFreeze({ f: f0(), products: g0(), photos });
    const v = view(input.f, { products: input.products, photos: input.photos });
    const plain = view(f0(), { products: [] });
    const strip = (m) => m.groups.map((g) => [g.crop, g.series, g.statusLabel, g.rows.map((x) => [x.name, x.note, x.countLabel])]);
    expect(v.bars).toEqual(plain.bars);
    expect(v.monthList.map(strip)).toEqual(plain.monthList.map(strip));
    expect(Object.values(photosByRow(v)).filter(Boolean)).toHaveLength(4);
  });
});
