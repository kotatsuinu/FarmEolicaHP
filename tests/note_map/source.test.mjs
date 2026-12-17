// 知識の木 段2：正本（farm-eolica-docs）の取り方（あらすじ B9・B27 と、記録 ⓪ の「正本の取り方」）
// 偽の取得は GitHub の中身の API の本物の形（ファイルは本文がそのまま・thumbs の一覧は配列で1項目12個の項目）。
// URL と見出しが本物の形でなければ 404／401 になる偽なので、成功そのものが「正しい取り方をした」証拠になる
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';
import { NoteMapStop } from '../../scripts/note_map/errors.mjs';
import { fetchDocsSource, readSource, resolveSourceBaseDir } from '../../scripts/note_map/source.mjs';
import { validateStructure } from '../../scripts/note_map/validate.mjs';
import { fakePng, webp } from './helpers/bytes.mjs';
import { base } from './helpers/roster.mjs';
import { API_BASE, TOKEN, brokenBody, hangUntilAbort, listingItem, makeGithub, sourceTexts } from './helpers/source.mjs';
import { SR } from './helpers/sync_reasons.mjs';
import { cleanupTmp, mkTmp, tree } from './helpers/tmp.mjs';

afterAll(cleanupTmp);

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = sourceTexts(base());
const A = 'n111111111111';
const B = 'n222222222222';

async function fetchWith(gh, o = {}) {
  const baseDir = o.baseDir ?? (await mkTmp('srcbase'));
  return fetchDocsSource({ token: 'token' in o ? o.token : TOKEN, fetchImpl: gh, baseDir, timeoutMs: o.timeoutMs ?? 2000 });
}
async function reasonOf(target) {
  try {
    await (typeof target === 'function' ? target() : target);
  } catch (e) {
    expect(e).toBeInstanceOf(NoteMapStop);
    expect(String(e.message)).not.toContain(TOKEN); // 鍵を例外の文に出さない
    return e.reason;
  }
  return 'THROWN-NOTHING';
}
const plain = () => makeGithub({ files: { 'articles.json': T.articlesText, 'structure.json': T.structureText } });

describe('取れる（本物の形の偽で）', () => {
  test('articles.json・structure.json が本文のとおり書かれ、画像なしなら listedThumbIds は空・警告なし', async () => {
    const baseDir = await mkTmp('srcbase');
    const out = await fetchWith(plain(), { baseDir });
    expect(await fsp.readFile(path.join(out.dir, 'articles.json'), 'utf8')).toBe(T.articlesText);
    expect(await fsp.readFile(path.join(out.dir, 'structure.json'), 'utf8')).toBe(T.structureText);
    expect(out.listedThumbIds).toEqual([]);
    expect(out.warnings).toEqual({});
    const { articles, structure } = await readSource(out.dir);
    expect(articles).toHaveLength(35);
    expect(validateStructure(structure)).toEqual({ ok: true });
  });
  test('画像：一覧の名前から識別を決め、1枚ずつ取って thumbs/<識別>.webp に書く（バイトが同じ）', async () => {
    const a = webp(300);
    const b = webp(81920);
    const gh = makeGithub({ files: { 'articles.json': T.articlesText, 'structure.json': T.structureText }, thumbs: { [`${A}.webp`]: a, [`${B}.webp`]: b } });
    const out = await fetchWith(gh);
    expect([...out.listedThumbIds].sort()).toEqual([A, B]);
    expect(await fsp.readFile(path.join(out.dir, 'thumbs', `${A}.webp`))).toEqual(a);
    expect(await fsp.readFile(path.join(out.dir, 'thumbs', `${B}.webp`))).toEqual(b);
    expect(out.warnings).toEqual({});
  });
  test('リクエストが本物の形：アドレス・ref=main・Authorization Bearer・Accept（ファイルは raw・一覧は json）', async () => {
    const gh = makeGithub({ files: { 'articles.json': T.articlesText, 'structure.json': T.structureText }, thumbs: { [`${A}.webp`]: webp(100) } });
    await fetchWith(gh);
    const byUrl = Object.fromEntries(gh.calls.map((c) => [c.url, c]));
    expect(Object.keys(byUrl).sort()).toEqual(
      [`${API_BASE}/articles.json?ref=main`, `${API_BASE}/structure.json?ref=main`, `${API_BASE}/thumbs?ref=main`, `${API_BASE}/thumbs/${A}.webp?ref=main`].sort(),
    );
    for (const c of gh.calls) expect(c.auth).toBe(`Bearer ${TOKEN}`);
    expect(byUrl[`${API_BASE}/articles.json?ref=main`].accept).toBe('application/vnd.github.raw+json');
    expect(byUrl[`${API_BASE}/thumbs?ref=main`].accept).toBe('application/vnd.github+json');
    expect(byUrl[`${API_BASE}/thumbs/${A}.webp?ref=main`].accept).toBe('application/vnd.github.raw+json');
  });
  test('鍵が違えば取れない（偽が 401 を返す＝鍵を見出しに付けている証拠）', async () => {
    expect(await reasonOf(fetchWith(plain(), { token: 'wrong-key-000000000000000000000000000000' }))).toBe(SR.sourceFetch);
  });
});

