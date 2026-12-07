// トップの「出荷の暦」用：これから出る花を、月・品目・束の名前の行にする純粋な関数。
// count_label（本数）は使わない。

import type { Forecast } from './view';

export interface UpcomingRow {
  months: string;
  crop: string;
  /** 品種の最長共通の頭。共通の頭が無い束は空文字（画面に出さない） */
  name: string;
}

const MAX_ROWS = 3;

/** 日本時間の年月 "YYYY-MM" */
export function jstYearMonth(d: Date): string {
  const j = new Date(d.getTime() + 9 * 3600 * 1000);
  return `${j.getUTCFullYear()}-${String(j.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function commonPrefix(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  let p = [...names[0]];
  for (const n of names.slice(1)) {
    const c = [...n];
    let i = 0;
    while (i < p.length && i < c.length && p[i] === c[i]) i++;
    p = p.slice(0, i);
  }
  return p.join('');
}

export function formatMonths(from: string, to: string | null): string {
  const f = Number(from.slice(5, 7));
  const t = to ? Number(to.slice(5, 7)) : f;
  return !to || to === from || f === t ? `${f}月` : `${f}–${t}月`;
}

export function buildUpcoming(forecast: Forecast | null, nowYearMonth: string): UpcomingRow[] {
  if (!forecast) return [];
  const bundles = new Map<string, { crop: string; from: string; to: string | null; varieties: string[] }>();
  const order: string[] = [];
  for (const it of forecast.items) {
    for (const r of it.rows) {
      if (r.harvest_from <= nowYearMonth) continue;
      const key = JSON.stringify([it.crop, r.harvest_from, r.harvest_to]);
      let b = bundles.get(key);
      if (!b) {
        b = { crop: it.crop, from: r.harvest_from, to: r.harvest_to, varieties: [] };
        bundles.set(key, b);
        order.push(key);
      }
      if (r.variety) b.varieties.push(r.variety);
    }
  }
  const cropIndex = new Map(forecast.items.map((it, i) => [it.crop, i]));
  return order
    .map((k) => bundles.get(k)!)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : (cropIndex.get(a.crop)! - cropIndex.get(b.crop)!)))
    .slice(0, MAX_ROWS)
    .map((b) => ({ months: formatMonths(b.from, b.to), crop: b.crop, name: commonPrefix(b.varieties) }));
}
