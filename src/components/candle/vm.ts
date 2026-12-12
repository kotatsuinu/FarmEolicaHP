// 1点ぶんの表示用の値（棚・一覧・選んだ1点が同じ物から作る）。値段・札・題は既にある関数で引く。
import type { ImageMetadata } from 'astro';
import type { LoadedItem } from '../../lib/candle/load';
import type { CandlePriceRow } from '../../lib/candle/types';
import type { CandleForm } from '../../data/candleForms';
import { formatYen, priceOf } from '../../lib/candle/price';
import { isSelectable, stateLabel } from '../../lib/candle/order';

export interface ItemVM {
  no: string;
  title: string; // シリーズ名｜形の名前
  priceText: string; // 2,222円（税込）
  label: string; // 状態の札（販売中の一点ものは空）
  selectable: boolean;
  alt: string;
  h: number; // 高さの比
  note: string; // 形の説明
  photos: ImageMetadata[];
}

export function makeVM(it: LoadedItem, seriesName: string, forms: CandleForm[], prices: CandlePriceRow[]): ItemVM {
  const form = forms.find((f) => f.code === it.form);
  if (!form) throw new Error(`${it.no}: 形 ${it.form} が形の表にありません`);
  const title = `${seriesName}｜${form.name}`;
  return {
    no: it.no,
    title,
    priceText: `${formatYen(priceOf(it, prices))}（税込）`,
    label: stateLabel(it.state),
    selectable: isSelectable(it.state),
    alt: it.alt ?? `${title} ${it.no}`,
    h: form.h,
    note: form.note,
    photos: it.photos,
  };
}
