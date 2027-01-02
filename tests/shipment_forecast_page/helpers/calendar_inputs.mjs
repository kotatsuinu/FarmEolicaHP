// 出荷予報の暦（ブラッシュアップ 第1弾・段1）の入力と、手書きの期待値。
// F0 は 2026-12-26 4:00 の本番の書き出しを写したもの（生きているファイルは読まない。毎朝変わるため）
import fs from 'node:fs';
import { row, item, forecast } from './builders.mjs';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
export const f0 = () => read('../fixtures/f0_forecast_20261226.json');
/** 実物の名前の表（中身の正しさは N-1 が手書きの表で見る） */
export const realNames = () => read('../../../src/data/shipment_forecast_names.json');

export const GEN_DEC = '2026-12-26T04:00:07+09:00';
export const GEN_JAN = '2027-01-05T04:00:00+09:00';
/** 今月＝2026-12 の予報 */
export const dec = (items) => forecast(items, GEN_DEC);
export const jan = (items) => forecast(items, GEN_JAN);
/** 花1つ・行だけの短い書き方 */
export const r = (variety, from, to, status = 'growing', count_label = '約1千本') =>
  row({ variety, harvest_from: from, harvest_to: to, status, count_label, section: status === 'harvesting' ? 'shipping' : 'later' });
export { item };

/** 作り物の名前の表（暦のテスト用。実物の表の変更でテストが揺れないように分ける） */
export const NAMES = {
  crops: {
    ストック: {
      series: {
        アルファ: { 赤: '赤い色', 白: null, 青: '青い色' },
        ベータ: { 赤: null, 白: null },
        ガンマ: { 赤: null },
      },
    },
    ダリア: { series: { アルファ: { 赤: null }, デルタ: { 赤: null, 白: null } } },
    ヒマワリ: { series: { ソル: { 黄: null } } },
  },
};

/** F0 の手書きの帯（あらすじ 4章の表） */
export const F0_BARS = [
  { crop: 'ストック', name: 'ハイカルテット', colors: 3, from: '2026-12', to: '2026-12', start: 0, end: 0, status: '出荷中' },
  { crop: 'ストック', name: 'アーリーアイアン', colors: 3, from: '2027-01', to: '2027-02', start: 1, end: 2, status: '生育中' },
  { crop: 'ストック', name: 'カルテット', colors: 5, from: '2027-03', to: '2027-03', start: 3, end: 3, status: '生育中' },
  { crop: 'キンギョソウ', name: 'レジェ', colors: 5, from: '2027-03', to: '2027-04', start: 3, end: 4, status: '生育中' },
];
export const barShape = (b) => ({
  crop: b.crop,
  name: b.name,
  colors: b.colorCount,
  from: b.from,
  to: b.to,
  start: b.start,
  end: b.end,
  status: b.statusLabel,
});

/** 一覧と「その先」に出た行を「花・シリーズ・色・始まる月・本数」の組にする */
export function listedRows(view) {
  const out = [];
  const add = (ym, g) => g.rows.forEach((x) => out.push([g.crop, g.series, x.name, ym, x.countLabel].join('｜')));
  view.monthList.forEach((m) => m.groups.forEach((g) => add(m.ym, g)));
  view.beyond.forEach((m) => m.groups.forEach((g) => add(m.ym, g)));
  return out;
}
