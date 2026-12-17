// 知識の木の名簿の読み込みと、読み込み先の設定（段1）。
// ファイルが「無い」ときだけ null（ページは「準備中」）。壊れている・形が違う・読めないときは例外（ビルドを失敗させて前の本番を残す）。
// 検査は scripts/note_map/validate.mjs と同じ部品（ゆるい別の検査を持たない）。
import fs from 'node:fs';
import path from 'node:path';
import { validateRoster } from '../../../scripts/note_map/validate.mjs';

export interface NoteMapArticle {
  id: string;
  url: string;
  title: string;
  publishedOn: string;
  paid: boolean | null;
  price: number | null;
  state: 'placed' | 'new';
  branch: string | null;
  unit: string | null;
  label: string | null;
  series: string | null;
  from: string | null;
  fork: string | null;
  articleId: string | null;
  thumb: string | null;
}

export interface NoteMapRoster {
  schemaVersion: 1;
  asOf: string;
  generatedAt: string;
  branches: Array<Record<string, unknown> & { id: string }>;
  units: Array<Record<string, unknown> & { id: string; branch: string }>;
  articles: NoteMapArticle[];
  others: Array<Record<string, unknown> & { id: string }>;
}

export interface NoteMapSettings {
  dataFile: string;
}

export function loadNoteMapFile(filePath: string): NoteMapRoster | null {
  let text: string;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`note_map を読み込めません: ${(e as Error).message}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error(`note_map が壊れています（json_unreadable）: ${(e as Error).message}`);
  }
  const result = validateRoster(parsed);
  if (!result.ok) throw new Error(`note_map が検査に外れました（${result.reason}）: ${result.message}`);
  return parsed as NoteMapRoster;
}

// NOTE_MAP_DATA_FILE は確かめ用。本番には設定しない
export function resolveNoteMapSettings(env: Record<string, string | undefined>): NoteMapSettings {
  return {
    dataFile: env.NOTE_MAP_DATA_FILE || path.join(process.cwd(), 'src', 'data', 'note_map_articles.json'),
  };
}
