// トップの「いま買える花」で、同じ作付けの商品を1枚にまとめる純粋な関数（日本語のトップだけが使う）。
// Astro・コンテンツコレクションには依存しない（必要な項目だけを構造で受ける）。

export interface ShelfGrade { label: string }
export interface ShelfTier { minQuantity: number; unitPrice: number }
export interface ShelfItem {
  slug: string;
  data: {
    name: string;
    category: string;
    flowerType?: string;
    varieties?: string[];
    price?: number;
    unit?: string;
    priceTiers?: ShelfTier[];
    qualityGrades?: ShelfGrade[];
    cultivationNo?: string;
  };
}

export type ShelfCard<T extends ShelfItem> =
  | { kind: 'single'; item: T }
  | { kind: 'group'; items: T[] };

/** 1枚ずつのカードか、まとめカードか。まとめは束の最初の商品の位置に置く。束の中は market 以外が先・market が最後 */
export function groupShelfItems<T extends ShelfItem>(items: T[]): ShelfCard<T>[] {
  const byNo = new Map<string, T[]>();
  for (const p of items) {
    const no = p.data.cultivationNo;
    if (!no) continue;
    byNo.set(no, [...(byNo.get(no) ?? []), p]);
  }
  const out: ShelfCard<T>[] = [];
  const done = new Set<string>();
  for (const p of items) {
    const no = p.data.cultivationNo;
    const members = no ? byNo.get(no) : undefined;
    if (!no || !members || members.length < 2) {
      out.push({ kind: 'single', item: p });
      continue;
    }
    if (done.has(no)) continue;
    done.add(no);
    out.push({
      kind: 'group',
      items: [
        ...members.filter((m) => m.data.category !== 'market'),
        ...members.filter((m) => m.data.category === 'market'),
      ],
    });
  }
  return out;
}

/** "ハイカルテット マリン（薄紫）" → "マリン"。最初の空白（半角・全角）より後ろを取り、末尾の（…）を除く */
export function colorName(variety: string): string {
  const m = variety.match(/[ \u3000]/);
  const rest = m && m.index !== undefined ? variety.slice(m.index + 1) : variety;
  return rest.replace(/（[^）]*）\s*$/, '').trim();
}

export function groupSubLine<T extends ShelfItem>(items: T[]): string {
  const withV = items.find((p) => p.data.varieties && p.data.varieties.length > 0);
  if (withV) {
    const names = withV.data.varieties!.map(colorName).filter((s) => s !== '');
    return [...new Set(names)].join('・');
  }
  return items.find((p) => p.data.flowerType)?.data.flowerType ?? '';
}

export interface GroupLink {
  slug: string;
  audience: 'market' | 'home';
  label: string;
  title: string;
  detail: string;
  detailKind: 'price' | 'tiers' | 'market' | 'none';
}

const TITLES: Record<string, string> = {
  imperfect: '一般販売（規格外品）',
  bouquet: '花束・テーブルフラワー',
  loss_flower: 'ロスフラワー',
  dried_flower: 'ドライフラワー',
};

export function groupLink(p: ShelfItem): GroupLink {
  const d = p.data;
  const market = d.category === 'market';
  let title = TITLES[d.category] ?? d.name;
  if (market) {
    const grades = (d.qualityGrades ?? []).map((g) => g.label);
    title = '市場出荷品' + (grades.length > 0 ? `（${grades.join('・')}）` : '');
  }
  let detail = '';
  let detailKind: GroupLink['detailKind'] = 'none';
  if (d.price != null) {
    detail = `¥${d.price.toLocaleString()} ／ ${d.unit ?? ''}`;
    detailKind = 'price';
  } else if (d.priceTiers && d.priceTiers.length > 0) {
    detail = `1本 ${Math.min(...d.priceTiers.map((t) => t.unitPrice))}円〜`;
    detailKind = 'tiers';
  } else if (market) {
    detail = '等級と規格を見る';
    detailKind = 'market';
  }
  return {
    slug: p.slug,
    audience: market ? 'market' : 'home',
    label: market ? '生花店・市場の方へ' : 'ご自宅・イベントに',
    title,
    detail,
    detailKind,
  };
}

export interface GroupView<T extends ShelfItem> {
  imageFrom: T;
  name: string;
  sub: string;
  links: GroupLink[];
}

export function groupView<T extends ShelfItem>(items: T[]): GroupView<T> {
  const imageFrom = items.find((p) => p.data.category === 'market') ?? items[0];
  const name = (items.find((p) => p.data.category !== 'market') ?? items[0]).data.name;
  return { imageFrom, name, sub: groupSubLine(items), links: items.map(groupLink) };
}
