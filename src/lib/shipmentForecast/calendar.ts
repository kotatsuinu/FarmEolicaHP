// 出荷予報ページの「暦」と「月ごとの花」の表示用の形を作る純粋な関数。
// 日付は書き出しの日時（generated_at）だけを使い、時計・ファイル・Astro には触らない。
// 設計: farm-eolica-docs/03_system/official_website/shipment_log_brushup_design.md §5
import { formatAsOf, type Forecast, type ForecastRow, type ForecastStatus } from './view';
import type { ForecastPhoto, ForecastProduct } from './products';
import type { VarietyPhotoTable } from './varietyPhotos';
import { colorRank, splitVarietyName, squash, type NameTable } from './names';

/** 横に並べる月の数の上限。これより先に始まる花は「その先」の文に出す */
const MAX_MONTHS = 6;

const STATUS_LABELS: Record<ForecastStatus, string> = {
  harvesting: '出荷中',
  bud: 'つぼみ',
  growing: '生育中',
  seedling: '育苗・植え付け前',
};
const STATUS_ORDER = Object.keys(STATUS_LABELS) as ForecastStatus[];

export interface CalendarMonth {
  ym: string;
  month: number;
  /** 暦の最初の月と1月だけに付く */
  year: number | null;
}

export interface CalendarBar {
  crop: string;
  /** シリーズ名。分けられない品種はその名前。品種名なしは null */
  name: string | null;
  /** 色（品種）の数。シリーズに分けられない帯は null */
  colorCount: number | null;
  from: string;
  to: string;
  /** 暦の何番目の月か（0 が今月）。右端を越える分は切り、continues を立てる */
  start: number;
  end: number;
  continues: boolean;
  statusLabel: string;
  /** 終わりの月が決まっていない花だけ「2月から」 */
  fromLabel: string | null;
  /** 読み上げ用の文 */
  spoken: string;
}

export interface VarietyRow {
  name: string;
  note: string | null;
  countLabel: string | null;
  photo: ForecastPhoto | null;
}

export interface NowView {
  kind: 'shipping' | 'next';
  lead: string;
  flowers: string[];
  photos: { name: string; group: string | null; photo: ForecastPhoto }[];
  links: { label: string; sub: string | null; href: string; flowers: string[] }[];
}

export interface MonthGroup {
  crop: string;
  series: string | null;
  statusLabel: string;
  rows: VarietyRow[];
}

export interface BeyondMonth {
  ym: string;
  month: number;
  groups: MonthGroup[];
}

export interface ListedMonth extends BeyondMonth {
  year: number;
  /** 前の月から続いて出る花の文 */
  continuing: string[];
}

export type CalendarView =
  | { state: 'missing' }
  | { state: 'empty'; asOf: string; generatedAt: string }
  | {
      state: 'present';
      asOf: string;
      generatedAt: string;
      title: string;
      now: NowView | null;
      months: CalendarMonth[];
      bars: CalendarBar[];
      beyond: BeyondMonth[];
      beyondText: string | null;
      monthList: ListedMonth[];
    };

/** 1行ぶん。月は通し番号（年×12＋月）で持ち、文字の大小や月の数字だけで比べない */
interface Entry {
  crop: string;
  series: string | null;
  color: string | null;
  note: string | null;
  rank: number;
  from: number;
  to: number;
  openEnded: boolean;
  status: ForecastStatus;
  countLabel: string | null;
}

const collator = new Intl.Collator('ja');

const toIndex = (ym: string): number => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const yearOf = (i: number): number => Math.floor(i / 12);
const monthOf = (i: number): number => (i % 12) + 1;
const toYm = (i: number): string => `${yearOf(i)}-${String(monthOf(i)).padStart(2, '0')}`;

/** 帯と一覧で同じ時期を使うために、ここで1回だけそろえる（設計書 §5.1） */
function alignPeriod(row: ForecastRow, now: number): { from: number; to: number; openEnded: boolean } {
  const plannedTo = row.harvest_to === null ? null : toIndex(row.harvest_to);
  if (row.status === 'harvesting') {
    // 終わりが空の出荷中は、予定の終わりを過ぎても採れている花。今月だけにして「から」は付けない
    return { from: now, to: Math.max(plannedTo ?? now, now), openEnded: false };
  }
  const from = Math.max(toIndex(row.harvest_from), now);
  return { from, to: Math.max(plannedTo ?? from, from), openEnded: plannedTo === null };
}

function toEntries(forecast: Forecast, names: NameTable, now: number): Entry[] {
  return forecast.items.flatMap(({ crop, rows }) =>
    rows.map((row) => {
      const split = row.variety === null ? null : splitVarietyName(crop, row.variety, names);
      return {
        crop,
        series: split?.series ?? null,
        color: split?.color ?? null,
        note: split?.note ?? null,
        rank: split ? colorRank(crop, split.series, split.color, names) : Number.MAX_SAFE_INTEGER,
        ...alignPeriod(row, now),
        status: row.status,
        countLabel: row.count_label,
      };
    }),
  );
}

/** 帯・見出しに出す名前。シリーズに分けられない品種はその名前 */
const nameOf = (e: Entry): string | null => e.series ?? e.color;
const fullName = (crop: string, name: string | null): string => (name === null ? crop : `${crop} ${name}`);

// 並び：始まり → 終わり → 花の名前 → シリーズ。残りは、入力の順に左右されないための決まり
function compareEntries(a: Entry, b: Entry): number {
  return (
    a.from - b.from ||
    a.to - b.to ||
    collator.compare(a.crop, b.crop) ||
    collator.compare(nameOf(a) ?? '', nameOf(b) ?? '') ||
    STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
    Number(a.openEnded) - Number(b.openEnded)
  );
}

