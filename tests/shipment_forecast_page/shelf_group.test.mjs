// トップ「いま買える花」の同じ作付けまとめ（src/lib/products/shelfGroup.ts）のテスト。期待値は手書き。
import { describe, test, expect } from 'vitest';
import { groupShelfItems, colorName, groupSubLine, groupLink, groupView } from '../../src/lib/products/shelfGroup.ts';

const p = (slug, data) => ({ slug, data: { name: slug, category: 'imperfect', ...data } });

describe('groupShelfItems（束ね方）', () => {
  test('S-1 作付番号が無い・1件だけの商品は1枚のまま', () => {
    const items = [p('a', {}), p('b', { cultivationNo: '202603' }), p('c', { cultivationNo: '202604' })];
    expect(groupShelfItems(items).map((c) => c.kind)).toEqual(['single', 'single', 'single']);
  });

  test('S-2 同じ作付番号が2件なら1枚にまとめ、最初の商品の位置に置く', () => {
    const items = [p('a', {}), p('b', { cultivationNo: '202603' }), p('c', {}), p('d', { cultivationNo: '202603' })];
    const out = groupShelfItems(items);
    expect(out.map((c) => c.kind)).toEqual(['single', 'group', 'single']);
    expect(out[1].items.map((x) => x.slug)).toEqual(['b', 'd']);
  });

  test('S-3 束の中は market が最後（入力で market が先でも）', () => {
    const items = [
      p('m', { cultivationNo: '1', category: 'market' }),
      p('x', { cultivationNo: '1', category: 'imperfect' }),
      p('y', { cultivationNo: '1', category: 'bouquet' }),
    ];
    expect(groupShelfItems(items)[0].items.map((x) => x.slug)).toEqual(['x', 'y', 'm']);
  });

  test('S-4 カードの枚数は束ねた後で数える（5商品→2束+1枚=3枚）', () => {
    const items = [
      p('a', { cultivationNo: '1' }), p('b', { cultivationNo: '1' }),
      p('c', { cultivationNo: '2' }), p('d', { cultivationNo: '2' }), p('e', {}),
    ];
    expect(groupShelfItems(items)).toHaveLength(3);
  });
});

describe('colorName / groupSubLine（色名）', () => {
  test('C-1 最初の空白より後ろ・末尾の（…）を除く（半角・全角の空白）', () => {
    expect(colorName('ハイカルテット マリン（薄紫）')).toBe('マリン');
    expect(colorName('ハイカルテット　ホワイト')).toBe('ホワイト');
    expect(colorName('チャンピオン スカイ ブルー')).toBe('スカイ ブルー');
  });

  test('C-2 varieties から「・」で結ぶ。無ければ flowerType', () => {
    const a = p('a', { varieties: ['ハイカルテット ホワイト', 'ハイカルテット マリン（薄紫）', 'ハイカルテット チェリー'] });
    expect(groupSubLine([a])).toBe('ホワイト・マリン・チェリー');
    expect(groupSubLine([p('b', {}), p('c', { flowerType: 'ストック' })])).toBe('ストック');
    expect(groupSubLine([p('d', {})])).toBe('');
  });

  test('C-3 varieties を持つ商品が後ろにあってもそれを使う', () => {
    expect(groupSubLine([p('a', {}), p('b', { varieties: ['X 赤'] })])).toBe('赤');
  });
});

describe('groupLink（リンク行）', () => {
  test('L-1 market：ラベル・等級つきの題・「等級と規格を見る」', () => {
    const l = groupLink(p('m', { category: 'market', qualityGrades: [{ label: '秀' }, { label: '優' }] }));
    expect(l).toMatchObject({ audience: 'market', label: '生花店・市場の方へ', title: '市場出荷品（秀・優）', detail: '等級と規格を見る', detailKind: 'market' });
    expect(groupLink(p('m2', { category: 'market' })).title).toBe('市場出荷品');
  });

  test('L-2 規格外：priceTiers の最小の単価（並びが昇順でなくても）', () => {
    const l = groupLink(p('i', { priceTiers: [{ minQuantity: 1, unitPrice: 120 }, { minQuantity: 51, unitPrice: 80 }, { minQuantity: 26, unitPrice: 100 }] }));
    expect(l).toMatchObject({ audience: 'home', label: 'ご自宅・イベントに', title: '一般販売（規格外品）', detail: '1本 80円〜', detailKind: 'tiers' });
  });

  test('L-3 price があれば price を先に（桁区切り）', () => {
    expect(groupLink(p('b', { category: 'bouquet', price: 2200, unit: '束', priceTiers: [{ minQuantity: 1, unitPrice: 5 }] })))
      .toMatchObject({ title: '花束・テーブルフラワー', detail: '¥2,200 ／ 束', detailKind: 'price' });
  });

  test('L-4 区分ごとの題', () => {
    expect(groupLink(p('l', { category: 'loss_flower' })).title).toBe('ロスフラワー');
    expect(groupLink(p('d', { category: 'dried_flower' })).title).toBe('ドライフラワー');
  });
});

describe('groupView', () => {
  const items = [
    p('i', { name: '規格外ストック', category: 'imperfect', image: 'IMG-I', cultivationNo: '1', varieties: ['X 白'] }),
    p('m', { name: '市場ストック', category: 'market', image: 'IMG-M', cultivationNo: '1' }),
  ];
  test('V-1 写真は market を優先・名前は market 以外・リンクは入力の順', () => {
    const v = groupView(items);
    expect(v.imageFrom.slug).toBe('m');
    expect(v.name).toBe('規格外ストック');
    expect(v.sub).toBe('白');
    expect(v.links.map((l) => l.slug)).toEqual(['i', 'm']);
  });
  test('V-2 market しか無い束は先頭の名前・market の写真', () => {
    const v = groupView([items[1], p('m2', { category: 'market', name: 'B' })]);
    expect(v.name).toBe('市場ストック');
    expect(v.imageFrom.slug).toBe('m');
  });
});
