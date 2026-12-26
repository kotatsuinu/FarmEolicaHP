// 出荷予報：園主が品種ごとに選んだ過去の写真の表（src/data/shipment_forecast_variety_photos.json・手で管理）の検査。
// 別の品種の写真を出さないために、書き間違い・使い回し・無いファイルはビルドを止める
import fs from 'node:fs';
import path from 'node:path';
import { colorRank, splitVarietyName, squash, type NameTable } from './names';

export interface VarietyPhoto {
  src: string;
  alt: string;
}
export interface VarietyPhotoTable {
  crops: Record<string, { varieties: Record<string, VarietyPhoto> }>;
}

const FILE = 'shipment_forecast_variety_photos.json';
const PHOTO_DIR = '/images/forecast/';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function isNamed(crop: string, variety: string, names: NameTable): boolean {
  const { series, color } = splitVarietyName(crop, variety, names);
  return colorRank(crop, series, color, names) !== Number.MAX_SAFE_INTEGER;
}

/** 大文字小文字まで同じファイルがあるか（Windows は区別しないが、本番は区別して写真が出なくなる） */
function fileExists(src: string, publicDir: string): boolean {
  const file = path.join(publicDir, src);
  return fs.existsSync(file) && fs.readdirSync(path.dirname(file)).includes(path.basename(file));
}

function photoProblem(entry: unknown, publicDir: string): string | null {
  if (!isObj(entry) || typeof entry.src !== 'string') return '写真の場所が無い';
  if (!entry.src.startsWith(PHOTO_DIR) || path.posix.normalize(entry.src) !== entry.src) return `置き場の外 ${entry.src}`;
  if (!fileExists(entry.src, publicDir)) return `ファイルが無い ${entry.src}`;
  if (typeof entry.alt !== 'string' || entry.alt.trim() === '') return '説明が無い';
  return null;
}

export function findVarietyPhotoProblems(raw: unknown, names: NameTable, publicDir: string): string[] {
  if (!isObj(raw) || !isObj(raw.crops)) return ['crops が無い'];
  const bad: string[] = [];
  const usedBy = new Map<string, string>();
  for (const [crop, entry] of Object.entries(raw.crops)) {
    if (!isObj(entry) || !isObj(entry.varieties) || Object.keys(entry).length > 1) {
      bad.push(`${crop}: varieties だけを書く`);
      continue;
    }
    const seen = new Set<string>();
    for (const [variety, photo] of Object.entries(entry.varieties)) {
      const where = `${crop} ${variety}`;
      if (!isNamed(crop, variety, names)) bad.push(`${where}: 名前の表に無い品種`);
      if (seen.has(squash(variety))) bad.push(`${where}: 同じ品種が2つある`);
      seen.add(squash(variety));
      const problem = photoProblem(photo, publicDir);
      if (problem !== null) {
        bad.push(`${where}: ${problem}`);
        continue;
      }
      const { src } = photo as VarietyPhoto;
      if (usedBy.has(src)) bad.push(`${where}: ${usedBy.get(src)} と同じ写真 ${src}`);
      usedBy.set(src, where);
    }
  }
  return bad;
}

export function loadVarietyPhotos(raw: unknown, names: NameTable, publicDir: string): VarietyPhotoTable {
  const bad = findVarietyPhotoProblems(raw, names, publicDir);
  if (bad.length > 0) throw new Error(`${FILE} に問題があります:\n${bad.join('\n')}`);
  return raw as VarietyPhotoTable;
}
