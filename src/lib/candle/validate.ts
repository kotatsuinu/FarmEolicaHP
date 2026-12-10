// キャンドルの記録の検査（設計書3章・8章）。誤りは「どの番号の何がどう違うか」の日本語1行で返す。
// zod（content/config.ts）は型の確かめだけにして、厳しい検査はここでやる（日本語1行のメッセージを出すため）。
import type { CandleItem, CandleLedgerRow, CandlePriceRow, CandleSeries } from './types';
import type { CandleForm } from '../../data/candleForms';
import type { CandleColor } from '../../data/candleColors';
import { findPriceRow, priceMissingMessage } from './price';
import { isSelectable } from './order';

/** 番号の形。末尾の改行・空白は通さない（JS の `$` は入力の終わりだけに合う） */
export const NO_PATTERN = /^[A-Z][a-z]{2}-(LT|PL|MN|BL)-[0-9]{3}$/;

const SINGLE_STATES = ['available', 'sold'];
const BATCH_STATES = ['ok', 'few', 'none'];

/** 1行にするため、改行は文字として見せる */
function shown(s: unknown): string {
  return String(s).replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}

/** 番号の形の誤り（無ければ null）。略号は形の表にある物だけ通す */
export function checkNumberFormat(no: string, forms: CandleForm[]): string | null {
  if (!NO_PATTERN.test(no)) {
    return `${shown(no)}: 番号の形が違います（例 Aka-LT-001：頭は大文字1＋小文字2、略号は大文字、通し番号は3けた）`;
  }
  const code = no.split('-')[1];
  if (!forms.some((f) => f.code === code)) {
    return `${shown(no)}: 形の略号 ${code} が形の表にありません`;
  }
  return null;
}

/** 重複している番号（大文字小文字違いも同じ番号とみなす）。重複した番号の最初の書き方を返す */
export function findDuplicateNumbers(nos: string[]): string[] {
  const seen = new Map<string, number>();
  const first = new Map<string, string>();
  for (const no of nos) {
    const k = no.toLowerCase();
    seen.set(k, (seen.get(k) ?? 0) + 1);
    if (!first.has(k)) first.set(k, no);
  }
  const out: string[] = [];
  for (const [k, n] of seen) if (n > 1) out.push(first.get(k) as string);
  return out;
}

/** 台帳とフォルダの突き合わせ（使い回し・消し忘れ・退役の番号のフォルダ残り） */
export function checkLedger(folders: string[], ledger: CandleLedgerRow[]): string[] {
  const errors: string[] = [];
  const folderSet = new Set(folders);
  const ledgerMap = new Map(ledger.map((r) => [r.no, r]));
  for (const f of folders) {
    const row = ledgerMap.get(f);
    if (!row) {
      errors.push(`${shown(f)}: フォルダがあるのに台帳（candleNumbers.json）に番号がありません。番号を台帳に書いてください`);
    } else if (row.retired) {
      errors.push(`${shown(f)}: 台帳で退役の印が付いた番号のフォルダが残っています（番号は使い回せません）`);
    }
  }
  for (const row of ledger) {
    if (row.retired) continue;
    if (!folderSet.has(row.no)) {
      errors.push(`${shown(row.no)}: 台帳にあるのにフォルダがありません（消すなら台帳の行を退役の印にしてください）`);
    }
  }
  return errors;
}

export interface ValidateInput {
  items: CandleItem[];
  series: CandleSeries[];
  forms: CandleForm[];
  colors: CandleColor[];
  prices: CandlePriceRow[];
  ledger: CandleLedgerRow[];
}

export interface ValidateResult {
  errors: string[]; // 各1行・番号を含む。1つでもあればビルドを止める
  warnings: string[]; // 止めない知らせ（各1行）
  noSelectable: boolean; // 選べる物が全体で0点（記録0件も含む）
}

