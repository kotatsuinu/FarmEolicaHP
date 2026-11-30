// 英語版 段3-A：T-6 辞書に無い商品（単体）。組み立て側は build.test.mjs の「段3-A」。
import { describe, test, expect, vi, afterEach } from 'vitest';
import { englishProduct } from '../../src/lib/en/products.ts';

afterEach(() => vi.restoreAllMocks());
const spyWarn = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

// テストの中で作った小さな辞書（本物の辞書は使わない）。slug は架空
const DICT = { 'fake/01_known': { name: 'Test Lisianthus Bouquet', flowerType: 'Lisianthus' } };

describe('T-6 英語名の引き方', () => {
  test('辞書にある商品は英語名・英語の種類名で、警告なし', () => {
    const warn = spyWarn();
    const r = englishProduct('fake/01_known', { name: 'テスト花束', flowerType: 'トルコキキョウ' }, DICT);
    expect(r).toEqual({ name: 'Test Lisianthus Bouquet', flowerType: 'Lisianthus' });
    expect(warn).not.toHaveBeenCalled();
  });

  test('辞書に無い商品は日本語名のまま＋警告、2回呼んでも警告は1回', () => {
    const warn = spyWarn();
    const ja = { name: 'テスト未登録の花', flowerType: 'ストック' };
    const a = englishProduct('fake/02_unknown', ja, DICT);
    const b = englishProduct('fake/02_unknown', ja, DICT);
    expect(a.name).toBe('テスト未登録の花');
    expect(b.name).toBe('テスト未登録の花');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toBe('[en] 英語名が無い商品: fake/02_unknown（テスト未登録の花）');
  });

  test('日本語に種類名があるのに辞書に種類名が無いときも、日本語の種類名のまま＋警告（同じ slug は1回）', () => {
    const warn = spyWarn();
    const dict = { 'fake/03_notype': { name: 'Test Stock' } };
    const ja = { name: 'テストの花', flowerType: 'ストック' };
    const a = englishProduct('fake/03_notype', ja, dict);
    englishProduct('fake/03_notype', ja, dict);
    expect(a.name).toBe('Test Stock');
    expect(a.flowerType).toBe('ストック');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('[en] 英語名が無い商品: fake/03_notype');
  });

  test('日本語にも種類名が無い商品は、種類名なしのまま・警告なし', () => {
    const warn = spyWarn();
    const dict = { 'fake/04_plain': { name: 'Test Mixed' } };
    const r = englishProduct('fake/04_plain', { name: 'テスト' }, dict);
    expect(r.name).toBe('Test Mixed');
    expect(r.flowerType).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});
