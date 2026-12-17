// 名簿の組み立て（純粋な部品。時計は見ない：asOf・generatedAt は引数で受ける）
import { OTHERS_KEEP_MAX_DAYS, NEW_UNPLACED_MAX_DAYS } from './config.mjs';
import { daysBetween } from './dates.mjs';
import { NOTE_MAP_STOP_REASONS as R, NOTE_MAP_SYNC_STOP_REASONS as S, NoteMapStop } from './errors.mjs';

const PLACED_KEYS = ['paid', 'price', 'branch', 'unit', 'label', 'series', 'from', 'fork', 'articleId'];
const NULLABLE = ['paid', 'price', 'branch', 'unit', 'label', 'series', 'from', 'fork', 'articleId'];

const count = (warnings, kind, n = 1) => {
  warnings[kind] = (warnings[kind] ?? 0) + n;
};

function toPlaced(src, thumbIds) {
  const a = { id: src.id, url: src.url, title: src.title, publishedOn: src.publishedOn };
  for (const k of PLACED_KEYS) a[k] = src[k] ?? null;
  a.state = 'placed';
  a.thumb = thumbIds.has(src.id) ? `/images/note-map/${src.id}.webp` : null;
  return a;
}

function toNew({ id, url, title, publishedOn }) {
  const a = { id, url, title, publishedOn };
  for (const k of NULLABLE) a[k] = null;
  a.state = 'new';
  a.thumb = null;
  return a;
}

// 並び：公開日の新しい順・同日は識別の昇順
function byNewest(a, b) {
  if (a.publishedOn !== b.publishedOn) return a.publishedOn < b.publishedOn ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function newestItem(items) {
  let best = null;
  for (const it of items) {
    if (best === null || it.publishedAt > best.publishedAt || (it.publishedAt === best.publishedAt && it.id < best.id)) best = it;
  }
  return best;
}

function buildOthers({ structure, others, previous, asOf, warnings }) {
  const prevOthers = Array.isArray(previous?.others) ? previous.others : [];
  const result = [];
  for (const m of structure.magazines ?? []) {
    const got = (others ?? []).find((o) => o.id === m.id);
    const head = { id: m.id, name: m.name, line: m.line, url: m.url };
    const top = got && got.ok === true && Array.isArray(got.items) && got.items.length > 0 ? newestItem(got.items) : null;
    if (top) {
      result.push({ ...head, latest: { title: top.title, url: top.url, publishedOn: top.publishedOn }, fetchedOn: asOf });
      continue;
    }
    // 取れない：前回の値を3日までは保つ
    const prev = prevOthers.find((o) => o && o.id === m.id);
    if (!prev || !prev.latest || typeof prev.fetchedOn !== 'string') throw new NoteMapStop(S.others_unavailable, S.others_unavailable);
    if (!(daysBetween(prev.fetchedOn, asOf) <= OTHERS_KEEP_MAX_DAYS)) throw new NoteMapStop(S.others_stale, S.others_stale);
    count(warnings, 'others_kept');
    result.push({ ...head, latest: prev.latest, fetchedOn: prev.fetchedOn });
  }
  return result;
}

export function buildRoster({ structure, articles = [], agriItems = [], others = [], previous = null, asOf, generatedAt, thumbIds = new Set(), removeIds = [] } = {}) {
  const warnings = {};
  const removed = new Set(removeIds);

  // 正本の識別の重複は止まる（黙って1件にまとめない）
  const sourceIds = new Set();
  for (const a of articles) {
    if (sourceIds.has(a.id)) throw new NoteMapStop(R.duplicate_id, R.duplicate_id);
    sourceIds.add(a.id);
  }

  const list = [];
  const have = new Set();
  for (const a of articles) {
    if (removed.has(a.id)) continue;
    list.push(toPlaced(a, thumbIds));
    have.add(a.id);
  }

  // 前回 placed だった記事が正本から消えているとき、配信にあっても new として戻さない
  // （置き場所を黙って失わないため。名簿から消える形になり、検査が article_removed で止める）
  const prevPlaced = new Set((Array.isArray(previous?.articles) ? previous.articles : []).filter((p) => p && p.state === 'placed').map((p) => p.id));
  const feedById = new Map();
  for (const it of agriItems) if (!feedById.has(it.id)) feedById.set(it.id, it);
  for (const it of feedById.values()) {
    if (removed.has(it.id) || (prevPlaced.has(it.id) && !sourceIds.has(it.id))) continue;
    if (sourceIds.has(it.id)) {
      const src = articles.find((a) => a.id === it.id);
      if (src.publishedOn !== it.publishedOn) count(warnings, 'published_mismatch'); // 正本が勝つ
      continue;
    }
    if (it.publishedOn > asOf) count(warnings, 'feed_item_date_future'); // 外さず通す
    list.push(toNew(it));
    have.add(it.id);
  }

  // 前回の new で、正本にも今日の配信にも無いものは引き継ぐ
  for (const p of Array.isArray(previous?.articles) ? previous.articles : []) {
    if (!p || p.state !== 'new' || have.has(p.id) || removed.has(p.id) || sourceIds.has(p.id)) continue;
    list.push(toNew(p));
    have.add(p.id);
  }

  list.sort(byNewest);
  const roster = {
    schemaVersion: 1,
    asOf,
    generatedAt,
    branches: structure.branches,
    units: structure.units,
    articles: list,
    others: buildOthers({ structure, others, previous, asOf, warnings }),
  };
  return { roster, warnings };
}

const pick = (obj, keys) => {
  const out = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out;
};

// 項目の順を固定して書き出す（2スペース字下げ・末尾改行）
export function serializeRoster(roster) {
  const ordered = {
    schemaVersion: roster.schemaVersion,
    asOf: roster.asOf,
    generatedAt: roster.generatedAt,
    branches: roster.branches.map((b) => pick(b, ['id', 'order', 'name', 'treeName', 'short', 'line'])),
    units: roster.units.map((u) => pick(u, ['id', 'branch', 'order', 'name', 'short', 'line', 'worksKeys'])),
    articles: roster.articles.map((a) =>
      pick(a, ['id', 'url', 'title', 'publishedOn', 'paid', 'price', 'state', 'branch', 'unit', 'label', 'series', 'from', 'fork', 'articleId', 'thumb']),
    ),
    others: roster.others.map((o) => ({
      ...pick(o, ['id', 'name', 'line', 'url']),
      latest: pick(o.latest, ['title', 'url', 'publishedOn']),
      fetchedOn: o.fetchedOn,
    })),
  };
  return JSON.stringify(ordered, null, 2) + '\n';
}

// 置き場所の付かないまま公開から3日を超えた new の識別（先の日付は差が負なので入らない）
export function findUnplacedStale(roster) {
  return roster.articles.filter((a) => a.state === 'new' && daysBetween(a.publishedOn, roster.asOf) > NEW_UNPLACED_MAX_DAYS).map((a) => a.id);
}