describe('B9 取得の失敗はすべて止まる（articles.json・structure.json）', () => {
  const files = { 'articles.json': T.articlesText, 'structure.json': T.structureText };
  const only = (name, respond) => makeGithub({ files, rules: [{ when: (rel) => rel === name, respond }] });
  const res = (status, headers = {}) => () => new Response(JSON.stringify({ message: 'x' }), { status, headers });
  const FAILS = {
    '401': res(401),
    '403': res(403),
    '404': res(404),
    '429': res(429, { 'retry-after': '60' }),
    '500': res(500),
    'API 制限（403 で x-ratelimit-remaining: 0）': res(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' }),
    '通信の例外': () => {
      throw new TypeError('fetch failed');
    },
    '時間切れ': (init) => hangUntilAbort(init),
    '本文を読む途中の失敗': () => brokenBody(200),
  };
  for (const name of ['articles.json', 'structure.json']) {
    for (const [label, respond] of Object.entries(FAILS)) {
      test(`${name}：${label} → source_fetch_failed`, async () => {
        expect(await reasonOf(fetchWith(only(name, respond), { timeoutMs: 80 }))).toBe(SR.sourceFetch);
      });
    }
  }
  test('相方：同じ作りで失敗の規則を入れなければ取れる（失敗の入力が全部の取得を止めているのではない）', async () => {
    const out = await fetchWith(only('nothing.json', res(500)));
    expect(await fsp.readFile(path.join(out.dir, 'articles.json'), 'utf8')).toBe(T.articlesText);
  });
  test('thumbs の一覧：500・通信の例外は止まる（404 だけが「画像なし」）', async () => {
    for (const respond of [res(500), res(401), res(429), () => { throw new TypeError('fetch failed'); }]) {
      const gh = makeGithub({ files, rules: [{ when: (rel) => rel === 'thumbs', respond }] });
      expect(await reasonOf(fetchWith(gh))).toBe(SR.sourceFetch);
    }
  });
});

describe('鍵なし', () => {
  test('鍵が無い・空＝source_key_missing（取りに行かない）', async () => {
    for (const token of [undefined, '', null]) {
      const gh = plain();
      expect(await reasonOf(fetchWith(gh, { token }))).toBe(SR.keyMissing);
      expect(gh.calls).toHaveLength(0);
    }
  });
});

describe('thumbs の一覧', () => {
  const files = { 'articles.json': T.articlesText, 'structure.json': T.structureText };
  test('404＝画像なし（フォルダがまだ無い）。止めない・警告なし', async () => {
    const out = await fetchWith(makeGithub({ files, listingStatus: 404 }));
    expect(out.listedThumbIds).toEqual([]);
    expect(out.warnings).toEqual({});
    expect(await tree(path.join(out.dir, 'thumbs'))).toEqual({});
  });
  test('名前が n＋16進12桁.webp でない項目は数えて外す（thumb_name_invalid）。正しい名前は残る', async () => {
    const listing = [
      listingItem(`${A}.webp`, 100),
      listingItem('README.md', 10),
      listingItem('.gitkeep', 0),
      listingItem('N222222222222.webp', 100),
      listingItem('n2222.webp', 100),
      listingItem(`${B}.png`, 100),
    ];
    const gh = makeGithub({ files, thumbs: { [`${A}.webp`]: webp(100) }, listing });
    const out = await fetchWith(gh);
    expect(out.listedThumbIds).toEqual([A]);
    expect(out.warnings).toEqual({ thumb_name_invalid: 5 });
    expect(Object.keys(await tree(path.join(out.dir, 'thumbs')))).toEqual([`${A}.webp`]);
    expect(gh.calls.some((c) => /README|gitkeep|png/.test(c.url))).toBe(false); // 外した名前は取りに行かない
  });
  test('1枚の取得失敗（404・500・例外・途中切れ）：全体は止めず、その1枚は書かない。ほかの1枚は書く', async () => {
    for (const respond of [() => new Response('', { status: 404 }), () => new Response('', { status: 500 }), () => { throw new TypeError('fetch failed'); }, () => brokenBody(200)]) {
      const gh = makeGithub({
        files,
        thumbs: { [`${A}.webp`]: webp(100), [`${B}.webp`]: webp(200) },
        rules: [{ when: (rel) => rel === `thumbs/${A}.webp`, respond }],
      });
      const out = await fetchWith(gh);
      expect(Object.keys(await tree(path.join(out.dir, 'thumbs')))).toEqual([`${B}.webp`]);
      expect(out.listedThumbIds).toContain(A); // 一覧にはあった（組み立て側が thumb_fetch_failed として数える）
      expect(out.listedThumbIds).toContain(B);
      expect(out.warnings).toEqual({}); // 取得失敗の警告は組み立て側（syncThumbs）で数える＝二重に数えない
    }
  });
  test('取った長さが一覧の size と違う＝書かない（途中で切れた画像を画像として使わない）', async () => {
    const listing = [listingItem(`${A}.webp`, 500), listingItem(`${B}.webp`, 200)];
    const gh = makeGithub({ files, thumbs: { [`${A}.webp`]: webp(100), [`${B}.webp`]: webp(200) }, listing });
    const out = await fetchWith(gh);
    expect(Object.keys(await tree(path.join(out.dir, 'thumbs')))).toEqual([`${B}.webp`]);
  });
  test('取った画像の検査（大きさ・中身）はここでしない（組み立て側の仕事）：81,921 バイトも偽装 PNG もそのまま書く', async () => {
    const gh = makeGithub({ files, thumbs: { [`${A}.webp`]: webp(81921), [`${B}.webp`]: fakePng(100) } });
    const out = await fetchWith(gh);
    expect(Object.keys(await tree(path.join(out.dir, 'thumbs'))).sort()).toEqual([`${A}.webp`, `${B}.webp`]);
    expect(out.warnings).toEqual({});
  });
});

describe('B27 置き場所は作業フォルダの外', () => {
  test('resolveSourceBaseDir：RUNNER_TEMP が空でなければそれ・無い／空なら OS の一時フォルダ', () => {
    expect(resolveSourceBaseDir({ RUNNER_TEMP: '/home/runner/work/_temp' })).toBe('/home/runner/work/_temp');
    expect(resolveSourceBaseDir({})).toBe(os.tmpdir());
    expect(resolveSourceBaseDir({ RUNNER_TEMP: '' })).toBe(os.tmpdir());
  });
  test('取った先は baseDir の下の note_map_source-＋乱数のフォルダ・リポジトリの外・作業フォルダに何も増えない', async () => {
    const baseDir = await mkTmp('srcbase');
    const before = (await fsp.readdir(process.cwd())).sort();
    const out = await fetchWith(plain(), { baseDir });
    expect(path.dirname(out.dir)).toBe(baseDir);
    expect(path.basename(out.dir)).toMatch(/^note_map_source-.+/);
    // リポジトリの外＝相対パスが .. で始まる、またはドライブが違って絶対パスのまま（Windows の D: と C:）
    const outsideRepo = (p) => {
      const rel = path.relative(REPO_ROOT, p);
      return rel.startsWith('..') || path.isAbsolute(rel);
    };
    expect(outsideRepo(out.dir)).toBe(true);
    expect(outsideRepo(path.join(REPO_ROOT, 'src'))).toBe(false); // 相方：中のフォルダは「外」と判定しない
    expect((await fsp.readdir(process.cwd())).sort()).toEqual(before);
    const resolved = resolveSourceBaseDir({});
    expect(outsideRepo(resolved)).toBe(true); // 既定の置き場所もリポジトリの外
  });
  test('2回取ると別のフォルダ（前回の取得を上書きしない）', async () => {
    const baseDir = await mkTmp('srcbase');
    const a = await fetchWith(plain(), { baseDir });
    const b = await fetchWith(plain(), { baseDir });
    expect(a.dir).not.toBe(b.dir);
  });
});

describe('readSource（取った正本を読む）', () => {
  async function dirWith(files) {
    const d = await mkTmp('readsrc');
    for (const [n, t] of Object.entries(files)) await fsp.writeFile(path.join(d, n), t);
    return d;
  }
  const ok = { 'articles.json': T.articlesText, 'structure.json': T.structureText };
  test('正しい正本：記事35本・構造がそのまま読める', async () => {
    const { articles, structure } = await readSource(await dirWith(ok));
    expect(articles).toHaveLength(35);
    expect(articles[0]).toEqual(JSON.parse(T.articlesText)[0]);
    expect(Array.isArray(structure.branches) && Array.isArray(structure.units) && Array.isArray(structure.magazines)).toBe(true);
  });
  const INVALID = {
    'articles.json が無い': { 'structure.json': T.structureText },
    'structure.json が無い': { 'articles.json': T.articlesText },
    '両方無い': {},
    'articles.json が壊れた JSON': { ...ok, 'articles.json': '[{"id":' },
    'structure.json が壊れた JSON': { ...ok, 'structure.json': '{"branches":' },
    'articles.json が空のファイル': { ...ok, 'articles.json': '' },
    'articles が配列でない（オブジェクト）': { ...ok, 'articles.json': '{"articles":[]}' },
    'articles が配列でない（文字列）': { ...ok, 'articles.json': '"x"' },
    'structure がオブジェクトでない（配列）': { ...ok, 'structure.json': '[]' },
    'structure がオブジェクトでない（null）': { ...ok, 'structure.json': 'null' },
  };
  for (const [name, files] of Object.entries(INVALID)) {
    test(`${name} → source_invalid`, async () => {
      expect(await reasonOf(async () => readSource(await dirWith(files)))).toBe(SR.sourceInvalid);
    });
  }
  test('空配列 [] → source_empty（前回の有無に関わらず）', async () => {
    expect(await reasonOf(async () => readSource(await dirWith({ ...ok, 'articles.json': '[]' })))).toBe(SR.sourceEmpty);
  });
});
