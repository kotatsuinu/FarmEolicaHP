// キャンドル掲載の本物のビルドの試し（段4）が使う「作業用コピー」の道具。
// ・一時フォルダに src・public・設定を写し、node_modules は junction でつなぐ（本物を巻き込まない）
// ・見本の記録（番号の頭 Tst）は写しの中にだけ書く。リポジトリの中へ書こうとしたら例外で止める
// ・Astro 5 の作業用の保存先（既定 node_modules/.astro）は junction 越しに本物へ書き込んでしまうので、
//   設定ファイルを1枚かぶせて cacheDir と vite.cacheDir を写しの中へ向ける
// ・置き場はまず os.tmpdir()。ドライブが違う（C: と D:）ことでビルドがこける場合だけ
//   環境変数 CANDLE_BUILD_TMP でリポジトリの隣の一時フォルダに変える（まだこけていないので既定のまま）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// ---------------------------------------------------------------- 見本（取り決め candle_stage4_contract.md の表をそのまま写した）

export const SAMPLE_SERIES = [
  { id: 'tst-a', name: '試験', yomi: 'しけん', head: 'Tst', desc: '試験用の説明（赤）', order: 1, rep: true },
  { id: 'tst-b', name: '試験二', yomi: 'しけんに', head: 'Tst', desc: '試験用の説明（紫とピンク）', order: 2, rep: false },
  { id: 'tst-c', name: '試験三', yomi: 'しけんさん', head: 'Tst', desc: '試験用の説明（黄）', order: 3, rep: false },
];

const LT = (no, series, colors, state) => ({ no, series, form: 'LT', size: '大', colors, kind: 'single', state });
// 大きさの無い形は size を書かない（設計書3章。本番の記録と同じ書き方）
const MN = (no, series, colors, state) => ({ no, series, form: 'MN', colors, kind: 'batch', state });

export const SAMPLE_RECORDS = [
  LT('Tst-LT-001', 'tst-a', ['red'], 'available'),
  LT('Tst-LT-002', 'tst-a', ['red'], 'available'),
  LT('Tst-LT-003', 'tst-a', ['red'], 'sold'),
  MN('Tst-MN-001', 'tst-a', ['red'], 'ok'),
  LT('Tst-LT-004', 'tst-b', ['purple'], 'available'),
  LT('Tst-LT-005', 'tst-b', ['pink'], 'available'),
  MN('Tst-MN-002', 'tst-b', ['purple', 'pink'], 'few'),
  LT('Tst-LT-006', 'tst-c', ['yellow'], 'available'),
  LT('Tst-LT-007', 'tst-c', ['yellow'], 'sold'),
  MN('Tst-MN-003', 'tst-c', ['yellow'], 'none'),
];

/** 値段の表（写しの candlePrices.json に書く）。LT 大＝2,222円・MN＝1,100円 */
export const SAMPLE_PRICES = [
  { form: 'LT', size: '大', yen: 2222, name: 'ランタン（大）', status: 'available' },
  { form: 'MN', size: '', yen: 1100, name: 'ミニキャンドル', status: 'available' },
];

// ---------------------------------------------------------------- 道具

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** 値は JSON で書く（JSON は YAML のうちなので frontmatter にそのまま入る） */
const y = (v) => JSON.stringify(v);

/** 1枚ずつ色が違うダミー写真。同じ画像だとまとめられて枚数の欠けが見えなくなる */
async function dummyPhoto(n) {
  const r = (n * 37 + 11) % 256;
  const g = (n * 91 + 50) % 256;
  const b = (n * 53 + 120) % 256;
  return sharp({ create: { width: 64, height: 48, channels: 3, background: { r, g, b } } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

function listImages(dir) {
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort()
    .map((f) => path.join(dir, f));
}

/** プロセスの環境から、vitest が足した設定を外した素の環境を作る */
export function cleanBuildEnv(extra = {}) {
  const env = { ...process.env };
  delete env.NODE_ENV;
  for (const k of Object.keys(env)) {
    if (k.startsWith('VITEST') || k === 'TEST' || k === 'MODE' || k === 'PROD' || k === 'DEV' || k === 'SSR' || k === 'BASE_URL') delete env[k];
  }
  // 出荷予報などの切り替えは既に有る試し（page-build）と同じく外す。色は付けない
  delete env.FORECAST_PREVIEW;
  delete env.FORECAST_DATA_FILE;
  delete env.MEMBERSHIP_PUBLISHED;
  env.NO_COLOR = '1';
  env.FORCE_COLOR = '0';
  return { ...env, ...extra };
}

export function walkFiles(dir) {
  const out = [];
  const rec = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) rec(p);
      else out.push(p);
    }
  };
  if (fs.existsSync(dir)) rec(dir);
  return out;
}

