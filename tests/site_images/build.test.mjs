// 参照先の無い写真の見張り：本物のビルドを1回回し、全ページが指している /_astro/ の写真が、出来上がりに実在するかを数える。遅い・重い層。
//   流し方: npx vitest run --project page-build tests/site_images（`npm run test:build` にも入っている）
// ・きっかけ（2026-12-14）：ロスフラワーの商品ページ2枚で写真が欠けたまま公開されていた。
//   商品ページは元の写真をそのまま読む。同じ中身の写真が別の場所で <Image> に使われると、Astro が組み立ての最後に元の写真を消す
// ・赤になったら：欠けた写真と中身が同じ写真を <Image> で使っているページで、keepOriginals（src/lib/images/keepOriginals.ts）に渡す
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ASTRO = path.join(ROOT, 'node_modules', 'astro', 'astro.js');

let work;
beforeAll(() => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'site-images-'));
});
afterAll(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

// 住所の終わりは引用符・空白・括弧・& のどれか（写真の一覧は &quot; で区切られて HTML に入るため & も終わりに数える）。共有用の画像（https://…/_astro/…）も拾う
const PHOTO_RE = /\/_astro\/[^"'\s)<>\\&,]+\.(?:jpe?g|png|webp|avif|gif|svg)/gi;

/** 出来上がりのフォルダの HTML・CSS・JS が指す写真を数え、実在しないものを「写真 ← ページ」で返す */
function checkPhotos(dir) {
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

describe('参照先の無い写真の見張り', () => {
  test('検査器そのもの：有る写真は数えるだけ、無い写真は「写真 ← ページ」で見つける（本文・写真の一覧・共有用の画像・CSS）', () => {
    const d = fs.mkdtempSync(path.join(work, 'scan-'));
    fs.mkdirSync(path.join(d, '_astro'));
    fs.mkdirSync(path.join(d, 'p'));
    fs.writeFileSync(path.join(d, '_astro', 'ok.AAA.jpg'), 'x');
    fs.writeFileSync(
      path.join(d, 'p', 'index.html'),
      '<meta content="https://farmeolica.com/_astro/share.BBB.jpg"><img src="/_astro/ok.AAA.jpg">' +
        '<astro-island props="{&quot;src&quot;:[0,&quot;/_astro/list.CCC.png&quot;]}"></astro-island>',
    );
    fs.writeFileSync(path.join(d, '_astro', 'a.css'), 'a{background:url(/_astro/bg.DDD.webp)}');
    expect(checkPhotos(d)).toEqual({
      pages: 1,
      refs: 4,
      missing: ['/_astro/bg.DDD.webp ← _astro/a.css', '/_astro/list.CCC.png ← p/index.html', '/_astro/share.BBB.jpg ← p/index.html'],
    });
  });

  test('本物のビルド：全ページの写真の参照先が実在する（欠け0枚）', () => {
    const outDir = path.join(work, 'dist');
    // 出荷予報はこの試しと関係が無いので、ファイル無しのプレビューの形に固定する
    const env = { ...process.env, FORECAST_PREVIEW: 'true', FORECAST_DATA_FILE: path.join(work, 'no_such_file.json') };
    const r = spawnSync(process.execPath, [ASTRO, 'build', '--outDir', outDir], { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(r.status, `${r.stdout ?? ''}\n${r.stderr ?? ''}`.slice(-2000)).toBe(0);
    const got = checkPhotos(outDir);
    // 数えた数が少なすぎるときは、数え方が壊れている（空の緑を防ぐ。2026-12-14 の実測は 76枚・1,305か所）
    expect(got.pages).toBeGreaterThan(50);
    expect(got.refs).toBeGreaterThan(800);
    expect(got.missing).toEqual([]);
  });
});
