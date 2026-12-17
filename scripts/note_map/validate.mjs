// 知識の木の名簿の検査（唯一の検査部品）。
// 書く前の検査（毎朝の組み立て）と、ページの読み込み（src/lib/noteMap/load.ts）が同じこの部品を使う。
// 片方だけ緩いと「検査を通ったのにビルドが落ちる」ため、ゆるい別の検査は書かない。
// 素の Node（依存なし・ESM）。時計・時刻帯・外のサービスは見ない（日付は文字列と暦の計算だけ）。
import { NOTE_MAP_STOP_REASONS as R, NoteMapStop } from './errors.mjs';

const ARTICLE_ID = /^n[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9-]+$/;
const ARTICLE_URL = /^https:\/\/note\.com\/farm_eolica\/n\/(n[0-9a-f]{12})$/;
const MAGAZINE_URL = /^https:\/\/note\.com\/farm_eolica\/m\/m[0-9a-f]{12}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const TITLE_MAX = 200; // 題の上限（コードポイントで数える）
const STATES = ['placed', 'new'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isStrOrNull = (v) => v === null || typeof v === 'string';

function stop(reason, message) {
  throw new NoteMapStop(reason, `${reason}: ${message}`);
}

// YYYY-MM-DD が実在の日か（閏年も数える。Date を使わない＝時刻帯に依らない）
export function isRealDate(s) {
  if (typeof s !== 'string') return false;
  const m = DATE.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return d <= days;
}

function checkMagazineUrl(url, reason, where) {
  if (typeof url !== 'string' || !MAGAZINE_URL.test(url)) stop(reason, `${where} の URL`);
}

// 枝・取り組み（structure.json 相当）の検査。名簿の branches・units にも同じものを使う
function checkStructure(structure) {
  if (!isObj(structure)) stop(R.shape_invalid, '構造がオブジェクトでない');
  const { branches, units, magazines } = structure;
  if (!Array.isArray(branches)) stop(R.shape_invalid, 'branches が配列でない');
  if (!Array.isArray(units)) stop(R.shape_invalid, 'units が配列でない');
  const branchIds = new Set();
  branches.forEach((b, i) => {
    if (!isObj(b)) stop(R.shape_invalid, `branches[${i}] がオブジェクトでない`);
    if (typeof b.id !== 'string' || !SLUG.test(b.id)) stop(R.id_invalid, `branches[${i}].id`);
    if (branchIds.has(b.id)) stop(R.structure_invalid, `branches[${i}].id の重複`);
    branchIds.add(b.id);
    if (!isStr(b.name)) stop(R.structure_invalid, `branches[${i}].name`);
    if (typeof b.order !== 'number' || !Number.isFinite(b.order)) stop(R.structure_invalid, `branches[${i}].order`);
  });
  const unitIds = new Set();
  const workKeyOwner = new Map();
  units.forEach((u, i) => {
    if (!isObj(u)) stop(R.shape_invalid, `units[${i}] がオブジェクトでない`);
    if (typeof u.id !== 'string' || !SLUG.test(u.id)) stop(R.id_invalid, `units[${i}].id`);
    if (unitIds.has(u.id)) stop(R.structure_invalid, `units[${i}].id の重複`);
    unitIds.add(u.id);
    if (!isStr(u.branch) || !branchIds.has(u.branch)) stop(R.structure_invalid, `units[${i}].branch が枝の定義に無い`);
    if (!isStr(u.name)) stop(R.structure_invalid, `units[${i}].name`);
    if (typeof u.order !== 'number' || !Number.isFinite(u.order)) stop(R.structure_invalid, `units[${i}].order`);
    if (u.worksKeys !== undefined) {
      if (!Array.isArray(u.worksKeys) || u.worksKeys.some((k) => !isStr(k))) stop(R.structure_invalid, `units[${i}].worksKeys`);
      for (const k of u.worksKeys) {
        if (workKeyOwner.has(k) && workKeyOwner.get(k) !== u.id) stop(R.structure_invalid, `units[${i}].worksKeys が別の取り組みと重複`);
        workKeyOwner.set(k, u.id);
      }
    }
  });
  if (magazines !== undefined) {
    if (!Array.isArray(magazines)) stop(R.shape_invalid, 'magazines が配列でない');
    const mids = new Set();
    magazines.forEach((m, i) => {
      if (!isObj(m)) stop(R.shape_invalid, `magazines[${i}] がオブジェクトでない`);
      if (typeof m.id !== 'string' || !SLUG.test(m.id)) stop(R.id_invalid, `magazines[${i}].id`);
      if (mids.has(m.id)) stop(R.structure_invalid, `magazines[${i}].id の重複`);
      mids.add(m.id);
      if (!isStr(m.name)) stop(R.structure_invalid, `magazines[${i}].name`);
      checkMagazineUrl(m.url, R.structure_invalid, `magazines[${i}]`);
    });
  }
  return { branchIds, unitIds, units };
}

function checkOthers(others) {
  if (!Array.isArray(others)) stop(R.shape_invalid, 'others が配列でない');
  others.forEach((o, i) => {
    const w = `others[${i}]`;
    if (!isObj(o)) stop(R.shape_invalid, `${w} がオブジェクトでない`);
    if (typeof o.id !== 'string' || !SLUG.test(o.id)) stop(R.id_invalid, `${w}.id`);
    if (!isStr(o.name)) stop(R.others_invalid, `${w}.name`);
    checkMagazineUrl(o.url, R.others_invalid, w);
    if (!isObj(o.latest)) stop(R.others_invalid, `${w}.latest`);
    if (!isStr(o.latest.title)) stop(R.others_invalid, `${w}.latest.title`);
    if (typeof o.latest.url !== 'string' || !ARTICLE_URL.test(o.latest.url)) stop(R.others_invalid, `${w}.latest.url`);
    if (!isRealDate(o.latest.publishedOn)) stop(R.others_invalid, `${w}.latest.publishedOn`);
    if (!isRealDate(o.fetchedOn)) stop(R.others_invalid, `${w}.fetchedOn`);
  });
}

function checkPaid(a, w) {
  if (a.paid === true) {
    if (a.price !== null && !(typeof a.price === 'number' && Number.isInteger(a.price) && a.price >= 1)) stop(R.paid_invalid, `${w}.price`);
  } else if (a.paid === false) {
    if (a.price !== null) stop(R.paid_invalid, `${w}.price（無料なのに金額）`);
  } else if (a.paid === null) {
    // 不明は new のときだけ（placed は state の検査のあとここで止まる）
    if (a.state !== 'new') stop(R.paid_invalid, `${w}.paid（placed で不明）`);
    if (a.price !== null) stop(R.paid_invalid, `${w}.price（不明なのに金額）`);
  } else {
    stop(R.paid_invalid, `${w}.paid`);
  }
}

function checkArticle(a, w, ids, branchIds, unitMap) {
  if (!isObj(a)) stop(R.shape_invalid, `${w} がオブジェクトでない`);
  if (typeof a.id !== 'string' || !ARTICLE_ID.test(a.id)) stop(R.id_invalid, `${w}.id`);
  if (ids.has(a.id)) stop(R.duplicate_id, `${w}.id`);
  ids.add(a.id);
  const m = typeof a.url === 'string' ? ARTICLE_URL.exec(a.url) : null;
  if (!m) stop(R.url_invalid, `${w}.url`);
  if (m[1] !== a.id) stop(R.url_id_mismatch, `${w}.url`);
  if (!isRealDate(a.publishedOn)) stop(R.date_invalid, `${w}.publishedOn`);
  if (typeof a.title !== 'string' || a.title.length === 0 || [...a.title].length > TITLE_MAX) stop(R.title_too_long, `${w}.title`);
  for (const k of ['label', 'series', 'from', 'fork', 'articleId', 'thumb', 'branch', 'unit']) {
    if (!isStrOrNull(a[k])) stop(R.shape_invalid, `${w}.${k}`);
  }
  // 状態と置き場所・有料の不明の整合
  if (!STATES.includes(a.state)) stop(R.state_invalid, `${w}.state`);
  if (a.state === 'placed') {
    if (!isStr(a.branch) || !isStr(a.unit)) stop(R.state_invalid, `${w} placed なのに branch/unit が無い`);
  } else {
    const placement = ['branch', 'unit', 'label', 'series', 'from', 'fork', 'thumb'];
    if (placement.some((k) => a[k] !== null) || a.paid !== null) stop(R.state_invalid, `${w} new なのに置き場所・有料が入っている`);
  }
  checkPaid(a, w);
  if (a.thumb !== null && a.thumb !== `/images/note-map/${a.id}.webp`) stop(R.thumb_invalid, `${w}.thumb`);
  if (a.state === 'placed') {
    if (!branchIds.has(a.branch)) stop(R.unknown_branch, `${w}.branch`);
    const u = unitMap.get(a.unit);
    if (!u) stop(R.unknown_unit, `${w}.unit`);
    if (u.branch !== a.branch) stop(R.unit_branch_mismatch, `${w}.unit`);
  }
}

function checkFrom(articles) {
  const byId = new Map(articles.map((a) => [a.id, a]));
  articles.forEach((a, i) => {
    if (a.from === null) return;
    const w = `articles[${i}].from`;
    if (a.from === a.id) stop(R.from_self, w);
    const target = byId.get(a.from);
    if (!target) stop(R.from_missing, w);
    if (target.unit !== a.unit) stop(R.from_other_unit, w);
  });
  // 輪（A→B→A など）。from は1本の鎖なので、辿って同じ記事に戻れば輪
  articles.forEach((a, i) => {
    const seen = new Set([a.id]);
    for (let cur = byId.get(a.from ?? ''); cur; cur = byId.get(cur.from ?? '')) {
      if (seen.has(cur.id)) stop(R.from_cycle, `articles[${i}].from`);
      seen.add(cur.id);
    }
  });
}

function checkPrevious(articles, previous, removeIds) {
  if (!Array.isArray(removeIds)) stop(R.remove_id_invalid, 'removeIds が配列でない');
  if (previous === null || previous === undefined) {
    if (removeIds.length > 0) stop(R.remove_id_invalid, '前回の名簿が無いのに消す指定がある');
    return; // 初回は比べない
  }
  if (!isObj(previous) || !Array.isArray(previous.articles)) stop(R.shape_invalid, '前回の名簿の形');
  const prevIds = new Set();
  for (const a of previous.articles) {
    if (!isObj(a) || typeof a.id !== 'string') stop(R.shape_invalid, '前回の名簿の記事の形');
    prevIds.add(a.id);
  }
  for (const id of removeIds) {
    if (typeof id !== 'string' || !ARTICLE_ID.test(id) || !prevIds.has(id)) stop(R.remove_id_invalid, '消す指定が前回の識別に無い');
  }
  const now = new Set(articles.map((a) => a.id));
  const allowed = new Set(removeIds);
  for (const id of prevIds) {
    if (!now.has(id) && !allowed.has(id)) stop(R.article_removed, '前回あった記事が消えている'); // 件数でなく識別で比べる
  }
}

function run(fn) {
  try {
    fn();
    return { ok: true };
  } catch (e) {
    if (e instanceof NoteMapStop) return { ok: false, reason: e.reason, message: e.message };
    throw e; // 想定外の例外は握り潰さない（検査の抜けの印）
  }
}

export function validateStructure(structure) {
  return run(() => checkStructure(structure));
}

export function validateRoster(roster, { previous = null, removeIds = [] } = {}) {
  return run(() => {
    if (!isObj(roster)) stop(R.shape_invalid, '名簿がオブジェクトでない');
    if (roster.schemaVersion !== 1) stop(R.schema_version, 'schemaVersion');
    if (!isRealDate(roster.asOf)) stop(R.date_invalid, 'asOf');
    if (!isStr(roster.generatedAt)) stop(R.shape_invalid, 'generatedAt');
    if (!Array.isArray(roster.articles)) stop(R.shape_invalid, 'articles が配列でない');
    const { branchIds, units } = checkStructure({ branches: roster.branches, units: roster.units });
    const unitMap = new Map(units.map((u) => [u.id, u]));
    checkOthers(roster.others);
    const ids = new Set();
    roster.articles.forEach((a, i) => checkArticle(a, `articles[${i}]`, ids, branchIds, unitMap));
    checkFrom(roster.articles);
    checkPrevious(roster.articles, previous, removeIds);
  });
}
