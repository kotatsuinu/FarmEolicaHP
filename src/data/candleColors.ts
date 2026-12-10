// 色の表（キャンドル）。表の順＝絞り込みの選択肢の順。シリーズとは別に、1点ごとに持つ。
export interface CandleColor {
  id: string;
  name: string;
}

export const CANDLE_COLORS: CandleColor[] = [
  { id: 'red', name: '赤' },
  { id: 'purple', name: '紫' },
  { id: 'pink', name: 'ピンク' },
  { id: 'yellow', name: '黄' },
];
