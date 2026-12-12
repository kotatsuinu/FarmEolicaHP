// 形の表（キャンドル）。表の順＝並びの順。行を足すと、その形が使える（略号は番号の形の検査にも使う）。
// 名前・高さの比・説明は了承済みの見本（candle_hp_mock/shiage2/data.js の FORMS）から。
export interface CandleForm {
  code: string; // 略号（LT／PL／MN／BL のうち使うもの）
  name: string; // 表示名
  h: number; // 高さの比（ランタン＝1）
  note: string; // 種類ごとの説明
  img?: string; // 種類ごとの説明で使う写真の名前（src/assets/images/candle/ の form-lantern／form-mini）。ページ側で名前→画像を引き、無ければビルドを止める
}

export const CANDLE_FORMS: CandleForm[] = [
  {
    code: 'LT',
    name: 'ランタン',
    h: 1,
    note: 'ティーキャンドルを中に入れて灯します。ティーキャンドル付き。',
    img: 'form-lantern',
  },
  {
    code: 'MN',
    name: 'ミニキャンドル',
    h: 0.62,
    note: '香りつき・木の芯・約80g。そのまま火をつけます。',
    img: 'form-mini',
  },
];
