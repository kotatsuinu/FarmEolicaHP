// 出荷予報の「いまの花」 段2：いちばん上に出す写真・文・ボタン（あらすじ 6章の B-1〜B-8）。
// 前半は表示用の形、後半は本物の描き方で描いた画面。期待値は手書き
import { describe, test, expect, afterAll } from 'vitest';
import { closeAstro, renderComponent } from './helpers/astro_container.mjs';
import { countAttr, LEAK } from './helpers/builders.mjs';
import { f0, dec, jan, r, item, NAMES } from './helpers/calendar_inputs.mjs';
import { f0With, g0, image, linkShape, product, selected, setStatus, srcOf, startsWith, view, G0_IMPERFECT, G0_MARKET } from './helpers/product_inputs.mjs';

afterAll(closeAstro);
const render = (v) => renderComponent('/src/components/forecast/ForecastCalendar.astro', { view: v });

const BUY = `/products/${G0_IMPERFECT}/`;
const GRADES = `/products/${G0_MARKET}/`;
const LINE = 'https://lin.ee/SJuWU3S';
const H3 = { ハイカルテットマリン: 'h-m.jpg', ハイカルテットホワイト: 'h-w.jpg', ハイカルテットチェリー: 'h-c.jpg' };
const E3 = { アーリーアイアンマリン: 'e-m.jpg', アーリーアイアンホワイト: 'e-w.jpg', アーリーアイアンチェリー: 'e-c.jpg' };
/** F0 からハイカルテットを抜き、1月5日にしたもの */
const f0January = () => ({ ...f0With((x) => (startsWith('ハイカルテット')(x) ? null : x)), generated_at: '2027-01-05T04:00:00+09:00' });
const shots = (v) => v.now.photos.map((p) => [p.name, srcOf(p.photo).split('/').at(-1), p.photo.label]);

