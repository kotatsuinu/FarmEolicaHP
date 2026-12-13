import type { ImageMetadata } from 'astro';

/**
 * 元の写真ファイルを出来上がりに残す。
 *
 * Astro は <Image> だけで使う写真の元ファイルを、組み立ての最後に消す（どこかで .src を読んだ写真は残す）。
 * 中身が同じ写真は出来上がりで1つにまとめられるので、商品ページ（products/[...slug].astro）が元のまま読む写真と
 * 同じ中身の写真を別の場所で <Image> に使うと、商品ページの写真まで消える。
 * そのような写真を <Image> で使うページで、ここに渡す（.src を読むことが「残す」印になる）。
 * 見張り：tests/site_images/build.test.mjs
 */
export function keepOriginals(...images: ImageMetadata[]): string[] {
  return images.map((image) => image.src);
}
