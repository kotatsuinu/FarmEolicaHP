// E 値段（速い層）。期待は手で書く（付録 C）。
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { priceOf, formatYen, totalYen } from '../../src/lib/candle/price.ts';
import { PRICES, ITEMS, rec } from './fixtures.mjs';

const byNo = (no) => ITEMS.find((i) => i.no === no);

describe('E 値段', () => {
  it('E-01 ランタン（大）は 2,200円', () => {
    expect(priceOf({ no: 'x', form: 'LT', size: '大' }, PRICES)).toBe(2200);
  });
  it('E-02 ミニキャンドルは 1,100円（大きさ無し）', () => {
    expect(priceOf({ no: 'x', form: 'MN', size: '' }, PRICES)).toBe(1100);
  });
  it('E-03 表示は桁区切り＋「円」', () => {
    expect([999, 1000, 12345].map(formatYen)).toEqual(['999円', '1,000円', '12,345円']);
  });
  it('E-04 大きさを無視しない（LT 小は 1,800円。2,200円なら赤）', () => {
    const prices = [...PRICES, { form: 'LT', size: '小', yen: 1800, status: 'available' }];
    expect(priceOf({ no: 'Tst-LT-001', form: 'LT', size: '小' }, prices)).toBe(1800);
    expect(priceOf({ no: 'Tst-LT-002', form: 'LT', size: '大' }, prices)).toBe(2200);
  });
  it('E-05 大きさの空の行と、記録に size が無い物が引ける。LT の size 空は引けず止まる', () => {
    const mn = rec('Aka-MN-001', 'aka', ['red'], 'ok');
    expect('size' in mn).toBe(false);
    expect(priceOf(mn, PRICES)).toBe(1100);
    expect(() => priceOf({ no: 'Aka-LT-001', form: 'LT', size: '' }, PRICES)).toThrow('カタログに');
  });
  it('E-06 引けないときは 0円・空欄にせず止まる', () => {
    expect(() => priceOf({ no: 'Tst-LT-001', form: 'LT', size: '特大' }, PRICES)).toThrow('カタログに');
  });
  it('E-07 合計は選んだ物の値段の和', () => {
    expect(totalYen([byNo('Aka-LT-001')], PRICES)).toBe(2200);
    expect(totalYen([byNo('Aka-LT-001'), byNo('Yoi-MN-001')], PRICES)).toBe(3300);
    const sel = ITEMS.filter((i) => !['sold', 'none'].includes(i.state));
    expect(sel).toHaveLength(7);
    expect(totalYen(sel, PRICES)).toBe(13200);
    expect(formatYen(totalYen(sel, PRICES))).toBe('13,200円');
  });
  it('E-10 実物の candlePrices.json は LT・大・2200／MN・空・1100 の2行（どちらも販売中）', () => {
    const rows = JSON.parse(readFileSync(new URL('../../src/data/candlePrices.json', import.meta.url), 'utf8'));
    expect(rows).toHaveLength(2);
    const lt = rows.find((r) => r.form === 'LT');
    const mn = rows.find((r) => r.form === 'MN');
    expect([lt.size, lt.yen, lt.status]).toEqual(['大', 2200, 'available']);
    expect([mn.size, mn.yen, mn.status]).toEqual(['', 1100, 'available']);
  });
});
