// 名簿の組み立ての通し：取る → 組み立て → 検査 → 書く → publish → 見張り
// 止まる道は throw せず exitCode 1 ＋ reason を返す（例外：now・publish の渡し忘れは呼び方の誤りなので TypeError）。
// ログ・戻り値に出すのは止まった理由の種類・警告の種類と数だけ（題・URL・識別・例外の本文は出さない）
import fsp from 'node:fs/promises';
import path from 'node:path';
import { AGRIDX_RSS_URL } from './config.mjs';
import { buildRoster, findUnplacedStale, serializeRoster } from './build.mjs';
import { jstDateOf, jstIsoOf } from './dates.mjs';
import { NOTE_MAP_SYNC_STOP_REASONS as S, NoteMapStop } from './errors.mjs';
import { fetchFeed as defaultFetchFeed } from './feeds.mjs';
import { parseMagazineRss } from './rss.mjs';
import { readSource } from './source.mjs';
import { removeAdded, syncThumbs } from './thumbs.mjs';
import { validateRoster, validateStructure } from './validate.mjs';

const defaultIo = fsp;
const stop = (reason) => new NoteMapStop(reason, reason);

// 消す識別の指定（空白・カンマ・改行で区切る。検査はしない）
export function parseRemoveIds(text) {
  if (typeof text !== 'string') return [];
  return text.split(/[\s,]+/).filter((s) => s !== '');
}

function addWarnings(total, add) {
  for (const [k, n] of Object.entries(add ?? {})) if (n > 0) total[k] = (total[k] ?? 0) + n;
}

async function readPrevious(io, outPath) {
  let text;
  try {
    text = await io.readFile(outPath, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') return null; // 初回
    throw e;
  }
  let prev;
  try {
    prev = JSON.parse(text);
  } catch {
    throw stop(S.previous_invalid);
  }
  if (prev === null || typeof prev !== 'object' || Array.isArray(prev)) throw stop(S.previous_invalid);
  return prev;
}

// 配信を取って読む。取れない・RSS でない・0件は reason をつけて投げる
async function loadFeed(fetchFeed, url) {
  let res;
  try {
    res = await fetchFeed(url);
  } catch {
    throw stop(S.feed_fetch_failed);
  }
  if (res === null || typeof res !== 'object') throw stop(S.unexpected_error);
  if (res.status !== 200) throw stop(S.feed_fetch_failed);
  if (typeof res.text !== 'string') throw stop(S.feed_invalid);
  return parseMagazineRss(res.text);
}

async function writeAtomically(io, outPath, text) {
  const tmpPath = `${outPath}.tmp`;
  try {
    await io.writeFile(tmpPath, text, 'utf8');
    await io.rename(tmpPath, outPath);
  } catch {
    try {
      await io.unlink(tmpPath);
    } catch {
      // 一時ファイルが無い・消せない場合は何もしない
    }
    throw stop(S.write_failed);
  }
}

export async function runNoteMapSync({ now, loadSource, fetchFeed = defaultFetchFeed, outPath, imagesDir, removeIds = [], publish, logger, io = defaultIo } = {}) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new TypeError('now は有効な Date を必ず渡す');
  if (typeof publish !== 'function') throw new TypeError('publish は必ず渡す');
  const log = {
    info: (m) => logger?.info?.(m),
    warn: (m) => logger?.warn?.(m),
    error: (m) => logger?.error?.(m),
  };
  let added = [];
  let wrote = false;
  try {
    const asOf = jstDateOf(now);
    const generatedAt = jstIsoOf(now);
    const warnings = {};

    const source = await loadSource();
    addWarnings(warnings, source.warnings);
    const { articles, structure } = await readSource(source.dir);
    const sv = validateStructure(structure);
    if (!sv.ok) throw stop(sv.reason);

    const previous = await readPrevious(io, outPath);

    // 農業DX の配信（取れない・RSS でない・0件は止まる）
    const agri = await loadFeed(fetchFeed, AGRIDX_RSS_URL);
    if (agri.items.length === 0) throw stop(S.feed_empty);
    addWarnings(warnings, agri.skipped);

    // ほかの読みもの：取れない・RSS でない・0件は「取れない」（前回値を保つかは組み立てが決める）
    const others = [];
    for (const m of structure.magazines ?? []) {
      try {
        const feed = await loadFeed(fetchFeed, `${m.url}/rss`);
        addWarnings(warnings, feed.skipped);
        others.push({ id: m.id, ok: feed.items.length > 0, items: feed.items });
      } catch {
        others.push({ id: m.id, ok: false, items: [] });
      }
    }

    // 見出し画像（今回足した分は、あとで止まったら戻す）
    const removed = new Set(removeIds);
    const placedIds = articles.map((a) => a.id).filter((id) => typeof id === 'string' && !removed.has(id));
    const thumbs = await syncThumbs({ srcDir: path.join(source.dir, 'thumbs'), destDir: imagesDir, ids: placedIds, listedIds: source.listedThumbIds, io });
    added = thumbs.added;
    addWarnings(warnings, thumbs.warnings);

    const built = buildRoster({ structure, articles, agriItems: agri.items, others, previous, asOf, generatedAt, thumbIds: thumbs.available, removeIds });
    addWarnings(warnings, built.warnings);
    const roster = built.roster;

    const check = validateRoster(roster, { previous, removeIds });
    if (!check.ok) throw stop(check.reason);

    // 警告は書く前に出す（種類ごとに1行）
    for (const [kind, n] of Object.entries(warnings)) log.warn(`note_map kind=${kind} count=${n}`);

    await writeAtomically(io, outPath, serializeRoster(roster));
    wrote = true;
    const newCount = roster.articles.filter((a) => a.state === 'new').length;
    const thumbCount = roster.articles.filter((a) => a.thumb !== null).length;
    log.info(`note_map wrote articles=${roster.articles.length} new=${newCount} thumbs=${thumbCount}`);

    const addedImages = added;
    added = []; // ここから先で止まっても、書いた画像は消さない
    await publish({ outPath, addedImages });

    const staleNew = findUnplacedStale(roster);
    if (staleNew.length > 0) {
      log.error(`note_map stopped reason=${S.new_unplaced}`);
      return { exitCode: 1, reason: S.new_unplaced, wrote: true, warnings, staleNew };
    }
    return { exitCode: 0, reason: null, wrote: true, warnings, staleNew: [] };
  } catch (e) {
    if (added.length > 0) await removeAdded(added, io);
    const reason = e instanceof NoteMapStop ? e.reason : S.unexpected_error;
    log.error(`note_map stopped reason=${reason}`);
    return { exitCode: 1, reason, wrote, warnings: {}, staleNew: [] };
  }
}
