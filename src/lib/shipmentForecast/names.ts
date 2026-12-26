// 出荷予報：品種名を「シリーズ」と「色」に分ける純粋な関数と、名前の表（手で管理）の形の検査。
// 表は src/data/shipment_forecast_names.json。分けられない名前はそのまま出す（毎朝のデータでページを止めない）

/** シリーズごとの「色名 → 色のひとこと」。言葉が未定なら null。書いた順が、品種を並べる順になる */
export type SeriesColors = Record<string, string | null>;
export interface NameTable {
  crops: Record<string, { series: Record<string, SeriesColors> }>;
}

export interface SplitName {
  /** 分けられなかったときは null（color に元の名前がそのまま入る） */
  series: string | null;
  color: string;
  note: string | null;
}

const FILE = 'shipment_forecast_names.json';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(what: string): never {
  throw new Error(`${FILE} の形が違います: ${what}`);
}

export function parseNameTable(raw: unknown): NameTable {
  if (!isObj(raw)) fail('最上位がオブジェクトでない');
  if (!isObj(raw.crops)) fail('crops');
  for (const [crop, entry] of Object.entries(raw.crops)) {
    if (!isObj(entry) || !isObj(entry.series)) fail(`${crop} の series`);
    for (const [series, colors] of Object.entries(entry.series)) {
      if (!isObj(colors)) fail(`${crop} ${series}`);
      for (const [color, note] of Object.entries(colors)) {
        if (note !== null && typeof note !== 'string') fail(`${crop} ${series} ${color} の色のひとこと`);
      }
    }
  }
  return raw as unknown as NameTable;
}

/** 半角・全角の空白を外す（\s は全角の空白も含む） */
export const squash = (s: string): string => s.replace(/\s+/g, '');

const seriesOf = (crop: string, names: NameTable): Record<string, SeriesColors> =>
  Object.hasOwn(names.crops, crop) ? names.crops[crop].series : {};

export function splitVarietyName(crop: string, variety: string, names: NameTable): SplitName {
  const table = seriesOf(crop, names);
  const name = squash(variety);
  let hit: string | null = null;
  for (const series of Object.keys(table)) {
    if (!name.startsWith(squash(series))) continue;
    if (hit === null || squash(series).length > squash(hit).length) hit = series;
  }
  const rest = hit === null ? '' : name.slice(squash(hit).length);
  if (hit === null || rest === '') return { series: null, color: variety, note: null };
  const color = Object.keys(table[hit]).find((c) => squash(c) === rest);
  return color === undefined ? { series: hit, color: rest, note: null } : { series: hit, color, note: table[hit][color] };
}

/** 名前の表に書いた順番。表に無い色は後ろ */
export function colorRank(crop: string, series: string | null, color: string, names: NameTable): number {
  if (series === null) return Number.MAX_SAFE_INTEGER;
  const i = Object.keys(seriesOf(crop, names)[series] ?? {}).indexOf(color);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
}
