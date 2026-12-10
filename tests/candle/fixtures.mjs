// キャンドルの試し用の入力。期待値は付録 A の表から手で書く（実装の出力から写さない）。
// 実物の src/ にはキャンドルの記録を置かないので、見本はすべてここのオブジェクトとして持つ。
export const FORMS = [
  { code: 'LT', name: 'ランタン', h: 1, note: 'ランタンの説明' },
  { code: 'MN', name: 'ミニキャンドル', h: 0.62, note: 'ミニの説明' },
];
export const FORMS_WITH_PL = [...FORMS, { code: 'PL', name: 'ピラー', h: 1.2, note: 'ピラーの説明' }];

export const COLORS = [
  { id: 'red', name: '赤' },
  { id: 'purple', name: '紫' },
  { id: 'pink', name: 'ピンク' },
  { id: 'yellow', name: '黄' },
];

export const PRICES = [
  { form: 'LT', size: '大', yen: 2200, name: 'ランタン（大）', status: 'available' },
  { form: 'MN', size: '', yen: 1100, name: 'ミニキャンドル', status: 'available' },
];

export const SERIES = [
  { id: 'aka', name: '茜空', head: 'Aka', order: 1, rep: true },
  { id: 'yoi', name: '宵凪', head: 'Yoi', order: 2, rep: false },
  { id: 'hin', name: '日向', head: 'Hin', order: 3, rep: false },
];

export const PHOTOS = ['./01.jpg', './02.jpg', './03.jpg'];

/** 1点の記録。ランタンは size 大、ミニは size 無し。folder は番号と同じ */
export function rec(no, series, colors, state, extra = {}) {
  const form = no.split('-')[1];
  const kind = form === 'MN' ? 'batch' : 'single';
  const base = { folder: no, no, series, form, colors, kind, state, photos: [...PHOTOS] };
  if (form === 'LT') base.size = '大';
  return { ...base, ...extra };
}

// 付録 A の10点（見本 data.js 39〜50行）
export const ITEMS = [
  rec('Aka-LT-001', 'aka', ['red'], 'available'),
  rec('Aka-LT-002', 'aka', ['red'], 'available'),
  rec('Aka-LT-003', 'aka', ['red'], 'sold'),
  rec('Aka-MN-001', 'aka', ['red'], 'ok'),
  rec('Yoi-LT-001', 'yoi', ['purple'], 'available'),
  rec('Yoi-LT-002', 'yoi', ['pink'], 'available'),
  rec('Yoi-MN-001', 'yoi', ['purple', 'pink'], 'few'),
  rec('Hin-LT-001', 'hin', ['yellow'], 'available'),
  rec('Hin-LT-002', 'hin', ['yellow'], 'sold'),
  rec('Hin-MN-001', 'hin', ['yellow'], 'none'),
];

/** 台帳：フォルダと完全に一致 */
export const LEDGER = ITEMS.map((it) => ({ no: it.no }));

/** 入力の順をばらばらに混ぜた付録 A（並んだ順のまま渡さない） */
export const SHUFFLED = [7, 2, 9, 0, 5, 3, 8, 1, 6, 4].map((i) => ITEMS[i]);

export const CTX = { series: SERIES, forms: FORMS, prices: PRICES };

export const BASE_INPUT = {
  items: ITEMS,
  series: SERIES,
  forms: FORMS,
  colors: COLORS,
  prices: PRICES,
  ledger: LEDGER,
};

/** 検査の入力を作る。items を差し替えると、台帳も items のフォルダに合わせる（別の指定が無ければ） */
export function inputWith(over = {}) {
  const items = over.items ?? ITEMS;
  return {
    ...BASE_INPUT,
    ledger: over.ledger ?? items.map((it) => ({ no: it.folder ?? it.no })),
    ...over,
    items,
  };
}

export const nos = (list) => list.map((it) => it.no);
