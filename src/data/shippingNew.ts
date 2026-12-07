// 新しい送料（2026-12-06 決定・ハウス5 スプレーストックの規格外品ページから適用）
// 算式: 佐川急便との契約の金額（税抜）× 1.1 ＋ 梱包資材費（箱の大きさ別） を10円単位に切り上げ。
//   梱包資材費は段ボールを1枚ずつ買っている原価（会計の記録・税込）から決めた（2026-12-07 園主決定）。
//   手間賃は送料に乗せない（花代に含める）。箱は140サイズまで（160サイズは使わない）。
// 契約の金額の正本: farm-eolica-docs/02_business/shipping/reference_sagawa_shipping_rates.md 表1（陸便・税抜）
// 適用範囲: frontmatter に shippingNew: true を書いた商品だけ。ほかの商品は shipping.ts（定価ベース）のまま。
// 沖縄・離島は契約の金額が無いため載せない（別途お見積り）。
import type { Region, Size } from './shipping';

export interface ShippingRateNew {
  region: Region;
  name: string;
  prefectures: string[];
  prices: Partial<Record<Size, number>>;
  coolPrices: Partial<Record<Size, number>>; // クール便込みの送料（税込）
}

// 梱包資材費（税込）。段ボール1枚の原価＋スリーブ・保水材・テープ
export const PACKING_MATERIAL_FEES: Partial<Record<Size, number>> = { 60: 200, 80: 200, 100: 300, 140: 500 };
export const NEW_SHIPPING_SIZES: Size[] = [60, 80, 100, 140];

// 契約の金額（税抜）。順に 60 / 80 / 100 / 140 サイズ
const CONTRACT_FEES: { region: Region; name: string; prefectures: string[]; fees: [number, number, number, number] }[] = [
  { region: 'hokkaido', name: '北海道', prefectures: ['北海道'], fees: [830, 1020, 1200, 1640] },
  { region: 'kita_tohoku', name: '北東北', prefectures: ['青森県', '秋田県', '岩手県'], fees: [580, 780, 970, 1390] },
  { region: 'minami_tohoku', name: '南東北（福島・宮城・山形）', prefectures: ['宮城県', '山形県', '福島県'], fees: [580, 780, 970, 1390] },
  { region: 'kanto', name: '関東', prefectures: ['茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '山梨県'], fees: [580, 780, 970, 1390] },
  { region: 'shinetsu', name: '信越', prefectures: ['新潟県', '長野県'], fees: [580, 780, 970, 1390] },
  { region: 'tokai', name: '東海', prefectures: ['静岡県', '愛知県', '岐阜県', '三重県'], fees: [670, 860, 1040, 1470] },
  { region: 'hokuriku', name: '北陸', prefectures: ['富山県', '石川県', '福井県'], fees: [670, 860, 1040, 1470] },
  { region: 'kansai', name: '関西', prefectures: ['滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県'], fees: [760, 940, 1110, 1560] },
  { region: 'chugoku', name: '中国', prefectures: ['鳥取県', '島根県', '岡山県', '広島県', '山口県'], fees: [920, 1110, 1280, 1730] },
  { region: 'shikoku', name: '四国', prefectures: ['徳島県', '香川県', '愛媛県', '高知県'], fees: [1000, 1180, 1360, 1810] },
  { region: 'kita_kyushu', name: '北九州', prefectures: ['福岡県', '佐賀県', '長崎県', '大分県'], fees: [1090, 1250, 1430, 1880] },
  { region: 'minami_kyushu', name: '南九州', prefectures: ['熊本県', '宮崎県', '鹿児島県'], fees: [1090, 1250, 1430, 1880] },
];

// クール便（2026-12-07 園主決定）：クール便の運賃表（表2・地域別）＋クール付加料金（表3・重さ別）を足した額を原価とする。
// 順に 60 / 80 / 100 / 140 サイズ。付加料金は 60=2kg / 80=5kg / 100=10kg / 140=20kg として当てる
const COOL_CONTRACT_FEES: Partial<Record<Region, [number, number, number, number]>> = {
  hokkaido: [950, 1160, 1630, 2336],
  kita_tohoku: [670, 890, 1110, 1981],
  minami_tohoku: [670, 890, 1110, 1981],
  kanto: [670, 890, 1110, 1981],
  shinetsu: [670, 890, 1110, 1981],
  tokai: [760, 980, 1190, 2100],
  hokuriku: [760, 980, 1190, 2100],
  kansai: [860, 1070, 1270, 2218],
  chugoku: [1050, 1260, 1460, 2463],
  shikoku: [1150, 1340, 1550, 2572],
  kita_kyushu: [1240, 1430, 1630, 2681],
  minami_kyushu: [1240, 1430, 1630, 2681],
};
const COOL_ADDON_FEES: [number, number, number, number] = [250, 300, 400, 800];

// 契約の金額（税抜）から新しい送料（税込）を出す。10円単位に切り上げ。
// 整数のまま計算する（1.1 を掛けると浮動小数点の誤差が出るため ×11/10 の整数演算）
export function calcNewShippingFee(contractFeeExTax: number, size: Size): number {
  const exact = Math.ceil((contractFeeExTax * 11) / 10) + (PACKING_MATERIAL_FEES[size] ?? 0);
  return Math.ceil(exact / 10) * 10;
}

export const SHIPPING_RATES_NEW: ShippingRateNew[] = CONTRACT_FEES.map((c) => ({
  region: c.region,
  name: c.name,
  prefectures: c.prefectures,
  prices: Object.fromEntries(NEW_SHIPPING_SIZES.map((s, i) => [s, calcNewShippingFee(c.fees[i], s)])) as Partial<Record<Size, number>>,
  coolPrices: Object.fromEntries(
    NEW_SHIPPING_SIZES.map((s, i) => {
      const cool = COOL_CONTRACT_FEES[c.region];
      return [s, cool ? calcNewShippingFee(cool[i] + COOL_ADDON_FEES[i], s) : undefined];
    }),
  ) as Partial<Record<Size, number>>,
}));
