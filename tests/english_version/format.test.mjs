// 英語版 段3-A：T-10 書式（速い単体テスト）。期待値は手で書いたもの（実装から写さない）。
import { describe, test, expect, vi, afterEach } from 'vitest';
import { formatPrice, formatUnit, formatQuantity, formatYearMonth, formatBoxSize, formatPriceNote } from '../../src/lib/en/format.ts';

afterEach(() => vi.restoreAllMocks());
const spyWarn = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('T-10 値段', () => {
  test.each([
    [999, '¥999'],
    [1000, '¥1,000'],
    [12000, '¥12,000'],
    [2300, '¥2,300'],
  ])('%i → %s', (n, expected) => {
    expect(formatPrice(n)).toBe(expected);
  });
});

describe('T-10 単位（1つ当たりなので単数）', () => {
  test.each([
    ['本', 'stem'],
    ['輪', 'bloom'],
    ['セット', 'set'],
    ['束', 'bouquet'],
  ])('%s → %s（警告なし）', (ja, en) => {
    const warn = spyWarn();
    expect(formatUnit(ja)).toBe(en);
    expect(warn).not.toHaveBeenCalled();
  });

  test('表に無い単位「袋」は元のまま＋警告1回', () => {
    const warn = spyWarn();
    expect(formatUnit('袋')).toBe('袋');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('[en] 英語の単位が無い: 袋');
  });
});

describe('T-10 数の目安', () => {
  test.each([
    ['約40輪', 'About 40 blooms'],
    ['約160輪', 'About 160 blooms'],
  ])('%s → %s（警告なし）', (ja, en) => {
    const warn = spyWarn();
    expect(formatQuantity(ja)).toBe(en);
    expect(warn).not.toHaveBeenCalled();
  });

  test('読めない形「たくさん」は元のまま＋警告', () => {
    const warn = spyWarn();
    expect(formatQuantity('たくさん')).toBe('たくさん');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('T-10 年月', () => {
  test.each([
    ['2026-09-01', 'Sep 2026'],
    ['2026-12-01', 'Dec 2026'],
    ['2027-01-15', 'Jan 2027'],
  ])('%s → %s', (iso, expected) => {
    expect(formatYearMonth(iso)).toBe(expected);
  });
});

describe('T-10 箱の大きさ・値段表の注記（段3-A）', () => {
  test.each([
    ['小箱（60サイズ）', 'Small box (size 60)'],
    ['中箱（80サイズ）', 'Medium box (size 80)'],
    ['大箱（100サイズ）', 'Large box (size 100)'],
  ])('%s → %s', (ja, en) => {
    expect(formatBoxSize(ja)).toBe(en);
  });

  test('表にある注記は英語に、表に無い文は日本語のまま＋警告', () => {
    const warn = spyWarn();
    expect(formatPriceNote('単価18%お得')).toBe('18% cheaper per bloom');
    expect(warn).not.toHaveBeenCalled();
    expect(formatPriceNote('表に無い新しい注記')).toBe('表に無い新しい注記');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
