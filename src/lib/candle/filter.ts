// 絞り込み（設計書4章）。同じ区分の中は「どれか」、区分をまたぐと「すべて」。結果は一覧の並びを保つ。
import type { CandleItem, CandlePriceRow, CandleSeries } from './types';
import type { CandleForm } from '../../data/candleForms';
import type { CandleColor } from '../../data/candleColors';
import { priceOf } from './price';
import { sortItems } from './order';

/** 値段の境目（円）。「〜この額」と「この額より上」を分ける。変えるときはここ1か所 */
export const PRICE_BOUNDARY = 1500;

export type PriceBucket = 'lo' | 'hi';

export interface CandleFilter {
  prices?: PriceBucket[]; // lo＝〜境目（境目ちょうどを含む）／hi＝境目より上
  forms?: string[];
  colors?: string[];
}

export interface FilterContext {
  series: CandleSeries[];
  forms: CandleForm[];
  prices: CandlePriceRow[];
  boundary?: number;
}

/** 「〜境目」＝境目ちょうどを含む */
const isLo = (yen: number, boundary: number): boolean => yen <= boundary;
/** 「境目より上」＝境目ちょうどは含まない */
const isHi = (yen: number, boundary: number): boolean => yen > boundary;

export function filterItems(items: CandleItem[], filter: CandleFilter, ctx: FilterContext): CandleItem[] {
  const boundary = ctx.boundary ?? PRICE_BOUNDARY;
  const wantPrices = filter.prices ?? [];
  const wantForms = filter.forms ?? [];
  const wantColors = filter.colors ?? [];
  const hit = items.filter((it) => {
    if (wantForms.length > 0 && !wantForms.includes(it.form)) return false;
    if (wantColors.length > 0 && !it.colors.some((c) => wantColors.includes(c))) return false;
    if (wantPrices.length > 0) {
      const yen = priceOf(it, ctx.prices);
      const inLo = wantPrices.includes('lo') && isLo(yen, boundary);
      const inHi = wantPrices.includes('hi') && isHi(yen, boundary);
      if (!inLo && !inHi) return false;
    }
    return true;
  });
  return sortItems(hit, ctx);
}

/** 形の選択肢：実際に出ている形だけ（形の表の順） */
export function formOptions(items: CandleItem[], forms: CandleForm[]): CandleForm[] {
  const used = new Set(items.map((it) => it.form));
  return forms.filter((f) => used.has(f.code));
}

/** 色の選択肢：実際に出ている色だけ（色の表の順） */
export function colorOptions(items: CandleItem[], colors: CandleColor[]): CandleColor[] {
  const used = new Set(items.flatMap((it) => it.colors));
  return colors.filter((c) => used.has(c.id));
}
