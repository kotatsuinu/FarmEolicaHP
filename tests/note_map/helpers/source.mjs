// 正本（farm-eolica-docs の note_map フォルダ）の材料：
//  ・名簿から articles.json／structure.json を作る（articles.json は名簿の記事から state・thumb を除いたもの）
//  ・GitHub の中身の API の偽（本物の形：ファイルは本文がそのまま・thumbs の一覧は配列で1項目＝12個の項目）
import fsp from 'node:fs/promises';
import path from 'node:path';
import { mkTmp } from './tmp.mjs';

export const TOKEN = 'test-key-0123456789abcdef0123456789abcdef'; // 合成（本物の鍵ではない）
export const OWNER = 'kotatsuinu';
export const REPO = 'farm-eolica-docs';
export const SRC_DIR = '03_system/official_website/note_map';
export const API_BASE = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${SRC_DIR}`;

export function sourceTexts(roster) {
  const articles = roster.articles.map(({ state: _s, thumb: _t, ...rest }) => rest);
  const structure = {
    schemaVersion: 1,
    branches: roster.branches,
    units: roster.units,
    magazines: roster.others.map((o) => ({ id: o.id, name: o.name, line: o.line, url: o.url })),
  };
  return {
    articlesText: JSON.stringify(articles, null, 2) + '\n',
    structureText: JSON.stringify(structure, null, 2) + '\n',
  };
}

// 正本のフォルダを実際のファイルで作る（run のテストの loadSource 用）。thumbs＝{識別: Buffer}
export async function writeSourceDir(dir, { articlesText, structureText, thumbs = {}, omit = [] }) {
  await fsp.mkdir(dir, { recursive: true });
  if (!omit.includes('articles.json') && articlesText !== undefined) await fsp.writeFile(path.join(dir, 'articles.json'), articlesText);
  if (!omit.includes('structure.json') && structureText !== undefined) await fsp.writeFile(path.join(dir, 'structure.json'), structureText);
  const ids = Object.keys(thumbs);
  if (ids.length) {
    await fsp.mkdir(path.join(dir, 'thumbs'), { recursive: true });
    for (const id of ids) await fsp.writeFile(path.join(dir, 'thumbs', `${id}.webp`), thumbs[id]);
  }
  return { dir, listedThumbIds: ids.slice().sort(), warnings: {} };
}
export async function fsLoadSource(parts) {
  const dir = await mkTmp('src');
  return writeSourceDir(dir, parts);
}

const hex40 = (s) => Buffer.from(s.padEnd(20, '0')).toString('hex').slice(0, 40);
export function listingItem(name, size) {
  const rel = `${SRC_DIR}/thumbs/${name}`;
  const sha = hex40(name);
  return {
    name,
    path: rel,
    sha,
    size,
    url: `https://api.github.com/repos/${OWNER}/${REPO}/contents/${rel}?ref=main`,
    html_url: `https://github.com/${OWNER}/${REPO}/blob/main/${rel}`,
    git_url: `https://api.github.com/repos/${OWNER}/${REPO}/git/blobs/${sha}`,
    download_url: `https://raw.githubusercontent.com/${OWNER}/${REPO}/main/${rel}`,
    type: 'file',
    _links: {
      self: `https://api.github.com/repos/${OWNER}/${REPO}/contents/${rel}?ref=main`,
      git: `https://api.github.com/repos/${OWNER}/${REPO}/git/blobs/${sha}`,
      html: `https://github.com/${OWNER}/${REPO}/blob/main/${rel}`,
    },
  };
}

// 偽の fetchImpl。URL・見出しが本物の形でなければ 404（鍵が違えば 401）を返す＝呼び出し回数でなく応答で確かめる
//  files：{ 'articles.json': 文字列, 'structure.json': 文字列 }（無いものは 404）
//  thumbs：{ ファイル名: Buffer }（一覧の項目と実体）。listing：一覧の項目を直接指定（名前の確かめ用）
//  listingStatus：一覧の応答の状態（404＝フォルダ無し）
//  rules：[{ when(rel, init), respond(init) }]（先に当たったものが優先。Response を返す／例外を投げる／init.signal を待つ）
export function makeGithub({ token = TOKEN, files = {}, thumbs = {}, listing, listingStatus, rules = [] } = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const headers = new Headers(init.headers ?? {});
    calls.push({ url: String(url), accept: headers.get('accept'), auth: headers.get('authorization') });
    const u = String(url);
    if (!u.startsWith(`${API_BASE}`)) return new Response('', { status: 404 });
    const [pathPart, query] = u.slice(API_BASE.length).split('?');
    if (query !== 'ref=main') return new Response('', { status: 404 });
    const rel = pathPart.replace(/^\//, '');
    for (const r of rules) if (r.when(rel, init)) return r.respond(init);
    if (headers.get('authorization') !== `Bearer ${token}`) return new Response('{"message":"Bad credentials"}', { status: 401 });
    if (!headers.get('user-agent') || headers.get('x-github-api-version') !== '2022-11-28') return new Response('', { status: 404 });
    const accept = headers.get('accept');
    if (rel === 'thumbs') {
      if (accept !== 'application/vnd.github+json') return new Response('', { status: 404 });
      if (listingStatus) return new Response('{"message":"Not Found"}', { status: listingStatus });
      const items = listing ?? Object.keys(thumbs).map((n) => listingItem(n, thumbs[n].length));
      return new Response(JSON.stringify(items), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (accept !== 'application/vnd.github.raw+json') return new Response('', { status: 404 });
    if (rel === 'articles.json' || rel === 'structure.json') {
      return rel in files ? new Response(files[rel], { status: 200 }) : new Response('', { status: 404 });
    }
    const m = /^thumbs\/(.+)$/.exec(rel);
    if (m && m[1] in thumbs) return new Response(thumbs[m[1]], { status: 200 });
    return new Response('', { status: 404 });
  };
  fn.calls = calls;
  return fn;
}

// 途中で切れる本文（先頭だけ届いたあと読み込みが失敗する）
export function brokenBody(status = 200) {
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('[{"id":'));
    },
    pull() {
      throw new TypeError('terminated');
    },
  });
  return new Response(stream, { status });
}
// 時間切れ：init.signal が中止されるまで返らない
export function hangUntilAbort(init) {
  return new Promise((_, reject) => {
    const err = () => reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
    if (init?.signal?.aborted) return err();
    init?.signal?.addEventListener('abort', err);
  });
}
