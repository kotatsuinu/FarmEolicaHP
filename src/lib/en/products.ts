/**
 * 英語版の商品名・種類名の引き方。辞書に無いときは日本語のまま返し、組み立て時に警告を出す。
 * 段3-A：テスト先行のため、いまは中身の無い入れ物。
 */
import { PRODUCTS_EN } from '../../data/productsEn';

export type EnglishEntry = { name: string; flowerType?: string };

export function englishProduct(
  _slug: string,
  _ja: { name: string; flowerType?: string },
  _dict: Record<string, EnglishEntry> = PRODUCTS_EN,
): { name: string; flowerType?: string } {
  throw new Error('未実装');
}
