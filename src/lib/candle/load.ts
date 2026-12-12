// キャンドルの記録とシリーズの読み込み（contact.astro と candle.astro が共有する1か所）。
// Astro の記録の id は実物では `Tst-LT-001/index.md` の形で返るので、最初の `/` より前（フォルダ名）にそろえる。
import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';

export type LoadedItem = CollectionEntry<'candles'>['data'] & { folder: string };
export type LoadedSeries = CollectionEntry<'candle-series'>['data'] & { id: string };

/** `Tst-LT-001/index.md` → `Tst-LT-001`。`/` が無ければそのまま */
export function folderOf(id: string): string {
  const i = id.indexOf('/');
  return i < 0 ? id : id.slice(0, i);
}

export async function loadCandles(): Promise<{ items: LoadedItem[]; series: LoadedSeries[] }> {
  const items = (await getCollection('candles')).map((e) => ({ ...e.data, folder: folderOf(e.id) }));
  const series = (await getCollection('candle-series')).map((e) => ({ ...e.data, id: folderOf(e.id) }));
  return { items, series };
}
