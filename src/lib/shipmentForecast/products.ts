import type { CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import type { VarietyPhotoTable } from './varietyPhotos';

export type ForecastProduct = Pick<CollectionEntry<'products'>, 'slug' | 'data'>;
export interface ForecastPhoto {
  image: ImageMetadata | string;
  alt: string;
  label: '今作の花' | '過去の栽培';
}
export function findPhoto(_a: unknown, _b: ForecastProduct[], _c: VarietyPhotoTable): ForecastPhoto | null {
  return null;
}
