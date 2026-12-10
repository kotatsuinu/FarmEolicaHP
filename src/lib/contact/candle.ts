// 問い合わせ（キャンドル）の組み立て。画面（ContactForm.tsx）とテストが同じ関数を使う。
// 箱に出ている物＝送る文章の物（別々に持たない）。値段の合計は段2の totalYen を使う（再実装しない）。
import { formatYen, totalYen } from '../candle/price';
import { isSelectable } from '../candle/order';
import type { CandleItem, CandlePriceRow, CandleSeries } from '../candle/types';
import type { CandleForm } from '../../data/candleForms';

/** 受け口 contact_form.gs の本文の上限（LIMITS.MESSAGE_MAX）。JS の length で数える */
export const MESSAGE_MAX = 5000;
/** 受け口の追加欄1つの上限（LIMITS.EXTRA_VALUE_MAX）。「ご希望商品」欄はこれに収める */
export const PRODUCT_INFO_MAX = 500;
/** 「気になる」の保持の鍵（localStorage） */
export const WISH_KEY = 'eolicaCandleWish';
/** ご用途の3択 */
export const PURPOSES = ['ギフト用', 'ご自宅用', '業務用'] as const;

/** 問い合わせ画面に渡す候補（contact.astro がビルドで作る） */
export interface CandleCandidate {
  no: string;
  title: string; // 「シリーズ名｜形の名前」
  yen: number;
  selectable: boolean;
}

/** 記録・シリーズ・形・値段の表から候補の一覧を作る。値段が引けなければ止める（priceOf） */
export function buildCandidates(
  items: CandleItem[],
  series: CandleSeries[],
  forms: CandleForm[],
  prices: CandlePriceRow[],
): CandleCandidate[] {
  return items.map((it) => {
    const s = series.find((x) => x.id === it.series);
    const f = forms.find((x) => x.code === it.form);
    if (!s) throw new Error(`${it.no}: シリーズ「${it.series}」が表にありません`);
    if (!f) throw new Error(`${it.no}: 形「${it.form}」が表にありません`);
    return {
      no: it.no,
      title: `${s.name}｜${f.name}`,
      yen: totalYen([it], prices),
      selectable: isSelectable(it.state),
    };
  });
}

/** 住所の ?candle=番号,番号… を読む。空の要素は捨て、同じ番号は1つ（先に書いた方を残す） */
export function parseCandleParam(search: string): string[] {
  const raw = new URLSearchParams(search).get('candle') ?? '';
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const no = part.trim();
    if (no && !out.includes(no)) out.push(no);
  }
  return out;
}

/** 番号の並びから問い合わせの住所を作る。0件なら作らない（null） */
export function buildCandleContactUrl(nos: string[]): string | null {
  if (nos.length === 0) return null;
  return `/contact?type=purchase&candle=${nos.join(',')}`;
}

export interface MessageInput {
  items: CandleCandidate[];
  purpose: string;
  prefecture: string;
  desiredDate: string;
  request: string;
}

function assertYen(c: CandleCandidate): void {
  if (typeof c.yen !== 'number' || !Number.isFinite(c.yen) || c.yen <= 0) {
    throw new Error(`${c.no}: 値段が分からないので文章を作れません`);
  }
}

/** 箱に出ている物をそのまま、見出しつきの本文にする（設計書5章の形）。値段が不明な物があれば止める */
export function buildCandleMessage(input: MessageInput): string {
  const { items } = input;
  if (items.length === 0) throw new Error('気になる物が空です');
  if (!(PURPOSES as readonly string[]).includes(input.purpose)) {
    throw new Error(`ご用途「${input.purpose}」は選べる値ではありません`);
  }
  items.forEach(assertYen);
  // 合計は段2の totalYen（値段の表の形に写して使う）。番号を表の鍵にする
  const total = totalYen(
    items.map((c) => ({ no: c.no, form: c.no, size: '' })),
    items.map((c) => ({ form: c.no, size: '', yen: c.yen, status: 'available' })),
  );
  const request = input.request.trim();
  const lines = [
    `【気になる物】${items.length}点`,
    ...items.map((c) => `・${c.title}　${c.no}　${formatYen(c.yen)}`),
    `合計（税込・送料別）：${formatYen(total)}`,
    `【ご用途】${input.purpose}`,
    `【お住まいの地域】${input.prefecture || '指定なし'}`,
    `【届けてほしい日】${input.desiredDate || '指定なし'}`,
    `【ご要望】${request || 'なし'}`,
  ];
  return lines.join('\n');
}

/** 本文が受け口の上限を超えるか（受け口と同じ JS の length） */
export function isMessageTooLong(message: string): boolean {
  return message.length > MESSAGE_MAX;
}

/** 「ご希望商品」欄の要約：番号を「、」でつなぎ、500字に収まらなければ番号の区切りで切って末尾に「ほか」 */
export function summarizeProductInfo(nos: string[], max: number = PRODUCT_INFO_MAX): string {
  const all = nos.join('、');
  if (all.length <= max) return all;
  const tail = 'ほか';
  let out = '';
  for (const no of nos) {
    const next = out ? `${out}、${no}` : no;
    if (next.length + tail.length > max) break;
    out = next;
  }
  return out + tail;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 「気になる」の保持。保存が使えない環境では、そのページの間だけ手元の配列で動く */
export function makeWish(storage: StorageLike | null | undefined) {
  let mem: string[] = [];
  const read = (): string[] => {
    try {
      if (!storage) return mem;
      const raw = storage.getItem(WISH_KEY);
      if (raw === null || raw === undefined) return mem.length ? mem : [];
      const parsed = JSON.parse(raw);
      mem = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
      return mem;
    } catch {
      return mem;
    }
  };
  const write = (list: string[]) => {
    mem = list;
    try {
      storage?.setItem(WISH_KEY, JSON.stringify(list));
    } catch {
      /* 保存できなくても、このページの間は mem で動く */
    }
  };
  return {
    list: (): string[] => [...read()],
    count: (): number => read().length,
    add(no: string) {
      const cur = read();
      if (!cur.includes(no)) write([...cur, no]);
    },
    remove(no: string) {
      write(read().filter((x) => x !== no));
    },
    clear() {
      mem = [];
      try {
        storage?.removeItem(WISH_KEY);
      } catch {
        /* 消せなくても送れた事実は変わらない */
      }
    },
  };
}
