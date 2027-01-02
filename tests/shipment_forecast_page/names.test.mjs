// 出荷予報の暦 段1：品種名を「シリーズ」と「色」に分ける（あらすじ 5.1 の N-1〜N-8）。期待値は手書き。
import { describe, test, expect } from 'vitest';
import { splitVarietyName, parseNameTable } from '../../src/lib/shipmentForecast/names.ts';
import { f0, realNames } from './helpers/calendar_inputs.mjs';

const table = (crops) => ({ crops });
const S = (series) => table({ ストック: { series } });

describe('名前の分け方', () => {
  // 仕様書4章の表から手で書いた16行（実物の表の JSON からは作らない）
  const HAND = [
    ['ストック', 'ハイカルテットチェリー', 'ハイカルテット', 'チェリー', 'ピンク'],
    ['ストック', 'ハイカルテットホワイト', 'ハイカルテット', 'ホワイト', '白'],
    ['ストック', 'ハイカルテットマリン', 'ハイカルテット', 'マリン', '薄紫'],
    ['ストック', 'アーリーアイアンチェリー', 'アーリーアイアン', 'チェリー', 'ピンク'],
    ['ストック', 'アーリーアイアンホワイト', 'アーリーアイアン', 'ホワイト', '白'],
    ['ストック', 'アーリーアイアンマリン', 'アーリーアイアン', 'マリン', '淡い紫'],
    ['ストック', 'カルテットアプリコット2', 'カルテット', 'アプリコット2', '杏色'],
    ['ストック', 'カルテットディープイエロー', 'カルテット', 'ディープイエロー', '濃い黄'],
    ['ストック', 'カルテットホワイト', 'カルテット', 'ホワイト', '白'],
    ['ストック', 'カルテットマリン', 'カルテット', 'マリン', '薄紫'],
    ['ストック', 'カルテットローズ', 'カルテット', 'ローズ', '濃いピンク'],
    ['キンギョソウ', 'レジェイエロー', 'レジェ', 'イエロー', '黄'],
    ['キンギョソウ', 'レジェゴールド', 'レジェ', 'ゴールド', '濃い黄'],
    ['キンギョソウ', 'レジェピンク', 'レジェ', 'ピンク', 'ピンク'],
    ['キンギョソウ', 'レジェピンクソーダ', 'レジェ', 'ピンクソーダ', '淡いピンク'],
    ['キンギョソウ', 'レジェホワイト', 'レジェ', 'ホワイト', '白'],
  ];

  test('N-1 実物の16品種が全部、手書きの表どおりに分かれる', () => {
    const names = parseNameTable(realNames());
    const got = f0().items.flatMap((it) =>
      it.rows.map((x) => {
        const s = splitVarietyName(it.crop, x.variety, names);
        return [it.crop, x.variety, s.series, s.color, s.note];
      }),
    );
    expect(got).toEqual(HAND);
  });

  test('N-2 頭が重なるシリーズは長いほうを当てる（表の順を逆にしても同じ）', () => {
    const short = { ホワイト: '短い表の白' };
    const long = { ホワイト: '長い表の白' };
    for (const names of [S({ カルテット: short, カルテットプラス: long }), S({ カルテットプラス: long, カルテット: short })]) {
      expect(splitVarietyName('ストック', 'カルテットプラスホワイト', names)).toEqual({
        series: 'カルテットプラス',
        color: 'ホワイト',
        note: '長い表の白',
      });
    }
  });

  test('N-3 途中に出てくるだけのシリーズ名には当てない', () => {
    const names = S({ カルテット: { マリン: '薄紫' } });
    expect(splitVarietyName('ストック', 'ハイカルテットマリン', names)).toEqual({ series: null, color: 'ハイカルテットマリン', note: null });
    expect(splitVarietyName('ストック', 'カルテットマリン', names)).toEqual({ series: 'カルテット', color: 'マリン', note: '薄紫' });
  });

  test.each([
    ['半角', 'ハイカルテット マリン'],
    ['全角', 'ハイカルテット　マリン'],
  ])('N-4 空白（%s）を外して比べる', (_n, name) => {
    const names = S({ ハイカルテット: { マリン: '薄紫' } });
    expect(splitVarietyName('ストック', name, names)).toEqual({ series: 'ハイカルテット', color: 'マリン', note: '薄紫' });
  });

  test('N-5 分けられない名前はそのまま出し、止まらない', () => {
    const names = S({ カルテット: { マリン: '薄紫' } });
    const asIs = (v) => ({ series: null, color: v, note: null });
    expect(splitVarietyName('ストック', '新しい品種', names)).toEqual(asIs('新しい品種')); // 表に無いシリーズ
    expect(splitVarietyName('ストック', 'カルテット', names)).toEqual(asIs('カルテット')); // 残りが空
    expect(splitVarietyName('ダリア', 'カルテットマリン', names)).toEqual(asIs('カルテットマリン')); // 表に無い花
    expect(splitVarietyName('constructor', 'constructor', names)).toEqual(asIs('constructor'));
    expect(splitVarietyName('ストック', 'constructor', names)).toEqual(asIs('constructor'));
    expect(splitVarietyName('ストック', 'カルテットconstructor', names)).toEqual({ series: 'カルテット', color: 'constructor', note: null });
    // 相方：同じ表で、分かれる名前は分かれる
    expect(splitVarietyName('ストック', 'カルテットマリン', names).series).toBe('カルテット');
  });

  test('N-6 色だけ表に無い・言葉が未定なら、色のひとことは無し', () => {
    const names = S({ ハイカルテット: { マリン: '薄紫', ローズ: null } });
    expect(splitVarietyName('ストック', 'ハイカルテットブルー', names)).toEqual({ series: 'ハイカルテット', color: 'ブルー', note: null });
    expect(splitVarietyName('ストック', 'ハイカルテットローズ', names)).toEqual({ series: 'ハイカルテット', color: 'ローズ', note: null });
  });

  test('N-7 花の種類をまたいで当てない', () => {
    const names = table({ ストック: { series: { カルテット: { マリン: '薄紫' } } }, キンギョソウ: { series: { レジェ: { ピンク: 'ピンク' } } } });
    expect(splitVarietyName('キンギョソウ', 'カルテットマリン', names)).toEqual({ series: null, color: 'カルテットマリン', note: null });
    expect(splitVarietyName('キンギョソウ', 'レジェピンク', names).series).toBe('レジェ');
  });
});

describe('N-8 名前の表の形の検査', () => {
  const bad = [
    ['色のひとことが数字', S({ カルテット: { マリン: 5 } })],
    ['シリーズが配列', S(['カルテット'])],
    ['シリーズの中が配列', S({ カルテット: ['マリン'] })],
    ['花の中に series が無い', table({ ストック: {} })],
    ['crops が無い', {}],
    ['最上位が無い', null],
  ];
  test.each(bad)('%s → 例外に表のファイル名が出る', (_n, raw) => {
    expect(() => parseNameTable(raw)).toThrow(/shipment_forecast_names\.json/);
  });

  test('正しい実物の表は通り、中身が変わらない', () => {
    expect(parseNameTable(realNames())).toEqual(realNames());
  });
});
