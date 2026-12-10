// 並べ方の決まり（設計書4章）。棚・一覧・テストが同じ関数を使う。入力の配列は書き換えない。
import type { CandleItem, CandleSeries } from './types';
import type { CandleForm } from '../../data/candleForms';

const LABELS: Record<string, string> = {
  ok: 'あり',
  few: '残りわずか',
  none: '今はなし',
  sold: 'お迎え済み',
  available: '',
};

/** 選べない＝売れた(sold)・今はなし(none)だけ。残りわずか(few)は選べる */
export function isSelectable(state: string): boolean {
  return state !== 'sold' && state !== 'none';
}

/** 札の文言。知らない状態は黙って空にせず止める */
export function stateLabel(state: string): string {
  if (!(state in LABELS)) throw new Error(`状態「${state}」は知らない値です`);
  return LABELS[state];
}

/** 選べる物を先に（選べない物は最後）。棚も一覧もこの1か所を使う */
function cmpSelectable(a: CandleItem, b: CandleItem): number {
  const sa = isSelectable(a.state) ? 0 : 1;
  const sb = isSelectable(b.state) ? 0 : 1;
  return sa - sb;
}

function seriesRank(series: CandleSeries[], id: string): number {
  const i = series.findIndex((s) => s.id === id);
  if (i < 0) return Number.MAX_SAFE_INTEGER;
  const o = series[i].order;
  return typeof o === 'number' ? o : 1e9 + i;
}

function formRank(forms: CandleForm[], code: string): number {
  const i = forms.findIndex((f) => f.code === code);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
}

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 物の order → 番号。order がある物が先（小さい順）、無い物は後ろで番号順 */
function cmpWithinForm(a: CandleItem, b: CandleItem): number {
  const ao = typeof a.order === 'number';
  const bo = typeof b.order === 'number';
  if (ao && bo && a.order !== b.order) return (a.order as number) - (b.order as number);
  if (ao !== bo) return ao ? -1 : 1;
  return cmpStr(a.no, b.no);
}

export interface OrderContext {
  series: CandleSeries[];
  forms: CandleForm[];
}

/** 買う人向けの一覧の並び：選べる物が先 → シリーズの order → 形の表の順 → 物の order → 番号順 */
export function sortItems(items: CandleItem[], ctx: OrderContext): CandleItem[] {
  return [...items].sort((a, b) => {
    const sel = cmpSelectable(a, b);
    if (sel !== 0) return sel;
    const ra = seriesRank(ctx.series, a.series);
    const rb = seriesRank(ctx.series, b.series);
    if (ra !== rb) return ra - rb;
    const fa = formRank(ctx.forms, a.form);
    const fb = formRank(ctx.forms, b.form);
    if (fa !== fb) return fa - fb;
    return cmpWithinForm(a, b);
  });
}

export interface Shelf {
  form: string;
  items: CandleItem[];
}

/** 1つのシリーズの棚：形ごとに1本の線（形の表の順）。線の中は選べる物が先 → order → 番号順 */
export function shelvesOf(items: CandleItem[], seriesId: string, ctx: OrderContext): Shelf[] {
  const mine = items.filter((it) => it.series === seriesId);
  const out: Shelf[] = [];
  for (const f of ctx.forms) {
    const line = mine
      .filter((it) => it.form === f.code)
      .sort((a, b) => cmpSelectable(a, b) || cmpWithinForm(a, b));
    if (line.length > 0) out.push({ form: f.code, items: line });
  }
  return out;
}

/** 出すシリーズ：1点以上あるものだけ。代表作(rep)を先頭に、残りは order の昇順 */
export function visibleSeries(items: CandleItem[], series: CandleSeries[]): CandleSeries[] {
  const used = new Set(items.map((it) => it.series));
  return series
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => used.has(s.id))
    .sort((a, b) => {
      const ar = a.s.rep === true ? 0 : 1;
      const br = b.s.rep === true ? 0 : 1;
      if (ar !== br) return ar - br;
      const ao = typeof a.s.order === 'number' ? a.s.order : 1e9 + a.i;
      const bo = typeof b.s.order === 'number' ? b.s.order : 1e9 + b.i;
      return ao - bo;
    })
    .map(({ s }) => s);
}

/** 説明を出す形：1点以上ある形だけ（形の表の順） */
export function formsWithItems(items: CandleItem[], forms: CandleForm[]): CandleForm[] {
  const used = new Set(items.map((it) => it.form));
  return forms.filter((f) => used.has(f.code));
}
