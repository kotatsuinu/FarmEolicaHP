// 英語版 段3-C：T-8 check:en（英語が古いままのページ・辞書に無い商品・英語が無い仕組み を拾う道具）
// 速い単体。一時の git リポジトリを OS の一時フォルダに作り、コミットの時刻を手で決めて合成の組を作る。
// 期待値はすべてここに手で書いたもの（実装の設定・関数を期待値にしない）。
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEnSync } from '../../scripts/check-en-sync.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

let root;
const git = (args, date) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) },
  });
const put = (rel, text) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const commit = (files, date, msg) => {
  git(['add', '--', ...files]);
  git(['commit', '-m', msg], date);
};

// 合成の組（日本語ファイル → 英語ファイル）
const P = (n) => ({ ja: `ja/p${n}.txt`, en: `en/p${n}.txt` });
const pairs = [1, 2, 3, 4, 5, 6, 7].map(P);

let result;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'check-en-'));
  git(['init', '-q']);
  // p1：日本語 10:00 → 英語 11:00（別のコミット）
  put('ja/p1.txt', 'j1');
  commit(['ja/p1.txt'], '2026-01-10T10:00:00+09:00', 'p1 ja');
  put('en/p1.txt', 'e1');
  commit(['en/p1.txt'], '2026-01-10T11:00:00+09:00', 'p1 en');
  // p2：英語 10:00 → 日本語 同じ日の 10:05
  put('en/p2.txt', 'e2');
  commit(['en/p2.txt'], '2026-01-11T10:00:00+09:00', 'p2 en');
  put('ja/p2.txt', 'j2');
  commit(['ja/p2.txt'], '2026-01-11T10:05:00+09:00', 'p2 ja');
  // p3：同じコミットで両方
  put('ja/p3.txt', 'j3');
  put('en/p3.txt', 'e3');
  commit(['ja/p3.txt', 'en/p3.txt'], '2026-01-12T10:00:00+09:00', 'p3 both');
  // p4：英語のファイルが無い
  put('ja/p4.txt', 'j4');
  commit(['ja/p4.txt'], '2026-01-13T10:00:00+09:00', 'p4 ja');
  // p5・p6：両方コミット済み（同じコミット）
  put('ja/p5.txt', 'j5');
  put('en/p5.txt', 'e5');
  put('ja/p6.txt', 'j6');
  put('en/p6.txt', 'e6');
  commit(['ja/p5.txt', 'en/p5.txt', 'ja/p6.txt', 'en/p6.txt'], '2026-01-14T10:00:00+09:00', 'p5 p6 both');
  // p7：日本語 前日 → 英語 翌日
  put('ja/p7.txt', 'j7');
  commit(['ja/p7.txt'], '2026-01-15T10:00:00+09:00', 'p7 ja');
  put('en/p7.txt', 'e7');
  commit(['en/p7.txt'], '2026-01-17T10:00:00+09:00', 'p7 en');
  // 作業中の変更：p5 は日本語だけ、p6 は両方
  writeFileSync(join(root, 'ja/p5.txt'), 'j5 edited');
  writeFileSync(join(root, 'ja/p6.txt'), 'j6 edited');
  writeFileSync(join(root, 'en/p6.txt'), 'e6 edited');

  result = checkEnSync({
    root,
    filePairs: pairs,
    productSlugs: ['a/01_x', 'a/02_y'],
    productNames: { 'a/01_x': '日本語X', 'a/02_y': '日本語Y' },
    dictionaryKeys: ['a/01_x', 'z/99_extra'],
    systemKeys: ['k1', 'k2'],
    systemEnKeys: ['k1'],
  });
});

afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe('T-8 古いままの組の判定（一時の git リポジトリ）', () => {
  const staleEn = () => result.stale.map((s) => s.en).sort();

  test('出すのはちょうど p2・p4・p5 の3組（件数もちょうどで見る）', () => {
    expect(staleEn()).toEqual(['en/p2.txt', 'en/p4.txt', 'en/p5.txt']);
  });
  test('p1：日本語が先・英語が後（別のコミット）は出さない', () => {
    expect(staleEn()).not.toContain('en/p1.txt');
  });
  test('p2：同じ日でも日本語の方が後なら出す', () => {
    expect(result.stale.find((s) => s.en === 'en/p2.txt')).toBeTruthy();
  });
  test('p3：同じコミットなら出さない', () => {
    expect(staleEn()).not.toContain('en/p3.txt');
  });
  test('p4：英語のファイルが無ければ出す', () => {
    expect(result.stale.find((s) => s.en === 'en/p4.txt')).toBeTruthy();
  });
  test('p5：日本語だけ作業中の変更があれば出す', () => {
    expect(result.stale.find((s) => s.en === 'en/p5.txt')).toBeTruthy();
  });
  test('p6：両方に作業中の変更があれば出さない', () => {
    expect(staleEn()).not.toContain('en/p6.txt');
  });
  test('p7：日本語が前日・英語が翌日なら出さない', () => {
    expect(staleEn()).not.toContain('en/p7.txt');
  });
  test('出した組は日本語側のファイル名も持つ', () => {
    expect(result.stale.map((s) => s.ja).sort()).toEqual(['ja/p2.txt', 'ja/p4.txt', 'ja/p5.txt']);
  });
});

describe('T-8 辞書に無い商品・英語が無い仕組み', () => {
  test('辞書に無い商品はちょうど a/02_y の1件（日本語名つき）・辞書の余りは出ない', () => {
    expect(result.missingProducts).toEqual(['a/02_y（日本語Y）']);
    expect(result.missingProducts.join('\n')).not.toContain('z/99_extra');
  });
  test('英語が無い仕組みはちょうど k2 の1件', () => {
    expect(result.missingSystems).toEqual(['k2']);
  });
  test('英語のデータが全く無いとき、仕組みは全 key が出る', () => {
    const r = checkEnSync({
      root,
      filePairs: [],
      productSlugs: [],
      productNames: {},
      dictionaryKeys: [],
      systemKeys: ['k1', 'k2'],
      systemEnKeys: [],
    });
    expect(r.missingSystems).toEqual(['k1', 'k2']);
  });
});

describe('T-8 入口（本物のリポジトリ）', () => {
  test('npm run check:en の中身：package.json に check:en があり、build・test・test:build には入っていない', () => {
    const scripts = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')).scripts;
    expect(scripts['check:en']).toBe('node scripts/check-en-sync.mjs');
    for (const k of ['build', 'test', 'test:build']) expect(scripts[k]).not.toContain('check:en');
  });

  test('ページのファイルの組 I18N_PAGE_FILES は手書きの12組と同じで、ファイルが実在する', async () => {
    const { I18N_PAGE_FILES } = await import('../../src/config/i18n-pairs.ts');
    const expected = [
      ['src/pages/index.astro', 'src/pages/en/index.astro'],
      ['src/pages/about.astro', 'src/pages/en/about.astro'],
      ['src/pages/products/index.astro', 'src/pages/en/products/index.astro'],
      ['src/pages/products/bouquet.astro', 'src/pages/en/products/bouquet.astro'],
      ['src/pages/products/imperfect.astro', 'src/pages/en/products/imperfect.astro'],
      ['src/pages/products/dry-flower.astro', 'src/pages/en/products/dry-flower.astro'],
      ['src/pages/products/market.astro', 'src/pages/en/products/market.astro'],
      ['src/pages/products/loss-flower.astro', 'src/pages/en/products/loss-flower.astro'],
      ['src/pages/products/research.astro', 'src/pages/en/products/research.astro'],
      ['src/pages/loss-flower.astro', 'src/pages/en/loss-flower.astro'],
      ['src/pages/faq.astro', 'src/pages/en/faq.astro'],
      ['src/pages/contact.astro', 'src/pages/en/contact.astro'],
    ];
    const norm = (list) => list.map((p) => (Array.isArray(p) ? p : [p.ja, p.en]));
    expect(norm(I18N_PAGE_FILES)).toEqual(expected);
    for (const [ja, en] of expected) {
      expect(existsSync(join(REPO, ja)), ja).toBe(true);
      expect(existsSync(join(REPO, en)), en).toBe(true);
    }
  });

  test('node scripts/check-en-sync.mjs は終了コード0で、3つの見出しを出す', () => {
    const r = spawnSync(process.execPath, ['scripts/check-en-sync.mjs'], { cwd: REPO, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('英語が古いままのページ');
    expect(r.stdout).toContain('辞書に無い商品');
    expect(r.stdout).toContain('英語が無い仕組み');
  });
});