// 品種の並び：名前の表に書いた順 → 表に無い品種は五十音 → 品種名なし
function compareColors(a: Entry, b: Entry): number {
  return (
    a.rank - b.rank ||
    Number(a.color === null) - Number(b.color === null) ||
    collator.compare(a.color ?? '', b.color ?? '') ||
    collator.compare(a.countLabel ?? '', b.countLabel ?? '')
  );
}

/** 同じ鍵のものをまとめる。まとまりの順は、最初に出てきた順 */
function groupBy(entries: Entry[], keyOf: (e: Entry) => unknown[]): Entry[][] {
  const map = new Map<string, Entry[]>();
  for (const e of entries) {
    const key = JSON.stringify(keyOf(e));
    const g = map.get(key);
    if (g) g.push(e);
    else map.set(key, [e]);
  }
  return [...map.values()];
}

/** 色の数（同じ品種が2行あっても1色）。シリーズに分けられないものは数えない */
const countColors = (group: Entry[]): number | null =>
  group[0].series === null ? null : new Set(group.map((e) => squash(e.color ?? ''))).size;

function toBar(group: Entry[], now: number): CalendarBar {
  const e = group[0];
  const last = now + MAX_MONTHS - 1;
  const statusLabel = STATUS_LABELS[e.status];
  const fromLabel = e.openEnded ? `${monthOf(e.from)}月から` : null;
  const period = fromLabel ?? (e.from === e.to ? `${monthOf(e.from)}月` : `${monthOf(e.from)}月から${monthOf(e.to)}月`);
  return {
    crop: e.crop,
    name: nameOf(e),
    colorCount: countColors(group),
    from: toYm(e.from),
    to: toYm(e.to),
    start: e.from - now,
    end: Math.min(e.to, last) - now,
    continues: e.to > last,
    statusLabel,
    fromLabel,
    spoken: `${fullName(e.crop, nameOf(e))}、${period}、${statusLabel}`,
  };
}

function toMonthGroups(entries: Entry[]): MonthGroup[] {
  return groupBy(entries, (e) => [e.crop, e.series, e.status]).map((group) => ({
    crop: group[0].crop,
    series: group[0].series,
    statusLabel: STATUS_LABELS[group[0].status],
    rows: [...group].sort(compareColors).map((e) => ({ name: e.color ?? e.crop, note: e.note, countLabel: e.countLabel, photo: null })),
  }));
}

function continuingTexts(entries: Entry[], month: number): string[] {
  const going = entries.filter((e) => e.from < month && month <= e.to);
  return groupBy(going, (e) => [e.crop, nameOf(e), e.series === null, e.from]).map((group) => {
    const e = group[0];
    const colors = countColors(group);
    return `${fullName(e.crop, nameOf(e))}${colors === null ? '' : `（${colors}色）`}が、${monthOf(e.from)}月から続いて出ます`;
  });
}

export function buildCalendarView(input: {
  forecast: Forecast | null;
  names: NameTable;
  products: ForecastProduct[];
  photos: VarietyPhotoTable;
}): CalendarView {
  const { forecast, names } = input;
  if (forecast === null) return { state: 'missing' };
  const generatedAt = forecast.generated_at;
  const asOf = formatAsOf(generatedAt);
  if (forecast.items.length === 0) return { state: 'empty', asOf, generatedAt };

  const now = toIndex(generatedAt.slice(0, 7));
  const entries = toEntries(forecast, names, now).sort(compareEntries);
  const first = Math.min(...entries.map((e) => e.from));
  const last = Math.max(...entries.map((e) => e.to));
  const title = first === last ? `${monthOf(first)}月に出る花` : `${monthOf(first)}月から${monthOf(last)}月までに出る花`;

  const shown = Array.from({ length: Math.min(last - now + 1, MAX_MONTHS) }, (_, i) => now + i);
  const isShown = (e: Entry) => e.from < now + MAX_MONTHS;
  const near = entries.filter(isShown);
  const far = entries.filter((e) => !isShown(e));

  const farMonths = groupBy(far, (e) => [e.from]);
  const beyond = farMonths.map((group) => ({ ym: toYm(group[0].from), month: monthOf(group[0].from), groups: toMonthGroups(group) }));
  const beyondText =
    farMonths.length === 0
      ? null
      : `その先：${farMonths
          .map((group) => `${monthOf(group[0].from)}月 ${[...new Set(group.map((e) => fullName(e.crop, nameOf(e))))].join('、')}`)
          .join('／')}`;

  return {
    state: 'present',
    asOf,
    generatedAt,
    title,
    now: { kind: 'next', lead: '', flowers: [], photos: [], links: [] },
    months: shown.map((m, i) => ({ ym: toYm(m), month: monthOf(m), year: i === 0 || monthOf(m) === 1 ? yearOf(m) : null })),
    bars: groupBy(near, (e) => [e.crop, nameOf(e), e.series === null, e.from, e.to, e.openEnded, e.status]).map((g) => toBar(g, now)),
    beyond,
    beyondText,
    monthList: shown
      .map((m) => ({
        ym: toYm(m),
        month: monthOf(m),
        year: yearOf(m),
        groups: toMonthGroups(near.filter((e) => e.from === m)),
        continuing: continuingTexts(near, m),
      }))
      .filter((m) => m.groups.length > 0 || m.continuing.length > 0),
  };
}
