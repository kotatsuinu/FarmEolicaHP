// 出荷予報の花に、販売中の商品ページ（写真・買うボタン）と、園主が選んだ過去の写真を当てる純粋な関数。
// 似た名前・違う花・販売中でない商品には当てない（別の花につながるより「写真は準備中」のほうがよい）。
// 設計: farm-eolica-docs/03_system/official_website/shipment_log_brushup_design.md §4
import type { ImageMetadata } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { squash } from './names';
import type { VarietyPhotoTable } from './varietyPhotos';

export type ForecastProduct = Pick<CollectionEntry<'products'>, 'slug' | 'data'>;

export interface ForecastPhoto {
  /** 商品ページの写真は画像の情報、園主が選んだ写真は置き場の文字 */
  image: ImageMetadata | string;
  alt: string;
  label: '今作の花' | '過去の栽培';
}

/** 出荷中のシリーズ1つぶん */
export interface ShippingSeries {
  crop: string;
  name: string;
  varieties: string[];
}

export interface ProductLink {
  href: string;
  label: string;
  /** label のうち、花の名前を除いた終わりの言葉（「10本から買う」） */
  action: string;
  /** ボタンに小さく添える、読み手の言葉 */
  sub: string | null;
  /** このボタンの先で買える・見られるシリーズ */
  flowers: string[];
}

/** 「トルコギキョウ」と「トルコキキョウ」は同じ花として比べる */
const flowerKey = (s: string): string => squash(s).replaceAll('トルコキキョウ', 'トルコギキョウ');

/** 作付け番号。「202605・202611」のように2つあれば新しいほう。無ければ0 */
const newestNumber = (p: ForecastProduct): number => Math.max(0, ...(p.data.cultivationNo?.match(/\d{6}/g) ?? []).map(Number));

/** その花の、販売中の切り花（規格外品と市場出荷品）。番号の新しい順 → 同じなら市場出荷品が先 */
function sellingProducts(crop: string, products: ForecastProduct[]): ForecastProduct[] {
  return products
    .filter(
      ({ data }) =>
        data.saleStatus === 'available' &&
        (data.category === 'imperfect' || data.category === 'market') &&
        flowerKey(data.flowerType ?? '').includes(flowerKey(crop)),
    )
    .sort(
      (a, b) =>
        newestNumber(b) - newestNumber(a) ||
        Number(b.data.category === 'market') - Number(a.data.category === 'market') ||
        (a.slug < b.slug ? 1 : -1), // 商品の並びに左右されないための決まり
    );
}

/** 商品の varieties は「ハイカルテット マリン（薄紫）」の形。末尾の（…）と空白を外して比べ、終わった品種は数えない */
const isSelling = (p: ForecastProduct, variety: string): boolean =>
  (p.data.varieties ?? []).some((v) => !/(出荷|販売)終了/.test(v) && squash(v).replace(/[（(][^（）()]*[）)]$/, '') === squash(variety));

export function findPhoto(
  flower: { crop: string; variety: string; shipping: boolean; alt: string },
  products: ForecastProduct[],
  photos: VarietyPhotoTable,
): ForecastPhoto | null {
  const { crop, variety, shipping, alt } = flower;
  const isSame = (v: string) => squash(v) === squash(variety);
  if (shipping) {
    for (const p of sellingProducts(crop, products)) {
      const hit = p.data.varietyPhotos?.find((x) => isSame(x.variety));
      if (hit) return { image: hit.image, alt, label: '今作の花' };
    }
  }
  const table = Object.hasOwn(photos.crops, crop) ? photos.crops[crop].varieties : {};
  const key = Object.keys(table).find(isSame);
  return key === undefined ? null : { image: table[key].src, alt: table[key].alt, label: '過去の栽培' };
}

/** 規格外品のボタンの言葉。本数は単価表のいちばん小さい本数 */
function buyWords(p: ForecastProduct): { action: string; joint: string; sub: string | null } {
  const tiers = p.data.priceTiers ?? [];
  if (tiers.length === 0) return { action: '商品ページを見る', joint: 'の', sub: null };
  return { action: `${Math.min(...tiers.map((t) => t.minQuantity))}本から買う`, joint: 'を', sub: '個人の方も' };
}
const gradeWords = () => ({ action: '等級と規格を見る', joint: 'の', sub: '花屋・市場の方' });

const BUTTONS = [
  { category: 'imperfect', words: buyWords },
  { category: 'market', words: gradeWords },
] as const;

/**
 * 出荷中の花の商品ページへのボタン。1つのシリーズから、同じ種類の商品ページは1つだけ（作付け番号の新しいもの）。
 * 1つのページで出荷中の花が全部まかなえないときは、どの花のボタンか分かるようにシリーズ名を付ける
 */
export function buildLinks(series: ShippingSeries[], products: ForecastProduct[]): ProductLink[] {
  const severalCrops = new Set(series.map((s) => s.crop)).size > 1;
  return BUTTONS.flatMap(({ category, words }) => {
    const pages = new Map<ForecastProduct, string[]>();
    for (const s of series) {
      const page = sellingProducts(s.crop, products).find((p) => p.data.category === category && s.varieties.some((v) => isSelling(p, v)));
      if (page) pages.set(page, [...(pages.get(page) ?? []), severalCrops ? `${s.crop} ${s.name}` : s.name]);
    }
    return [...pages].map(([page, flowers]) => {
      const { action, joint, sub } = words(page);
      const label = flowers.length === series.length ? action : `${flowers.join('・')}${joint}${action}`;
      return { href: `/products/${page.slug}/`, label, action, sub, flowers };
    });
  });
}
