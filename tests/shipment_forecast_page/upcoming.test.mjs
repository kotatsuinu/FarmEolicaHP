// トップ「出荷の暦」（src/lib/shipmentForecast/upcoming.ts）のテスト。期待値は手書き。
import { describe, test, expect } from 'vitest';
import { row, item, forecast } from './helpers/builders.mjs';
import { buildUpcoming, commonPrefix, formatMonths, jstYearMonth } from '../../src/lib/shipmentForecast/upcoming.ts';

const r = (variety, from, to) => row({ variety, harvest_from: from, harvest_to: to, count_label: '約9千本' });

describe('commonPrefix / formatMonths', () => {
  test('U-1 最長共通の頭・1品種はそのまま・共通なしは空', () => {
    expect(commonPrefix(['アーリーアイアンチェリー', 'アーリーアイアンホワイト', 'アーリーアイアンマリン'])).toBe('アーリーアイアン');
    expect(commonPrefix(['レジェイエロー', 'レジェゴールド', 'レジェピンクソーダ'])).toBe('レジェ');
    expect(commonPrefix(['単品種'])).toBe('単品種');
    expect(commonPrefix(['ホワイト', 'ピンク'])).toBe('');
    expect(commonPrefix([])).toBe('');
  });
  test('U-2 同じ月は「3月」・違えば en ダッシュ・年は出さない', () => {
    expect(formatMonths('2027-03', '2027-03')).toBe('3月');
    expect(formatMonths('2027-01', '2027-02')).toBe('1–2月');
    expect(formatMonths('2027-11', '2028-01')).toBe('11–1月');
    expect(formatMonths('2027-03', null)).toBe('3月');
  });
  test('U-3 日本時間の年月（UTC の月末夜は翌月）', () => {
    expect(jstYearMonth(new Date('2026-12-31T15:30:00Z'))).toBe('2027-01');
    expect(jstYearMonth(new Date('2026-12-31T14:30:00Z'))).toBe('2026-12');
  });
});

describe('buildUpcoming', () => {
  const f = forecast([
    item('ストック', [
      r('ハイカルテットチェリー', '2026-12', '2026-12'),
      r('アーリーアイアンチェリー', '2027-01', '2027-02'),
      r('アーリーアイアンホワイト', '2027-01', '2027-02'),
      r('カルテットアプリコット2', '2027-03', '2027-03'),
      r('カルテットホワイト', '2027-03', '2027-03'),
    ]),
    item('キンギョソウ', [r('レジェイエロー', '2027-03', '2027-04'), r('レジェゴールド', '2027-03', '2027-04')]),
  ]);

  test('B-1 今月以前の束は除き、月→品目の順に3行', () => {
    expect(buildUpcoming(f, '2026-12')).toEqual([
      { months: '1–2月', crop: 'ストック', name: 'アーリーアイアン' },
      { months: '3月', crop: 'ストック', name: 'カルテット' },
      { months: '3–4月', crop: 'キンギョソウ', name: 'レジェ' },
    ]);
  });

  test('B-2 今日の年月を進めると、その月の束も除かれる（境界は「以前」）', () => {
    expect(buildUpcoming(f, '2027-01').map((x) => x.months)).toEqual(['3月', '3–4月']);
    expect(buildUpcoming(f, '2026-11')[0].months).toBe('12月');
  });

  test('B-3 4束以上は最大3行（早い順）', () => {
    const g = forecast([item('A', [r('x', '2027-05', '2027-05'), r('y', '2027-02', '2027-02'), r('z', '2027-04', '2027-04'), r('w', '2027-03', '2027-03')])]);
    expect(buildUpcoming(g, '2026-12').map((x) => x.months)).toEqual(['2月', '3月', '4月']);
  });

  test('B-4 共通の頭が無い束は名前が空・品種なし（null）の束も行になる', () => {
    const g = forecast([item('A', [r('ホワイト', '2027-02', '2027-02'), r('ピンク', '2027-02', '2027-02')]), item('B', [r(null, '2027-03', null)])]);
    expect(buildUpcoming(g, '2026-12')).toEqual([
      { months: '2月', crop: 'A', name: '' },
      { months: '3月', crop: 'B', name: '' },
    ]);
  });

  test('B-5 ファイル無し・該当0行は空・本数は結果に出ない', () => {
    expect(buildUpcoming(null, '2026-12')).toEqual([]);
    expect(buildUpcoming(forecast([item('A', [r('x', '2026-12', '2026-12')])]), '2026-12')).toEqual([]);
    expect(JSON.stringify(buildUpcoming(f, '2026-12'))).not.toContain('9千');
  });
});