export function validateCandles(input: ValidateInput): ValidateResult {
  const { items, series, forms, colors, prices, ledger } = input;
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const it of items) {
    const no = it.no;
    const label = shown(no ?? it.folder ?? '(番号なし)');
    const formatError = typeof no === 'string' ? checkNumberFormat(no, forms) : `${label}: 番号がありません`;
    if (formatError) errors.push(formatError);

    if (it.folder !== undefined && it.folder !== no) {
      errors.push(`${label}: フォルダ名 ${shown(it.folder)} と番号の欄が違います`);
    }

    const ser = series.find((s) => s.id === it.series);
    if (!ser) {
      errors.push(`${label}: シリーズ ${shown(it.series)} がシリーズの表にありません`);
    } else if (!formatError && no.slice(0, 3) !== ser.head) {
      errors.push(`${label}: 番号の頭3文字がシリーズ ${ser.id} の head（${ser.head}）と違います`);
    }

    const formKnown = forms.some((f) => f.code === it.form);
    if (!formKnown) {
      errors.push(`${label}: 形 ${shown(it.form)} が形の表にありません`);
    } else if (!formatError && no.split('-')[1] !== it.form) {
      errors.push(`${label}: 番号の略号と形の欄（${it.form}）が違います`);
    }

    if (!Array.isArray(it.colors) || it.colors.length === 0) {
      errors.push(`${label}: 色が1つもありません（1つ以上必要です）`);
    } else {
      for (const c of it.colors) {
        if (!colors.some((x) => x.id === c)) errors.push(`${label}: 色 ${shown(c)} が色の表にありません`);
      }
    }

    const n = Array.isArray(it.photos) ? it.photos.length : 0;
    if (n !== 3) errors.push(`${label}: 写真は3枚ちょうど必要です（いま ${n} 枚）`);

    const okStates = it.kind === 'single' ? SINGLE_STATES : it.kind === 'batch' ? BATCH_STATES : null;
    if (!okStates) {
      errors.push(`${label}: kind ${shown(it.kind)} は single か batch にしてください`);
    } else if (!okStates.includes(it.state)) {
      errors.push(`${label}: kind が ${it.kind} のとき state は ${okStates.join('／')} のどれかです（いま ${shown(it.state)}）`);
    }

    if (formKnown) {
      const row = findPriceRow(prices, it.form, it.size);
      if (!row) errors.push(priceMissingMessage(label, it.form, it.size));
      else if (row.status !== 'available') {
        errors.push(`${label}: カタログで形 ${it.form} が販売中ではない（${shown(row.status)}）のに棚にあります`);
      }
    }
  }

  for (const dup of findDuplicateNumbers(items.map((it) => it.no).filter((n) => typeof n === 'string'))) {
    errors.push(`${shown(dup)}: 番号が重複しています（大文字小文字違いも同じ番号です）`);
  }

  errors.push(...checkLedger(items.map((it) => it.folder ?? it.no), ledger));

  // 代表作：物が1点以上あるシリーズが1つ以上あるときだけ、その中でちょうど1つ
  const used = new Set(items.map((it) => it.series));
  const withItems = series.filter((s) => used.has(s.id));
  if (withItems.length > 0) {
    const reps = withItems.filter((s) => s.rep === true);
    if (reps.length !== 1) {
      errors.push(`シリーズ: 代表作（rep: true）は、物があるシリーズの中でちょうど1つです（いま ${reps.length} 個）`);
    }
  }

  const noSelectable = !items.some((it) => isSelectable(it.state));
  if (noSelectable) {
    warnings.push(`警告: 選べるキャンドルが0点です（記録 ${items.length} 点）。ページには「いま選べる物はありません」と出します`);
  }

  return { errors, warnings, noSelectable };
}

/** ビルドで使う入口：誤りがあれば全部まとめて投げる（1行ずつ改行でつなぐ）。無ければ結果を返す */
export function assertCandles(input: ValidateInput): ValidateResult {
  const result = validateCandles(input);
  if (result.errors.length > 0) {
    throw new Error(`キャンドルの記録に誤りが${result.errors.length}件あります\n` + result.errors.join('\n'));
  }
  return result;
}
