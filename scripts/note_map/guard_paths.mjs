// 許可リストの守り：コミットの直前（checkStaged）と push の直前（checkRange）に、変わるファイルが名簿と新規の画像だけかを確かめる。
// 返すのは { ok: true } か { ok: false, reason }（投げない。git が使えない・出力が読めないときは git_failed）
import { IMAGES_REL_DIR, ROSTER_REL_PATH, THUMB_MAX_BYTES } from './config.mjs';
import { NOTE_MAP_PUBLISH_STOP_REASONS as P } from './errors.mjs';
import { checkThumbBytes } from './thumbs.mjs';

// 1回の検査で外れが複数あるとき、先頭に近い理由を1つだけ返す
const PRIORITY = [
  P.git_failed,
  P.image_not_new,
  P.image_path_invalid,
  P.image_empty,
  P.image_too_large,
  P.image_not_webp,
  P.other_file_changed,
  P.untracked_file,
  P.roster_unchanged,
];

const IMG_PREFIX = `${IMAGES_REL_DIR}/`;
const IMG_IDENT = new RegExp(`^${IMG_PREFIX.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}n[0-9a-f]{12}\\.webp$`);
const THUMB_REASON = { thumb_empty: P.image_empty, thumb_too_large: P.image_too_large, thumb_not_webp: P.image_not_webp };

const ok = () => ({ ok: true });
const ng = (reason) => ({ ok: false, reason });

function pickReason(reasons) {
  for (const r of PRIORITY) if (reasons.has(r)) return r;
  return P.git_failed; // 一覧に無い理由は来ない作り。万一のときも通さない
}

// -z の name-status：[状態, パス, 状態, パス, …]
function parseNameStatus(text) {
  const t = text.split('\0').filter((s) => s !== '');
  if (t.length % 2 !== 0) throw new Error('name-status の形が読めない');
  const items = [];
  for (let i = 0; i < t.length; i += 2) items.push({ status: t[i], path: t[i + 1] });
  return items;
}

// -z の porcelain v1：「XY パス」の並び
function parsePorcelain(text) {
  return text
    .split('\0')
    .filter((s) => s !== '')
    .map((e) => {
      if (e.length < 4 || e[2] !== ' ') throw new Error('status の形が読めない');
      return { x: e[0], y: e[1], path: e.slice(3) };
    });
}

// 追加・変更される側（コミットされるもの）の1項目の規則。新規の画像なら newImages に入れる
function judgeCommitted({ status, path }, reasons, state, newImages) {
  if (path === ROSTER_REL_PATH) {
    if (status === 'M' || status === 'A') state.rosterChanged = true;
    else reasons.add(P.other_file_changed);
    return;
  }
  if (IMG_IDENT.test(path)) {
    if (status === 'A') newImages.push(path);
    else reasons.add(P.image_not_new);
    return;
  }
  if (path.startsWith(IMG_PREFIX)) {
    reasons.add(P.image_path_invalid);
    return;
  }
  reasons.add(P.other_file_changed);
}

// 作業ツリー側・未追跡の1項目の規則
function judgeDirty({ x, y, path }, reasons) {
  if (x === '?' && y === '?') {
    if (path.startsWith(IMG_PREFIX) && !IMG_IDENT.test(path)) reasons.add(P.image_path_invalid);
    else reasons.add(P.untracked_file);
    return;
  }
  if (path === ROSTER_REL_PATH) {
    reasons.add(P.other_file_changed);
    return;
  }
  if (IMG_IDENT.test(path)) {
    reasons.add(P.image_not_new);
    return;
  }
  if (path.startsWith(IMG_PREFIX)) {
    reasons.add(P.image_path_invalid);
    return;
  }
  reasons.add(P.other_file_changed);
}

async function readStatus(git) {
  const r = await git(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames']);
  return parsePorcelain(r.stdout);
}

// 新規の画像の中身を git から読んで確かめる。大きさが上限を超えるものは中身を読まない
async function checkNewImage(git, objectName, reasons) {
  const sizeText = (await git(['cat-file', '-s', objectName])).stdout.trim();
  if (!/^\d+$/.test(sizeText)) throw new Error('大きさが読めない');
  const size = Number(sizeText);
  let buf;
  if (size > THUMB_MAX_BYTES) {
    buf = Buffer.alloc(THUMB_MAX_BYTES + 1); // 中身は読まず、同じ検査の部品に「上限超え」を判定させる
  } else {
    const blob = (await git(['cat-file', 'blob', objectName], { binary: true })).stdout;
    buf = Buffer.isBuffer(blob) ? blob : Buffer.from(String(blob), 'latin1');
  }
  const bad = checkThumbBytes(buf);
  if (bad) reasons.add(THUMB_REASON[bad] ?? P.image_not_webp);
}

export async function checkStaged(git) {
  try {
    const reasons = new Set();
    const state = { rosterChanged: false };
    const newImages = [];
    const staged = parseNameStatus((await git(['diff', '--cached', '--name-status', '-z', '--no-renames'])).stdout);
    for (const item of staged) judgeCommitted(item, reasons, state, newImages);
    for (const e of await readStatus(git)) {
      const dirty = (e.x === '?' && e.y === '?') || e.y !== ' ';
      if (dirty) judgeDirty(e, reasons);
    }
    for (const p of newImages) await checkNewImage(git, `:${p}`, reasons);
    if (!state.rosterChanged) reasons.add(P.roster_unchanged);
    return reasons.size === 0 ? ok() : ng(pickReason(reasons));
  } catch {
    return ng(P.git_failed);
  }
}

export async function checkRange(git, range) {
  try {
    const reasons = new Set();
    const state = { rosterChanged: false };
    const newImages = [];
    const changed = parseNameStatus((await git(['diff', '--name-status', '-z', '--no-renames', range])).stdout);
    for (const item of changed) judgeCommitted(item, reasons, state, newImages);
    for (const e of await readStatus(git)) judgeDirty(e, reasons); // コミットのあとに作業ツリーが汚れていない
    for (const p of newImages) await checkNewImage(git, `HEAD:${p}`, reasons);
    if (!state.rosterChanged) reasons.add(P.roster_unchanged);
    return reasons.size === 0 ? ok() : ng(pickReason(reasons));
  } catch {
    return ng(P.git_failed);
  }
}
