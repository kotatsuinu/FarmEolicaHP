// 正本（farm-eolica-docs の note_map フォルダ）の取り方と読み方。
// GitHub の中身の API で、鍵つきで取る。取った先は作業フォルダの外（RUNNER_TEMP か OS の一時フォルダ）
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DOCS_SOURCE, FETCH_TIMEOUT_MS } from './config.mjs';
import { NOTE_MAP_SYNC_STOP_REASONS as S, NoteMapStop } from './errors.mjs';

const THUMB_NAME = /^(n[0-9a-f]{12})\.webp$/;
const RAW = 'application/vnd.github.raw+json';
const JSON_ACCEPT = 'application/vnd.github+json';

export function resolveSourceBaseDir(env = {}) {
  return env.RUNNER_TEMP || os.tmpdir();
}

const fetchStop = () => new NoteMapStop(S.source_fetch_failed, S.source_fetch_failed);

// 1回の取得。200 以外・通信の例外・時間切れ・本文の途中切れは { status } か例外で返す（鍵は例外の文に入れない）
async function request({ rel, accept, token, fetchImpl, timeoutMs }) {
  const { owner, repo, ref, dir } = DOCS_SOURCE;
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${dir}/${rel}?ref=${ref}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: accept,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'farm-eolica-note-map-sync',
      },
      signal: ctl.signal,
    });
    if (res.status !== 200) return { status: res.status, bytes: null };
    return { status: 200, bytes: Buffer.from(await res.arrayBuffer()) };
  } catch {
    throw fetchStop();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDocsSource({ token, fetchImpl = globalThis.fetch, baseDir, timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  if (typeof token !== 'string' || token.trim() === '') throw new NoteMapStop(S.source_key_missing, S.source_key_missing);
  const dir = await fsp.mkdtemp(path.join(baseDir ?? resolveSourceBaseDir(process.env), 'note_map_source-'));
  const thumbsDir = path.join(dir, 'thumbs');
  await fsp.mkdir(thumbsDir, { recursive: true });
  const ctx = { token, fetchImpl, timeoutMs };

  for (const name of ['articles.json', 'structure.json']) {
    const r = await request({ ...ctx, rel: name, accept: RAW });
    if (r.status !== 200) throw fetchStop();
    await fsp.writeFile(path.join(dir, name), r.bytes);
  }

  // thumbs の一覧：404 はフォルダがまだ無い＝画像なし。それ以外の失敗は止まる
  const list = await request({ ...ctx, rel: 'thumbs', accept: JSON_ACCEPT });
  let entries = [];
  if (list.status !== 404) {
    if (list.status !== 200) throw fetchStop();
    try {
      entries = JSON.parse(list.bytes.toString('utf8'));
    } catch {
      throw fetchStop();
    }
    if (!Array.isArray(entries)) throw fetchStop();
  }

  const listedThumbIds = [];
  const warnings = {};
  for (const e of entries) {
    const m = e !== null && typeof e === 'object' && e.type === 'file' && typeof e.name === 'string' ? THUMB_NAME.exec(e.name) : null;
    if (!m) {
      warnings.thumb_name_invalid = (warnings.thumb_name_invalid ?? 0) + 1; // 取りに行かない
      continue;
    }
    listedThumbIds.push(m[1]);
    // 1枚の失敗は全体を止めない：書かずに残す（数えるのは組み立て側の syncThumbs）
    let r;
    try {
      r = await request({ ...ctx, rel: `thumbs/${e.name}`, accept: RAW });
    } catch {
      continue;
    }
    if (r.status !== 200) continue;
    if (typeof e.size === 'number' && r.bytes.length !== e.size) continue; // 途中で切れた画像を使わない
    await fsp.writeFile(path.join(thumbsDir, e.name), r.bytes);
  }
  return { dir, listedThumbIds, warnings };
}

const invalid = () => new NoteMapStop(S.source_invalid, S.source_invalid);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

async function readJson(file) {
  let text;
  try {
    text = await fsp.readFile(file, 'utf8');
  } catch {
    throw invalid();
  }
  try {
    return JSON.parse(text);
  } catch {
    throw invalid();
  }
}

export async function readSource(dir) {
  const articles = await readJson(path.join(dir, 'articles.json'));
  const structure = await readJson(path.join(dir, 'structure.json'));
  if (!Array.isArray(articles) || articles.some((a) => !isObj(a))) throw invalid();
  if (!isObj(structure)) throw invalid();
  if (articles.length === 0) throw new NoteMapStop(S.source_empty, S.source_empty);
  return { articles, structure };
}
