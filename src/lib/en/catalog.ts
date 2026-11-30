/**
 * 英語の種類ページ・トップ用：商品の一覧部品（ProductShelf・LaterList・PastStrip・InfoPriceList）に渡す英語の表示用データを作る。
 * 部品の側では英語の辞書・書式を import しない（日本語ページの JS・CSS の束が変わるのを避けるため）。ここで作って props で渡す
 */
import type { ProductEntry } from '../../components/products/catalog/split';
import { englishProduct } from './products';
import { formatBoxSize, formatPrice, formatPriceNote, formatQuantity, formatUnit } from './format';

export type EnView = { name: string; flowerType?: string; price?: string; unit?: string };

export function enViewOf(items: ProductEntry[]): Record<string, EnView> {
  const out: Record<string, EnView> = {};
  for (const p of items) {
    const e = englishProduct(p.slug, p.data);
    out[p.slug] = {
      name: e.name,
      flowerType: e.flowerType,
      price: p.data.price ? formatPrice(p.data.price) : undefined,
      unit: p.data.price ? formatUnit(p.data.unit) : undefined,
    };
  }
  return out;
}

/** ロスフラワーの値段表（src/data/lossFlowerPricing.json の priceTable）を英語の表示用に整える */
export function enPriceRows(prices: { size: string; quantity: string; price: number; note?: string }[]) {
  return prices.map((p) => ({
    size: formatBoxSize(p.size),
    quantity: formatQuantity(p.quantity),
    price: formatPrice(p.price),
    note: p.note ? formatPriceNote(p.note) : undefined,
  }));
}
export { formatPriceNote as enPriceNote };
