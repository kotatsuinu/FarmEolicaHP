// 値段の引き方。値段は記録に持たず、値段の表（candlePrices.json）から「形＋大きさ」で引く。
import type { CandleItem, CandlePriceRow } from './types';

/** 形＋大きさで行を探す。大きさの無い形は size が空の文字の行。無ければ undefined */
export function findPriceRow(prices: CandlePriceRow[], form: string, size?: string): CandlePriceRow | undefined {
  const s = size ?? '';
  return prices.find((r) => r.form === form && (r.size ?? '') === s);
}

/** 引けないときのメッセージ（0円・空欄にせず止めるための文） */
export function priceMissingMessage(no: string, form: string, size?: string): string {
  const s = size ?? '';
  return `${no}: 値段が引けません。カタログに 形 ${form}・大きさ「${s}」の行を足して反映を`;
}

/** 税込の値段（円）。引けなければ止める */
export function priceOf(item: Pick<CandleItem, 'no' | 'form' | 'size'>, prices: CandlePriceRow[]): number {
  const row = findPriceRow(prices, item.form, item.size);
  if (!row) throw new Error(priceMissingMessage(item.no, item.form, item.size));
  return row.yen;
}

/** 表示：桁区切り＋「円」 */
export function formatYen(n: number): string {
  return n.toLocaleString('en-US') + '円';
}

/** 選んだ物の値段の和 */
export function totalYen(items: Array<Pick<CandleItem, 'no' | 'form' | 'size'>>, prices: CandlePriceRow[]): number {
  return items.reduce((sum, it) => sum + priceOf(it, prices), 0);
}
