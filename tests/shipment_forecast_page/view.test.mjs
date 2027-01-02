// 書き出しファイルの形の検査と、見出しの日付（view.ts）のテスト。期待値は手書き。画面の形は calendar.test.mjs・products.test.mjs・now.test.mjs
import { describe, test, expect } from 'vitest';
import { tzTest } from '../shipment_forecast/helpers/tz.mjs';
import { row, item, forecast, GEN } from './helpers/builders.mjs';
import { parseForecast, formatAsOf } from '../../src/lib/shipmentForecast/view.ts';

describe('parseForecast（形の検査）', () => {
  test('P-1 正しい形はそのまま通る', () => {
    const f = forecast([item('トルコ桔梗', [row(), row({ variety: null, harvest_to: null, count_label: null })])]);
    expect(parseForecast(structuredClone(f))).toEqual(f);
  });

  test('P-2 知らない項目は例外にせず無視し、結果に残さない', () => {
    const raw = forecast([item('ストック', [{ ...row(), memo: 'LEAK-ROW', cultivation_no: 'LEAK-NO' }])]);
    raw.extra_top = 'LEAK-TOP';
    raw.items[0].extra_item = 'LEAK-ITEM';
    const out = parseForecast(raw);
    const text = JSON.stringify(out);
    for (const m of ['LEAK-ROW', 'LEAK-NO', 'LEAK-TOP', 'LEAK-ITEM']) expect(text).not.toContain(m);
    expect(out.items[0].rows[0].variety).toBe('テスト品種');
  });

  test.each([
    ['null', null],
    ['配列', []],
    ['文字列', 'x'],
    ['数', 1],
  ])('P-3 最上位がオブジェクトでない（%s）は例外', (_n, raw) => {
    expect(() => parseForecast(raw)).toThrow();
  });

  test.each([
    ['Z つき', '2026-11-13T04:30:00Z'],
    ['時差なし', '2026-11-13T04:30:00'],
    ['日付だけ', '2026-11-13'],
    ['秒なし', '2026-11-13T04:30+09:00'],
    ['別の時差', '2026-11-13T04:30:00+00:00'],
    ['数', 20261113],
    ['欠落', undefined],
  ])('P-4 generated_at が日本時間の日時でない（%s）は例外', (_n, g) => {
    const raw = forecast([]);
    if (g === undefined) delete raw.generated_at;
    else raw.generated_at = g;
    expect(() => parseForecast(raw)).toThrow();
  });

  test.each([
    ['欠落', undefined],
    ['null', null],
    ['オブジェクト', {}],
    ['文字列', 'x'],
  ])('P-5 items が配列でない（%s）は例外', (_n, v) => {
    const raw = { generated_at: GEN };
    if (v !== undefined) raw.items = v;
    expect(() => parseForecast(raw)).toThrow();
  });

  test('P-6 items が空配列は正常（0件）', () => {
    expect(parseForecast(forecast([]))).toEqual(forecast([]));
  });

  test.each([
    ['空文字', ''],
    ['数', 5],
    ['null', null],
    ['欠落', undefined],
  ])('P-7 品目名が空でない文字列でない（%s）は例外', (_n, v) => {
    const it = item('x', [row()]);
    if (v === undefined) delete it.crop;
    else it.crop = v;
    expect(() => parseForecast(forecast([it]))).toThrow();
  });

  test.each([
    ['欠落', undefined],
    ['空配列', []],
    ['配列でない', {}],
    ['null', null],
  ])('P-8 rows が1件以上の配列でない（%s）は例外', (_n, v) => {
    const it = { crop: 'ストック' };
    if (v !== undefined) it.rows = v;
    expect(() => parseForecast(forecast([it]))).toThrow();
  });

  test.each([
    ['日まである', '2026-11-01'],
    ['月が1桁', '2026-1'],
    ['月が00', '2026-00'],
    ['月が13', '2026-13'],
    ['数', 202611],
    ['null', null],
    ['欠落', undefined],
  ])('P-9 harvest_from が YYYY-MM でない（%s）は例外', (_n, v) => {
    const r = row();
    if (v === undefined) delete r.harvest_from;
    else r.harvest_from = v;
    expect(() => parseForecast(forecast([item('ストック', [r])]))).toThrow();
  });

  test.each([
    ['日まである', '2027-01-31'],
    ['月が00', '2027-00'],
    ['月が13', '2027-13'],
    ['数', 202701],
    ['空文字', ''],
  ])('P-10 harvest_to が YYYY-MM でも null でもない（%s）は例外', (_n, v) => {
    expect(() => parseForecast(forecast([item('ストック', [row({ harvest_to: v })])]))).toThrow();
  });

  test.each([
    ['未知の値', 'paused'],
    ['日本語', '収穫中'],
    ['大文字', 'GROWING'],
    ['null', null],
    ['欠落', undefined],
  ])('P-11 status が4種でない（%s）は例外', (_n, v) => {
    const r = row();
    if (v === undefined) delete r.status;
    else r.status = v;
    expect(() => parseForecast(forecast([item('ストック', [r])]))).toThrow();
  });

  test.each([
    ['未知の値', 'past'],
    ['null', null],
    ['欠落', undefined],
  ])('P-12 section が3種でない（%s）は例外', (_n, v) => {
    const r = row();
    if (v === undefined) delete r.section;
    else r.section = v;
    expect(() => parseForecast(forecast([item('ストック', [r])]))).toThrow();
  });

  test.each([
    ['variety が数', { variety: 5 }],
    ['count_label が数', { count_label: 1000 }],
  ])('P-13 文字列か null であるべき項目が違う型（%s）は例外', (_n, over) => {
    expect(() => parseForecast(forecast([item('ストック', [row(over)])]))).toThrow();
  });

  test('P-14 variety・count_label・harvest_to は null を許す', () => {
    const r = row({ variety: null, count_label: null, harvest_to: null });
    expect(parseForecast(forecast([item('ストック', [r])])).items[0].rows[0]).toEqual(r);
  });

  test('P-15 4つの状態と3つの区分は全部通る（通す側の相方）', () => {
    const rows = ['seedling', 'growing', 'bud', 'harvesting'].map((status) => row({ status }));
    rows.push(row({ section: 'shipping' }), row({ section: 'later' }));
    expect(parseForecast(forecast([item('ストック', rows)])).items[0].rows).toHaveLength(6);
  });
});

describe('formatAsOf（見出しの日付）', () => {
  // V7・V8：文字列から読む。時刻帯 UTC と 日本時間の両方で同じ
  const table = [
    ['2026-11-13T04:30:00+09:00', '11月13日 朝の時点'],
    ['2027-01-05T04:30:00+09:00', '1月5日 朝の時点'],
    ['2027-01-01T00:00:00+09:00', '1月1日 朝の時点'], // UTC では 2026-12-31
    ['2026-12-31T23:59:59+09:00', '12月31日 朝の時点'],
    ['2026-10-09T04:30:00+09:00', '10月9日 朝の時点'],
  ];
  for (const [input, expected] of table) {
    tzTest(`V7/V8 ${input} → ${expected}`, () => {
      expect(formatAsOf(input)).toBe(expected);
    });
  }
});
