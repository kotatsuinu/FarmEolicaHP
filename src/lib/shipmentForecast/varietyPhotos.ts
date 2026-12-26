import type { NameTable } from './names';

export interface VarietyPhoto {
  src: string;
  alt: string;
}
export interface VarietyPhotoTable {
  crops: Record<string, { varieties: Record<string, VarietyPhoto> }>;
}
export function findVarietyPhotoProblems(_raw: unknown, _names: NameTable, _publicDir: string): string[] {
  return [];
}
export function loadVarietyPhotos(raw: unknown, _names: NameTable, _publicDir: string): VarietyPhotoTable {
  return raw as VarietyPhotoTable;
}
