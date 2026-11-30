// check:en ― 英語が古いままのページ・辞書に無い商品・英語が無い仕組み を一覧にする道具（英語版 段3-C）。
// build の流れには入れない。一覧を出すだけで、終了コードは常に 0。
//
// 構成：テストできる関数（checkEnSync・formatReport）と、本物の設定を読んで呼ぶ入口（main）。
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const git = (root, args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** ファイルの最後のコミット（無ければ null） */
function lastCommit(root, file) {
  const out = git(root, ['log', '-1', '--format=%H %ct', '--', file]);
  if (!out) return null;
  const [hash, time] = out.split(' ');
  return { hash, time: Number(time) };
}

/** まだコミットしていない変更（作業中の変更・未追跡）があるか */
const isDirty = (root, file) => git(root, ['status', '--porcelain', '--', file]) !== '';

const isAncestor = (root, a, b) => {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', a, b], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

/** 日本語の方が後で直されていて、英語が古いままか。理由の文字列か null を返す */
function staleReason(root, { ja, en }) {
  if (!existsSync(join(root, en))) return '英語のファイルが無い';
  const jaDirty = isDirty(root, ja);
  const enDirty = isDirty(root, en);
  if (jaDirty || enDirty) return jaDirty && !enDirty ? '日本語だけ作業中の変更がある' : null;
  const j = lastCommit(root, ja);
  const e = lastCommit(root, en);
  if (!j) return null;
  if (!e) return '英語のファイルがコミットされていない';
  if (j.hash === e.hash) return null;
  if (isAncestor(root, e.hash, j.hash)) return j.time - e.time < 86400 ? null : '日本語の方が後のコミット';
  if (isAncestor(root, j.hash, e.hash)) return null;
  return j.time > e.time ? '日本語の方が後のコミット（時刻で比較）' : null;
}

/**
 * @param {object} a
 * @param {string} a.root                 git リポジトリの根
 * @param {{ja:string,en:string}[]|string[][]} a.filePairs  [日本語ファイル, 英語ファイル]（根からの相対）
 * @param {string[]} a.productSlugs       商品フォルダの slug（カテゴリ/商品フォルダ）
 * @param {Record<string,string>} a.productNames  slug → 日本語名
 * @param {string[]} a.dictionaryKeys     英語名の辞書のキー
 * @param {string[]} a.systemKeys         仕組み（agri）の key
 * @param {string[]} a.systemEnKeys       英語のデータにある仕組みの key
 */
export function checkEnSync({ root, filePairs, productSlugs, productNames, dictionaryKeys, systemKeys, systemEnKeys }) {
  const stale = [];
  for (const p of filePairs) {
    const pair = Array.isArray(p) ? { ja: p[0], en: p[1] } : p;
    const reason = staleReason(root, pair);
    if (reason) stale.push({ ja: pair.ja, en: pair.en, reason });
  }
  const dict = new Set(dictionaryKeys);
  const missingProducts = productSlugs
    .filter((s) => !dict.has(s))
    .map((s) => (productNames[s] ? `${s}（${productNames[s]}）` : s));
  const have = new Set(systemEnKeys);
  const missingSystems = systemKeys.filter((k) => !have.has(k));
  return { stale, missingProducts, missingSystems };
}

export function formatReport({ stale, missingProducts, missingSystems }) {
  const lines = [];
  lines.push(`■ 英語が古いままのページ（${stale.length}件）`);
  for (const s of stale) lines.push(`  - ${s.en}  ← ${s.ja}（${s.reason}）`);
  lines.push(`■ 辞書に無い商品（${missingProducts.length}件）`);
  for (const m of missingProducts) lines.push(`  - ${m}`);
  lines.push(`■ 英語が無い仕組み（${missingSystems.length}件）`);
  for (const k of missingSystems) lines.push(`  - ${k}`);
  return lines.join('\n');
}

// ── 本物の設定を読む入口 ──────────────────────────────────────────

/** 部品・データの組（ページ以外） */
const EXTRA_FILE_PAIRS = [
  ['src/components/ContactForm.tsx', 'src/components/ContactFormEn.tsx'],
  ['src/components/research/DemoModal.tsx', 'src/components/research/DemoModalEn.tsx'],
  ['src/config/research-apps.ts', 'src/pages/en/products/research.astro'],
  ['src/data/works-systems.ts', 'src/data/worksSystemsEn.ts'],
];

const frontmatterName = (text) => {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const n = m && m[1].match(/^name:\s*(?:"([^"]*)"|'([^']*)'|(.+?))\s*$/m);
  return n ? (n[1] ?? n[2] ?? n[3]) : '';
};

export async function main(root) {
  const importTs = (rel) => import(pathToFileURL(join(root, rel)).href);
  const { I18N_PAGE_FILES } = await importTs('src/config/i18n-pairs.ts');
  const { PRODUCTS_EN } = await importTs('src/data/productsEn.ts');
  const { worksSystems } = await importTs('src/data/works-systems.ts');
  let systemEnKeys = [];
  if (existsSync(join(root, 'src/data/worksSystemsEn.ts'))) {
    const mod = await importTs('src/data/worksSystemsEn.ts');
    const en = mod.worksSystemsEn ?? mod.WORKS_SYSTEMS_EN ?? mod.default ?? {};
    systemEnKeys = Array.isArray(en) ? en.map((x) => x.key) : Object.keys(en);
  }

  const productsDir = join(root, 'src/content/products');
  const productSlugs = [];
  const productNames = {};
  for (const cat of readdirSync(productsDir, { withFileTypes: true })) {
    if (!cat.isDirectory() || cat.name.startsWith('_')) continue;
    for (const dir of readdirSync(join(productsDir, cat.name), { withFileTypes: true })) {
      if (!dir.isDirectory() || dir.name === '_template') continue;
      const md = join(productsDir, cat.name, dir.name, 'index.md');
      if (!existsSync(md)) continue;
      const slug = `${cat.name}/${dir.name}`;
      productSlugs.push(slug);
      productNames[slug] = frontmatterName(readFileSync(md, 'utf8'));
    }
  }

  const agri = worksSystems.find((c) => c.id === 'agri');
  const result = checkEnSync({
    root,
    filePairs: [...I18N_PAGE_FILES.map((p) => (Array.isArray(p) ? p : [p.ja, p.en])), ...EXTRA_FILE_PAIRS],
    productSlugs,
    productNames,
    dictionaryKeys: Object.keys(PRODUCTS_EN),
    systemKeys: (agri?.items ?? []).map((i) => i.key),
    systemEnKeys,
  });
  console.log(formatReport(result));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(resolve(dirname(fileURLToPath(import.meta.url)), '..')).catch((e) => {
    console.error(e);
  });
}
