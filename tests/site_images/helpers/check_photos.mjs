// 参照先の無い写真を数える道具（site-images と、知識の木の本物の組み立て note-map-build が使う）
import fs from 'node:fs';
import path from 'node:path';

// 住所の終わりは引用符・空白・括弧・& のどれか（写真の一覧は &quot; で区切られて HTML に入るため & も終わりに数える）。共有用の画像（https://…/_astro/…）も拾う
const PHOTO_RE = /\/_astro\/[^"'\s)<>\\&,]+\.(?:jpe?g|png|webp|avif|gif|svg)/gi;

/** 出来上がりのフォルダの HTML・CSS・JS が指す写真を数え、実在しないものを「写真 ← ページ」で返す */
export function checkPhotos(dir) {
  const files = fs.readdirSync(dir, { recursive: true }).map((f) => f.split(path.sep).join('/'));
  const onDisk = new Set(files);
  const missing = new Set();
  let refs = 0;
  let pages = 0;
  for (const f of files) {
    if (!/\.(?:html|css|js)$/.test(f)) continue;
    if (f.endsWith('.html')) pages++;
    for (const [u] of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(PHOTO_RE)) {
      refs++;
      if (!onDisk.has(decodeURIComponent(u.slice(1)))) missing.add(`${u} ← ${f}`);
    }
  }
  return { pages, refs, missing: [...missing].sort() };
}
