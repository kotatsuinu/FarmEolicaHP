// キャンドル掲載の部品が共有する型。Astro のコレクションの中身（data）に `folder`（フォルダ名）を足した平らな形で扱う。
export type CandleState = 'available' | 'sold' | 'ok' | 'few' | 'none';

export interface CandleItem {
  folder?: string; // フォルダ名（番号と一致するはずの物）
  no: string;
  series: string;
  form: string;
  size?: string;
  colors: string[];
  kind: string; // 'single' | 'batch'
  state: string;
  photos?: unknown[];
  alt?: string;
  order?: number;
}

export interface CandleSeries {
  id: string;
  name: string;
  head: string;
  order?: number;
  rep?: boolean;
  [key: string]: unknown;
}

export interface CandlePriceRow {
  form: string;
  size: string;
  yen: number;
  name?: string;
  status: string;
}

export interface CandleLedgerRow {
  no: string;
  retired?: boolean;
}
