/**
 * 英語版の商品名・種類名の引き方。辞書に無いときは日本語のまま返し、組み立て時に警告を出す（同じ slug は1回だけ・ビルドは止めない）。
 */
import { PRODUCTS_EN } from '../../data/productsEn';

export type EnglishEntry = { name: string; flowerType?: string };

const warned = new Set<string>();
const warnOnce = (slug: string, message: string) => {
  if (warned.has(slug)) return;
  warned.add(slug);
  console.warn(message);
};

export function englishProduct(
  slug: string,
  ja: { name: string; flowerType?: string },
  dict: Record<string, EnglishEntry> = PRODUCTS_EN,
): { name: string; flowerType?: string } {
  const entry = dict[slug];
  if (!entry) {
    warnOnce(slug, `[en] 英語名が無い商品: ${slug}（${ja.name}）`);
    return { name: ja.name, flowerType: ja.flowerType };
  }
  if (ja.flowerType && !entry.flowerType) {
    warnOnce(slug, `[en] 英語名が無い商品: ${slug}（種類名 ${ja.flowerType}）`);
    return { name: entry.name, flowerType: ja.flowerType };
  }
  return { name: entry.name, flowerType: entry.flowerType };
}