describe('B いまの花（表示用の形）', () => {
  test('B-1 出荷中：写真3枚は一覧の並び・ボタン2つ・文', () => {
    const { now } = view(f0());
    expect(now.kind).toBe('shipping');
    expect([now.lead, now.flowers]).toEqual(['いま出荷中', ['ストック ハイカルテット（3色）']]);
    expect(shots(view(f0()))).toEqual([
      ['マリン', 'shu-marine-04.g0a.jpg', '今作の花'],
      ['ホワイト', 'shu-white-03.g0b.jpg', '今作の花'],
      ['チェリー', 'shu-cherry-05.g0c.jpg', '今作の花'],
    ]);
    expect(linkShape(view(f0()))).toEqual([
      ['10本から買う', BUY],
      ['等級と規格を見る', GRADES],
    ]);
  });

  test('B-2 「10本から」の数字は、単価表のいちばん小さい本数（表の順に左右されない）', () => {
    const label = (priceTiers) => {
      const products = g0();
      products[0].data.priceTiers = priceTiers;
      return view(f0(), { products }).now.links[0].label;
    };
    const tier = (minQuantity) => ({ minQuantity, unitPrice: 100 });
    expect(label([tier(50), tier(20), tier(100)])).toBe('20本から買う');
    expect(label([tier(5)])).toBe('5本から買う');
    expect(label(undefined)).toBe('商品ページを見る');
    expect(label([])).toBe('商品ページを見る');
  });

  test('B-3 出荷中・写真なし：写真は0枚、文とボタンは出る。商品ページも無ければボタンは0（公式LINEだけ）', () => {
    const products = g0();
    delete products[1].data.varietyPhotos;
    const { now } = view(f0(), { products });
    expect([now.kind, now.lead, now.flowers, now.photos]).toEqual(['shipping', 'いま出荷中', ['ストック ハイカルテット（3色）'], []]);
    expect(now.links.map((l) => l.href)).toEqual([BUY, GRADES]);
    const none = view(f0(), { products: [] }).now;
    expect([none.kind, none.flowers, none.photos, none.links]).toEqual(['shipping', ['ストック ハイカルテット（3色）'], [], []]);
  });

  test('B-4 出荷中なし・次の花に写真あり：次の花の過去の写真・「次は1月」・ボタンなし', () => {
    const v = view(f0January(), { photos: selected({ ストック: E3 }) });
    expect([v.now.kind, v.now.lead, v.now.flowers]).toEqual(['next', '次は1月', ['ストック アーリーアイアン（3色）']]);
    expect(shots(v)).toEqual([
      ['マリン', 'e-m.jpg', '過去の栽培'],
      ['ホワイト', 'e-w.jpg', '過去の栽培'],
      ['チェリー', 'e-c.jpg', '過去の栽培'],
    ]);
    expect(v.now.links).toEqual([]);
  });

  test('B-4b 次に出る花が7か月より先でも、写真があれば出る', () => {
    const v = view(dec([item('ストック', [r('カルテットローズ', '2027-08', '2027-08')])]), { photos: selected({ ストック: { カルテットローズ: 'rose.jpg' } }) });
    expect([v.now.lead, v.now.photos.length]).toEqual(['次は8月', 1]);
  });

  test('B-5 出荷中なし・次の花に写真なし：もっと先の花に写真があっても使わず、暦から始める', () => {
    const later = selected({ ストック: { カルテットローズ: 'rose.jpg' } });
    const v = view(f0January(), { photos: later });
    expect(v.now).toBeNull();
    // その写真は、一覧には出ている
    expect(JSON.stringify(v.monthList)).toContain('rose.jpg');
  });

  test('B-6 写真は3枚まで。一覧の並びの先から', () => {
    // アーリーアイアンのマリンも出荷中にして、写真ありの出荷中を4品種にする（1〜2月 → 12〜2月なので、12月だけのハイカルテットの後ろ）
    const f = f0With((x) => (x.variety === 'アーリーアイアンマリン' ? { ...x, status: 'harvesting' } : x));
    const photos = selected({ ストック: { ...H3, ...E3 } });
    expect(shots(view(f, { products: [], photos })).map((s) => s[1])).toEqual(['h-m.jpg', 'h-w.jpg', 'h-c.jpg']);
    expect(shots(view(f0(), { products: [], photos })).map((s) => s[1])).toEqual(['h-m.jpg', 'h-w.jpg', 'h-c.jpg']);
    // 写真の無い品種は飛ばす（空の枠を出さない）
    const two = selected({ ストック: { ハイカルテットチェリー: 'h-c.jpg', アーリーアイアンマリン: 'e-m.jpg' } });
    expect(shots(view(f, { products: [], photos: two }))).toEqual([
      ['チェリー', 'h-c.jpg', '過去の栽培'],
      ['マリン', 'e-m.jpg', '過去の栽培'],
    ]);
  });

  test('B-6b 同じ品種が2行（作付けが2つ）出荷中でも、同じ写真は1枚だけ', () => {
    const f = f0();
    f.items[0].rows.push(r('ハイカルテットマリン', '2026-12', '2027-01', 'harvesting', '約2千本'));
    const v = view(f);
    expect(shots(v).map((s) => s[0])).toEqual(['マリン', 'ホワイト', 'チェリー']);
    expect(v.monthList[0].groups[0].rows.filter((x) => x.name === 'マリン')).toHaveLength(2);
  });

  test('B-6c 写真の下のシリーズ名は、シリーズが2つ以上のときだけ', () => {
    const photos = selected({ ストック: { ...H3, ...E3 } });
    expect(view(f0(), { photos }).now.photos.map((p) => p.group)).toEqual([null, null, null]);
    const f = f0With((x) => (x.variety === 'アーリーアイアンマリン' ? { ...x, status: 'harvesting' } : x.variety === 'ハイカルテットホワイト' ? null : x));
    expect(view(f, { photos }).now.photos.map((p) => [p.group, p.name])).toEqual([
      ['ハイカルテット', 'マリン'],
      ['ハイカルテット', 'チェリー'],
      ['アーリーアイアン', 'マリン'],
    ]);
  });

  describe('B-7 出荷中のシリーズが2つのとき', () => {
    const both = () => setStatus('アーリーアイアン', 'harvesting');
    const early = (slug, over) => product(slug, { varieties: ['アーリーアイアン マリン（淡い紫）'], priceTiers: [{ minQuantity: 20, unitPrice: 1 }], ...over });
    test('別々の商品ページなら、ボタンにシリーズ名が付く（商品の並びを逆にしても同じ）', () => {
      const products = [...g0(), early('imperfect/09')];
      for (const ps of [products, [...products].reverse()])
        expect(linkShape(view(both(), { products: ps }))).toEqual([
          ['ハイカルテットを10本から買う', BUY],
          ['アーリーアイアンを20本から買う', '/products/imperfect/09/'],
          ['ハイカルテットの等級と規格を見る', GRADES],
        ]);
    });
    test('同じ商品ページなら1つで、シリーズ名は付かない', () => {
      const one = early('imperfect/09', { varieties: ['アーリーアイアン マリン', 'ハイカルテット マリン'] });
      expect(linkShape(view(both(), { products: [one] }))).toEqual([['20本から買う', '/products/imperfect/09/']]);
    });
    test('片方のシリーズにしかページが無いときも、どちらの花か分かるように名前が付く', () => {
      expect(linkShape(view(both(), { products: [early('imperfect/09', { priceTiers: undefined })] }))).toEqual([['アーリーアイアンの商品ページを見る', '/products/imperfect/09/']]);
    });
    test('花の種類も違うときは、花の名前から書く', () => {
      const f = f0With((x) => (x.variety.startsWith('レジェ') ? { ...x, status: 'harvesting' } : x));
      const products = [g0()[0], product('imperfect/10', { flowerType: 'キンギョソウ', varieties: ['レジェ ピンク'], priceTiers: [{ minQuantity: 10, unitPrice: 1 }] })];
      expect(linkShape(view(f, { products }))).toEqual([
        ['ストック ハイカルテットを10本から買う', BUY],
        ['キンギョソウ レジェを10本から買う', '/products/imperfect/10/'],
      ]);
    });
  });

  test('B-8 今作と過去の写真が混ざっても、1枚ずつ正しい札が付く', () => {
    const products = g0();
    products[1].data.varietyPhotos = products[1].data.varietyPhotos.filter((p) => p.variety === 'ハイカルテットチェリー');
    const v = view(f0(), { products, photos: selected({ ストック: { ハイカルテットマリン: 'h-m.jpg' } }) });
    expect(shots(v)).toEqual([
      ['マリン', 'h-m.jpg', '過去の栽培'],
      ['チェリー', 'shu-cherry-05.g0c.jpg', '今作の花'],
    ]);
  });

  test('B-9 品種名の無い花だけが出荷中でも、文だけ出て止まらない', () => {
    const { now } = view(dec([item('ストック', [r(null, '2026-12', '2026-12', 'harvesting')])]));
    expect([now.lead, now.flowers, now.photos, now.links]).toEqual(['いま出荷中', ['ストック'], [], []]);
  });
});