/**
 * 作業用コピーを作る。
 * opts.photoDir : 渡すと、ダミーの代わりにそのフォルダの画像（名前順・足りなければ繰り返し）を使う（見た目の確認用）
 */
export function createWorkCopy(opts = {}) {
  const base = process.env.CANDLE_BUILD_TMP || opts.tmpBase || os.tmpdir();
  const dir = fs.mkdtempSync(path.join(base, 'candle-build-'));
  const real = fs.realpathSync(dir);
  const repoReal = fs.realpathSync(REPO_ROOT);
  if (real === repoReal || real.startsWith(repoReal + path.sep)) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(`作業用コピーの場所がリポジトリの中です: ${real}`);
  }
  const nodeModulesLink = path.join(dir, 'node_modules');
  const cacheRoot = path.join(dir, '.work-cache');
  const astroCache = path.join(cacheRoot, 'astro');

  /** 書き込み先の歯止め：写しの中だけ・リポジトリの中や junction の先（node_modules）は不可 */
  function assertWritable(p) {
    const r = path.resolve(p);
    if (!r.startsWith(dir + path.sep)) throw new Error(`作業用コピーの外へ書こうとしました: ${r}`);
    if (r.startsWith(repoReal + path.sep) || r.startsWith(path.resolve(REPO_ROOT) + path.sep)) throw new Error(`リポジトリの中へ書こうとしました: ${r}`);
    if (r === nodeModulesLink || r.startsWith(nodeModulesLink + path.sep)) throw new Error(`node_modules の中へ書こうとしました: ${r}`);
    return r;
  }
  const put = (p, data) => {
    const r = assertWritable(p);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, data);
  };

  // 写し：src と public と設定。node_modules は junction
  for (const name of ['src', 'public']) {
    fs.cpSync(path.join(REPO_ROOT, name), path.join(dir, name), { recursive: true });
  }
  for (const name of ['astro.config.mjs', 'tailwind.config.mjs', 'package.json']) {
    fs.copyFileSync(path.join(REPO_ROOT, name), path.join(dir, name));
  }
  fs.symlinkSync(path.join(REPO_ROOT, 'node_modules'), nodeModulesLink, 'junction');
  // 元の設定を読み込み、作業用の保存先だけ写しの中へ向ける
  put(
    path.join(dir, 'astro.work.config.mjs'),
    [
      "import base from './astro.config.mjs';",
      "import { fileURLToPath } from 'node:url';",
      "const astroCache = fileURLToPath(new URL('./.work-cache/astro/', import.meta.url));",
      "const viteCache = fileURLToPath(new URL('./.work-cache/vite/', import.meta.url));",
      'export default { ...base, cacheDir: astroCache, vite: { ...(base.vite ?? {}), cacheDir: viteCache } };',
      '',
    ].join('\n'),
  );


  let photoSeq = 0;
  const photoFiles = opts.photoDir ? listImages(opts.photoDir) : null;
  if (opts.photoDir && photoFiles.length === 0) throw new Error(`写真のフォルダに画像がありません: ${opts.photoDir}`);
  const writtenPhotoFiles = []; // 書いたダミー写真の一覧（色の違いの確認用）

  async function nextPhoto(destDir, name) {
    const dest = path.join(destDir, name);
    if (photoFiles) {
      const src = photoFiles[photoSeq++ % photoFiles.length];
      const ext = path.extname(src).toLowerCase();
      const d2 = dest.replace(/\.jpg$/, ext);
      put(d2, fs.readFileSync(src));
      writtenPhotoFiles.push(d2);
      return path.basename(d2);
    }
    put(dest, await dummyPhoto(photoSeq++));
    writtenPhotoFiles.push(dest);
    return name;
  }

  const contentDirs = () => [path.join(dir, 'src', 'content', 'candles'), path.join(dir, 'src', 'content', 'candle-series')];

  function clearRecords() {
    for (const d of contentDirs()) {
      assertWritable(d);
      fs.rmSync(d, { recursive: true, force: true });
    }
    writtenPhotoFiles.length = 0;
    photoSeq = 0;
  }

  /**
   * 見本の記録を写しに書き直す（前の分は消す）。
   * records   : 記録の配列。各行に photoCount（既定3）を足すと写真の枚数を変えられる
   * series    : シリーズの配列
   * prices    : 値段の表（candlePrices.json）
   * ledger    : 台帳に書く番号（既定は records の番号すべて）
   */
  async function writeRecords({ records = SAMPLE_RECORDS, series = SAMPLE_SERIES, prices = SAMPLE_PRICES, ledger } = {}) {
    clearRecords();
    for (const s of series) {
      const sd = path.join(dir, 'src', 'content', 'candle-series', s.id);
      const cover = await nextPhoto(sd, 'cover.jpg');
      const fm = [
        '---',
        `name: ${y(s.name)}`,
        `yomi: ${y(s.yomi)}`,
        `head: ${y(s.head)}`,
        `desc: ${y(s.desc)}`,
        ...(s.order !== undefined ? [`order: ${s.order}`] : []),
        `rep: ${s.rep ? 'true' : 'false'}`,
        `cover: ${y('./' + cover)}`,
        '---',
        '',
        '',
      ].join('\n');
      put(path.join(sd, 'index.md'), fm);
    }
    for (const r of records) {
      const rd = path.join(dir, 'src', 'content', 'candles', r.no);
      const n = r.photoCount ?? 3;
      const names = [];
      for (let i = 1; i <= n; i++) names.push('./' + (await nextPhoto(rd, `p${i}.jpg`)));
      const fm = [
        '---',
        `no: ${y(r.no)}`,
        `series: ${y(r.series)}`,
        `form: ${y(r.form)}`,
        ...(r.size !== undefined ? [`size: ${y(r.size)}`] : []),
        `colors: ${y(r.colors)}`,
        `kind: ${y(r.kind)}`,
        `state: ${y(r.state)}`,
        `photos: ${y(names)}`,
        ...(r.alt !== undefined ? [`alt: ${y(r.alt)}`] : []),
        ...(r.order !== undefined ? [`order: ${r.order}`] : []),
        '---',
        '',
        '',
      ].join('\n');
      put(path.join(rd, 'index.md'), fm);
    }
    const ledgerNos = ledger ?? records.map((r) => r.no);
    put(path.join(dir, 'src', 'data', 'candleNumbers.json'), JSON.stringify(ledgerNos.map((no) => ({ no })), null, 2) + '\n');
    put(path.join(dir, 'src', 'data', 'candlePrices.json'), JSON.stringify(prices, null, 2) + '\n');
  }

  /** 本物のビルド。出力フォルダは毎回空から。データの控えは毎回消し、画像の控えは使い回す */
  function build({ name = 'out', env = {} } = {}) {
    const outDir = assertWritable(path.join(dir, 'dist-' + name));
    fs.rmSync(outDir, { recursive: true, force: true });
    // データの控え（data-store.json など）を消す。画像の控え（assets）だけ残す
    if (fs.existsSync(astroCache)) {
      for (const e of fs.readdirSync(astroCache)) {
        if (e === 'assets') continue;
        fs.rmSync(path.join(astroCache, e), { recursive: true, force: true });
      }
    }
    fs.rmSync(assertWritable(path.join(dir, '.astro')), { recursive: true, force: true });
    const astroJs = path.join(repoReal, 'node_modules', 'astro', 'astro.js');
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [astroJs, 'build', '--config', 'astro.work.config.mjs', '--outDir', outDir], {
      cwd: dir,
      env: cleanBuildEnv(env),
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    return { status: r.status, output: `${r.stdout ?? ''}\n${r.stderr ?? ''}`, outDir, ms: Date.now() - t0 };
  }

  /** 後片付け：先に junction を単独で外してからフォルダを消す。外せなかったら消さずに例外 */
  function cleanup() {
    let st = null;
    try {
      st = fs.lstatSync(nodeModulesLink);
    } catch {
      st = null;
    }
    if (st) {
      try {
        fs.unlinkSync(nodeModulesLink);
      } catch {
        fs.rmdirSync(nodeModulesLink);
      }
      let still = true;
      try {
        fs.lstatSync(nodeModulesLink);
      } catch {
        still = false;
      }
      if (still) throw new Error(`junction を外せなかったので、フォルダは消さずに残しました: ${dir}`);
    }
    // 本物の node_modules が無事か
    if (!fs.existsSync(path.join(REPO_ROOT, 'node_modules', 'astro', 'astro.js'))) {
      throw new Error('本物の node_modules が見つかりません（巻き込みの疑い）');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }

  return { dir, writeRecords, build, cleanup, photoFiles: () => [...writtenPhotoFiles] };
}
