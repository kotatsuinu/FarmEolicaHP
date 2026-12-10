// C 絞り込み（速い層）。期待は付録 A から手で書く。
import { describe, it, expect } from 'vitest';
import { filterItems, formOptions, colorOptions, PRICE_BOUNDARY } from '../../src/lib/candle/filter.ts';
import { FORMS, COLORS, ITEMS, SHUFFLED, CTX, rec, nos } from './fixtures.mjs';

const run = (filter, extra = {}) => nos(filterItems(SHUFFLED, filter, { ...CTX, ...extra }));
const withYen = (yen) => [
  { form: 'LT', size: '大', yen, status: 'available' },
  { form: 'MN', size: '', yen: 1100, status: 'available' },
];

describe('C 絞り込み', () => {
  it('C-01 値段「〜1,500円」はミニキャンドルだけ', () => {
    expect(run({ prices: ['lo'] })).toEqual(['Aka-MN-001', 'Yoi-MN-001', 'Hin-MN-001']);
  });

  it('C-02 値段「1,500円〜」はランタンだけ（一覧の並び）', () => {
    expect(run({ prices: ['hi'] })).toEqual(['Aka-LT-001', 'Aka-LT-002', 'Yoi-LT-001', 'Yoi-LT-002', 'Hin-LT-001', 'Aka-LT-003', 'Hin-LT-002']);
  });

  // 境目の両側。LT の値段だけ差し替え、LT 1点を見る
  const lt = [rec('Aka-LT-001', 'aka', ['red'], 'available')];
  const place = (yen) => ({
    lo: filterItems(lt, { prices: ['lo'] }, { ...CTX, prices: withYen(yen) }).length === 1,
    hi: filterItems(lt, { prices: ['hi'] }, { ...CTX, prices: withYen(yen) }).length === 1,
  });

  it('C-03 1,499円は lo に入り hi に入らない', () => {
    expect(place(1499)).toEqual({ lo: true, hi: false });
  });
  it('C-04 1,500円ちょうどは lo に入り hi に入らない（二重にも落ちもしない）', () => {
    expect(place(1500)).toEqual({ lo: true, hi: false });
  });
  it('C-05 1,501円は lo に入らず hi に入る', () => {
    expect(place(1501)).toEqual({ lo: false, hi: true });
  });

  it('C-06 形で絞る', () => {
    expect(run({ forms: ['LT'] })).toHaveLength(7);
    expect(run({ forms: ['MN'] })).toHaveLength(3);
  });

  it('C-07 色で絞る', () => {
    expect([['red'], ['yellow'], ['purple'], ['pink']].map((c) => run({ colors: c }).length)).toEqual([4, 3, 2, 2]);
  });

  it('C-08 同じ区分の中は「どれか」（重複して数えない）', () => {
    expect(run({ colors: ['purple', 'pink'] })).toEqual(['Yoi-LT-001', 'Yoi-LT-002', 'Yoi-MN-001']);
  });

  it('C-09 区分をまたぐと「すべて」', () => {
    expect(run({ forms: ['MN'], colors: ['purple', 'pink'] })).toEqual(['Yoi-MN-001']);
    expect(run({ forms: ['LT'], colors: ['yellow'] })).toEqual(['Hin-LT-001', 'Hin-LT-002']);
    expect(run({ prices: ['hi'], colors: ['yellow'] })).toEqual(['Hin-LT-001', 'Hin-LT-002']);
  });

  it('C-10 該当0件は空の一覧（エラーにしない）', () => {
    expect(run({ forms: ['LT'], prices: ['lo'] })).toEqual([]);
  });

  it('C-12 絞り込んでも選べない物は消えず最後に残る', () => {
    expect(run({ colors: ['yellow'] })).toEqual(['Hin-LT-001', 'Hin-LT-002', 'Hin-MN-001']);
  });

  it('C-13 形・色の選択肢は実際に出ている物から作る', () => {
    expect(formOptions(ITEMS, FORMS).map((f) => f.code)).toEqual(['LT', 'MN']);
    const ltOnly = ITEMS.filter((i) => i.form === 'LT');
    expect(formOptions(ltOnly, FORMS).map((f) => f.code)).toEqual(['LT']);
    expect(colorOptions(ITEMS, COLORS).map((c) => c.id)).toEqual(['red', 'purple', 'pink', 'yellow']);
    const noYellow = ITEMS.filter((i) => !i.colors.includes('yellow'));
    expect(colorOptions(noYellow, COLORS).map((c) => c.id)).toEqual(['red', 'purple', 'pink']);
  });

  it('C-14 絞りが空のときは全点（B-01 と同じ並び）', () => {
    const expected = [
      'Aka-LT-001', 'Aka-LT-002', 'Aka-MN-001', 'Yoi-LT-001', 'Yoi-LT-002', 'Yoi-MN-001', 'Hin-LT-001',
      'Aka-LT-003', 'Hin-LT-002', 'Hin-MN-001',
    ];
    expect(run({})).toEqual(expected);
    expect(run({ prices: [], forms: [], colors: [] })).toEqual(expected);
  });

  it('C-15 値段の境目は差し替えられる（2,200 にすると 2,200円は「〜」側）', () => {
    const lo = run({ prices: ['lo'] }, { boundary: 2200 });
    const hi = run({ prices: ['hi'] }, { boundary: 2200 });
    expect(lo).toHaveLength(10);
    expect(hi).toEqual([]);
    expect(PRICE_BOUNDARY).toBe(1500); // 既定は見本のまま 1,500 円
  });
});