// ── 画面 ──
const strip = (s) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** 目印の付いた要素（section・li など、同じ名前の入れ子が無いもの）の中身 */
const blocks = (html, tag, attr) => [...html.matchAll(new RegExp(String.raw`<${tag}[^>]*\b${attr}(?=[\s=>])[^>]*>([\s\S]*?)</${tag}>`, 'g'))].map((m) => m[1]);
const nowOf = (html) => blocks(html, 'section', 'data-now')[0];
const buttons = (html) => [...nowOf(html).matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [strip(m[2]).replace(/\s*→$/, ''), m[1]]);
const imgs = (html) => [...html.matchAll(/<img\b[^>]*>/g)].map((m) => decodeURIComponent(m[0]));

describe('R いまの花と写真（画面）', () => {
  test('B-1 F0＋G0：写真3枚・札・ボタン3つと行き先', async () => {
    const html = await render(view(f0()));
    const figures = blocks(html, 'figure', 'data-now-photo');
    expect(figures.map(strip)).toEqual(['今作の花 マリン', '今作の花 ホワイト', '今作の花 チェリー']);
    const files = figures.map((f) => ['shu-marine-04', 'shu-white-03', 'shu-cherry-05'].filter((n) => imgs(f)[0].includes(n)));
    expect(files).toEqual([['shu-marine-04'], ['shu-white-03'], ['shu-cherry-05']]);
    expect(strip(nowOf(html))).toContain('いま出荷中 ストック ハイカルテット（3色）');
    expect(buttons(html)).toEqual([
      ['10本から買う 個人の方も', BUY],
      ['等級と規格を見る 花屋・市場の方', GRADES],
      ['公式LINEで聞く', LINE],
    ]);
  }, 120000);

  test('B-3 写真なし・商品ページなし：枠は出さず、文と公式LINEだけ', async () => {
    const html = await render(view(f0(), { products: [] }));
    expect(countAttr(html, 'data-now-photo')).toBe(0);
    expect(imgs(html)).toEqual([]);
    expect(strip(nowOf(html))).toContain('いま出荷中 ストック ハイカルテット（3色）');
    expect(buttons(html)).toEqual([['公式LINEで聞く', LINE]]);
  });

  test('B-4 次の花：「過去の栽培」の札・「次は1月」・公式LINEだけ', async () => {
    const html = await render(view(f0January(), { photos: selected({ ストック: E3 }) }));
    expect(blocks(html, 'figure', 'data-now-photo').map(strip)).toEqual(['過去の栽培 マリン', '過去の栽培 ホワイト', '過去の栽培 チェリー']);
    expect(strip(nowOf(html))).toContain('次は1月 ストック アーリーアイアン（3色）');
    expect(buttons(html)).toEqual([['公式LINEで聞く', LINE]]);
    expect(html).not.toContain('今作の花');
  });

  test('B-5 どちらも無ければ、暦から始まる', async () => {
    const html = await render(view(f0January()));
    expect(countAttr(html, 'data-now')).toBe(0);
    expect(countAttr(html, 'data-calendar')).toBe(1);
    expect(html).not.toContain('公式LINEで聞く');
  });

  test('P 一覧の行：写真・札・「写真は準備中」が品種どおり', async () => {
    const photos = selected({ ストック: { アーリーアイアンマリン: 'e-m.jpg' }, キンギョソウ: { レジェピンクソーダ: 'soda.jpg' } });
    const html = await render(view(f0(), { photos }));
    const rows = blocks(html, 'li', 'data-row').map((h) => [strip(h), /([\w-]+)\.(?:g0\w\.)?jpg/.exec(imgs(h)[0] ?? '')?.[1] ?? null]);
    expect(rows).toHaveLength(16);
    expect(rows.slice(0, 5)).toEqual([
      ['今作の花 マリン 薄紫 約1千本', 'shu-marine-04'],
      ['今作の花 ホワイト 白 約1千本', 'shu-white-03'],
      ['今作の花 チェリー ピンク 約1千本', 'shu-cherry-05'],
      ['過去の栽培 マリン 淡い紫 約2千本', 'e-m'],
      ['写真は準備中 ホワイト 白 約2千本', null],
    ]);
    expect(rows.at(-1)).toEqual(['過去の栽培 ピンクソーダ 淡いピンク 約1千本', 'soda']);
    expect([countAttr(html, 'data-no-photo'), rows.filter((x) => x[1] !== null).length]).toEqual([11, 5]);
  });

  test('P-6 品目の写真だけの表なら、16品種とも準備中で、写真は1枚も出ない', async () => {
    const photos = { crops: { ストック: { src: '/images/forecast/stock.jpg', alt: 'ストックの花（過去の栽培）', varieties: {} } } };
    const html = await render(view(f0(), { products: [], photos }));
    expect(countAttr(html, 'data-no-photo')).toBe(16);
    expect(html).not.toContain('stock.jpg');
    expect(imgs(html)).toEqual([]);
  });

  test('R-1 いまの花は、見出しの日付と暦の間', async () => {
    const html = await render(view(f0()));
    const order = ['data-title', '12月26日 朝の時点', 'data-now', 'data-calendar', 'data-month-list', 'data-ask'].map((s) => html.search(new RegExp(String.raw`${s}(?=[\s=><])`)));
    expect(order.every((i) => i >= 0), String(order)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  test('R-4 花・品種・写真の説明・ボタンに入った記号は文字として出る', async () => {
    const bad = '"><script>alert(1)</script>';
    const photos = { crops: { ダリア: { varieties: { [`アルファ赤${bad}`]: { src: '/images/forecast/x.jpg', alt: `説明${bad}` } } } } };
    const products = [product('imperfect/1', { flowerType: 'ダリア', varieties: [`アルファ赤${bad}`] }), product('imperfect/2', { flowerType: 'ダリア', varieties: [`デルタ${bad}`] })];
    const html = await render(view(dec([item('ダリア', [r(`アルファ赤${bad}`, '2026-12', '2026-12', 'harvesting'), r(`デルタ${bad}`, '2026-12', '2026-12', 'harvesting')])]), { photos, products, names: NAMES }));
    expect(imgs(html).length).toBeGreaterThanOrEqual(2);
    expect(buttons(html)).toHaveLength(3);
    // 写真の説明は引用符の中なので、引用符だけが書き換わる（途中で閉じない）。引用符の外には、そのままの記号が1つも無い
    const alts = [...html.matchAll(/ alt="([^"]*)"/g)].map((m) => m[1].replaceAll('&#34;', '"'));
    expect(alts).toEqual([`説明${bad}`, `説明${bad}`]);
    expect(html.replace(/="[^"]*"/g, '')).not.toContain('<script>alert');
  });

  test('R-5 商品ページの知らない項目・生の本数・元の番号は出ない', async () => {
    const products = g0();
    products.forEach((p, i) => {
      Object.assign(p, { memo: LEAK.strings[2 + i], id: LEAK.strings[i] });
      Object.assign(p.data, { cultivationNo: LEAK.strings[i], planned_count: LEAK.numbers[i], memo: LEAK.strings[5] });
      (p.data.varietyPhotos ?? []).forEach((x) => Object.assign(x, { photo_no: LEAK.strings[6] }));
    });
    const html = await render(view(f0(), { products }));
    expect(countAttr(html, 'data-now-photo')).toBe(3);
    for (const m of LEAK.strings) expect(html, m).not.toContain(m);
    for (const n of LEAK.numbers) expect(html, String(n)).not.toContain(String(n));
  });

  test('R-7 いちばん上の写真は先に、一覧の写真は近づいてから読み込む。大きさに合わせた写真を選べる', async () => {
    const html = await render(view(f0(), { photos: selected({ ストック: E3 }) }));
    const top = blocks(html, 'figure', 'data-now-photo').flatMap(imgs);
    const list = blocks(html, 'li', 'data-row').flatMap(imgs);
    expect([top.length, list.length]).toEqual([3, 6]);
    for (const x of top) expect(x).toContain('loading="eager"');
    for (const x of list) expect(x).toContain('loading="lazy"');
    for (const x of [...top, ...list.slice(0, 3)]) expect(x).toMatch(/srcset="[^"]+ \d+w/);
    for (const x of [...top, ...list]) expect(x).toMatch(/alt="[^"]+"/);
  });

  test('R-8 1月に「次は1月」（今月から始まる、まだ出荷中でない花）と出る', async () => {
    const html = await render(view(jan([item('ストック', [r('アルファ赤', '2027-01', '2027-01')])]), { names: NAMES, photos: selected({ ストック: { アルファ赤: 'a.jpg' } }) }));
    expect(strip(nowOf(html))).toContain('次は1月 ストック アルファ（1色）');
  });
});
