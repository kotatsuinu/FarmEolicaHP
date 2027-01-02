// 出荷予報の書き出しファイルの形と、その検査・見出しの日付（純粋な関数。ファイル読み・Astro には依存しない）。
// 画面の「表示用の形」は calendar.ts、トップの「出荷の暦」は upcoming.ts が作る。

export type ForecastStatus = 'seedling' | 'growing' | 'bud' | 'harvesting';
export type ForecastSection = 'shipping' | 'soon' | 'later';

export interface ForecastRow {
  variety: string | null;
  harvest_from: string;
  harvest_to: string | null;
  status: ForecastStatus;
  section: ForecastSection;
  count_label: string | null;
}

export interface ForecastItem {
  crop: string;
  rows: ForecastRow[];
}

export interface Forecast {
  generated_at: string;
  items: ForecastItem[];
}

const GENERATED_AT_RE = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}\+09:00$/;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const STATUSES: readonly ForecastStatus[] = ['seedling', 'growing', 'bud', 'harvesting'];
const SECTIONS: readonly ForecastSection[] = ['shipping', 'soon', 'later'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(what: string): never {
  throw new Error(`出荷予報ファイルの形が違います: ${what}`);
}

function stringOrNull(v: unknown, what: string): string | null {
  if (v === null) return null;
  if (typeof v !== 'string') fail(what);
  return v;
}

export function parseForecast(raw: unknown): Forecast {
  if (!isObj(raw)) fail('最上位がオブジェクトでない');
  const generated_at = raw.generated_at;
  if (typeof generated_at !== 'string' || !GENERATED_AT_RE.test(generated_at)) fail('generated_at');
  const rawItems = raw.items;
  if (!Array.isArray(rawItems)) fail('items が配列でない');
  const items: ForecastItem[] = rawItems.map((it, i) => {
    if (!isObj(it)) fail(`items[${i}]`);
    const crop = it.crop;
    if (typeof crop !== 'string' || crop === '') fail(`items[${i}].crop`);
    const rawRows = it.rows;
    if (!Array.isArray(rawRows) || rawRows.length < 1) fail(`items[${i}].rows`);
    const rows: ForecastRow[] = rawRows.map((r, j) => {
      const where = `items[${i}].rows[${j}]`;
      if (!isObj(r)) fail(where);
      const harvest_from = r.harvest_from;
      if (typeof harvest_from !== 'string' || !MONTH_RE.test(harvest_from)) fail(`${where}.harvest_from`);
      const harvest_to = stringOrNull(r.harvest_to, `${where}.harvest_to`);
      if (harvest_to !== null && !MONTH_RE.test(harvest_to)) fail(`${where}.harvest_to`);
      const status = r.status;
      if (typeof status !== 'string' || !STATUSES.includes(status as ForecastStatus)) fail(`${where}.status`);
      const section = r.section;
      if (typeof section !== 'string' || !SECTIONS.includes(section as ForecastSection)) fail(`${where}.section`);
      return {
        variety: stringOrNull(r.variety, `${where}.variety`),
        harvest_from,
        harvest_to,
        status: status as ForecastStatus,
        section: section as ForecastSection,
        count_label: stringOrNull(r.count_label, `${where}.count_label`),
      };
    });
    return { crop, rows };
  });
  return { generated_at, items };
}

// 日付は文字列から読む（Date に変換しない＝実行する場所の時刻帯に左右されない）
export function formatAsOf(generatedAt: string): string {
  const m = GENERATED_AT_RE.exec(generatedAt);
  if (!m) fail('generated_at');
  return `${Number(m[2])}月${Number(m[3])}日 朝の時点`;
}
