/**
 * 英語版の書式（値段・単位・数の目安・年月・箱の大きさ・値段表の文）。日本語側の関数は触らない。
 * 辞書に無い語は元の文字のまま返し、組み立て時に警告を出す（ビルドは止めない）。
 */
const warned = new Set<string>();
const warnOnce = (message: string) => {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(message);
};

/** ¥1,300 の形（半角の ¥） */
export const formatPrice = (n: number): string => `¥${n.toLocaleString('en-US')}`;

// 1つ当たりなので単数
const UNITS: Record<string, string> = { 本: 'stem', 輪: 'bloom', セット: 'set', 束: 'bouquet' };
export function formatUnit(unit: string): string {
  const en = UNITS[unit];
  if (en) return en;
  console.warn(`[en] 英語の単位が無い: ${unit}`);
  return unit;
}

/** 「約40輪」→ About 40 blooms */
export function formatQuantity(quantity: string): string {
  const m = /^約\s*(\d+)\s*輪$/.exec(quantity.trim());
  if (m) return `About ${Number(m[1]).toLocaleString('en-US')} blooms`;
  console.warn(`[en] 英語の数の目安が読めない: ${quantity}`);
  return quantity;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-01 → Dec 2026 */
export function formatYearMonth(iso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  if (!m || !month) {
    console.warn(`[en] 年月が読めない: ${iso}`);
    return iso;
  }
  return `${month} ${m[1]}`;
}

/** 「小箱（60サイズ）」→ Small box (size 60) */
export function formatBoxSize(size: string): string {
  const BOX: Record<string, string> = { 小: 'Small', 中: 'Medium', 大: 'Large' };
  const m = /^(小|中|大)箱（(\d+)サイズ）$/.exec(size.trim());
  if (m) return `${BOX[m[1]]} box (size ${m[2]})`;
  warnOnce(`[en] 英語の箱の大きさが読めない: ${size}`);
  return size;
}

// ロスフラワーの値段表の注記（src/data/lossFlowerPricing.json の note・displayNote）。表に無い文は日本語のまま出して警告する
const PRICE_NOTES: Record<string, string> = {
  '個人クラフト・撮影に': 'For personal crafts and photo shoots',
  '中規模アレンジに': 'For medium-sized arrangements',
  '単価18%お得': '18% cheaper per bloom',
  '※実費ベースの適正価格設定です。大きいサイズほど1輪あたりの料金がお得になります。目安数量はトルコキキョウ（花首付き）換算のあくまで目安です。花の大きさや状態によって実際の数量は大きく前後します。':
    'Note: These prices are set fairly, based on our actual costs. The larger the box, the lower the price per bloom. The approximate quantities are only a rough guide, counted as lisianthus blooms cut with a short neck. The actual quantity varies widely with the size and condition of the flowers.',
};
export function formatPriceNote(note: string): string {
  const en = PRICE_NOTES[note];
  if (en) return en;
  warnOnce(`[en] 英語の文が無い（値段表の注記）: ${note}`);
  return note;
}
