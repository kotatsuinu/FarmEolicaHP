// 出荷予報の写真と買うボタン（ブラッシュアップ 第1弾・段2）の入力。
// G0 は 2026-12-26 に販売中だった2つの商品ページの書き方を写したもの（空白とかっこの入った実物のまま。
// 生きている商品ページは読まない。販売が終わった日に落ちるため）。市場出荷品のほうに varietyPhotos 3枚を足してある
import fs from 'node:fs';
import { buildCalendarView } from '../../../src/lib/shipmentForecast/calendar.ts';
import { f0, realNames } from './calendar_inputs.mjs';

export const g0 = () => JSON.parse(fs.readFileSync(new URL('../fixtures/g0_products_20261226.json', import.meta.url), 'utf8'));
export const G0_IMPERFECT = 'imperfect/08_202701-spray-stock';
export const G0_MARKET = 'market/07_202701-spray-stock';
export const NO_VARIETY_PHOTOS = { crops: {} };

export const image = (name) => ({ src: `/_astro/${name}.jpg`, width: 1200, height: 1600, format: 'jpg' });
/** 作り物の商品ページ。欄の名前と書き方は実物（G0）に合わせる */
export function product(slug, data = {}) {
  return { slug, data: { category: slug.split('/')[0], saleStatus: 'available', flowerType: 'ストック', varieties: [], cultivationNo: '202701', ...data } };
}
/** 園主が選んだ写真の表。{ 花: { 品種: ファイル名 } } */
export function selected(byCrop) {
  return {
    crops: Object.fromEntries(
      Object.entries(byCrop).map(([crop, vs]) => [
        crop,
        { varieties: Object.fromEntries(Object.entries(vs).map(([v, file]) => [v, { src: `/images/forecast/${file}`, alt: `${v}の花（過去の栽培）` }])) },
      ]),
    ),
  };
}

export const view = (forecast, { products = g0(), photos = NO_VARIETY_PHOTOS, names = realNames() } = {}) =>
  buildCalendarView({ forecast, names, products, photos });

/** F0 の行を書き換える（品種名の頭で選ぶ） */
export function f0With(change) {
  const f = f0();
  f.items = f.items.map((it) => ({ ...it, rows: it.rows.flatMap((r) => change(r, it.crop) ?? []) }));
  return f;
}
export const startsWith = (head) => (r) => r.variety.startsWith(head);
export const setStatus = (head, status) => f0With((r) => (r.variety.startsWith(head) ? { ...r, status } : r));

/** 一覧の全部の行を「シリーズ 色」→［写真, 札］にする。写真の無い行は null */
export function photosByRow(v) {
  const out = {};
  for (const m of [...v.monthList, ...v.beyond])
    for (const g of m.groups)
      for (const row of g.rows) out[[g.series, row.name].filter(Boolean).join(' ')] = row.photo && [srcOf(row.photo), row.photo.label];
  return out;
}
export const srcOf = (photo) => (typeof photo.image === 'string' ? photo.image : photo.image.src);
export const linkShape = (v) => v.now.links.map((l) => [l.label, l.href]);
