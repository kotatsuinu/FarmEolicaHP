// 見出し画像：正本から取った画像を検査して HP の画像のフォルダへ写す。画像の問題はその記事だけ「写真なし」（全体は止めない）
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { THUMB_MAX_BYTES } from './config.mjs';


// 中身の検査。通れば null、外れたら警告の種類（空・大きすぎ・webp でない）
export function checkThumbBytes(buf) {
  if (!buf || buf.length === 0) return 'thumb_empty';
  if (buf.length > THUMB_MAX_BYTES) return 'thumb_too_large';
  const isWebp = buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
  return isWebp ? null : 'thumb_not_webp';
}

async function listedFromDir(srcDir, io) {
  try {
    const names = await io.readdir(srcDir);
    return names.map((n) => /^(n[0-9a-f]{12})\.webp$/.exec(n)?.[1]).filter(Boolean);
  } catch {
    return [];
  }
}

// placed の識別ごとに、写真ありか・なしかを決める。added は今回新しく書いた先の絶対パス
export async function syncThumbs({ srcDir, destDir, ids = [], listedIds, io = fsp } = {}) {
  const listed = new Set(listedIds ?? (await listedFromDir(srcDir, io)));
  const available = new Set();
  const added = [];
  const warnings = {};
  const warn = (kind) => {
    warnings[kind] = (warnings[kind] ?? 0) + 1;
  };
  for (const id of new Set(ids)) {
    if (!listed.has(id)) continue; // 正本に画像なし＝写真なし（警告なし）
    const dest = path.resolve(destDir, `${id}.webp`);
    const exists = await io.access(dest).then(
      () => true,
      () => false,
    );
    if (exists) {
      available.add(id); // HP 側に同名が既にある：上書きも検査もしない
      continue;
    }
    let buf;
    try {
      buf = await io.readFile(path.join(srcDir, `${id}.webp`));
    } catch {
      warn('thumb_fetch_failed'); // 一覧にあるが手元に無い（取得の失敗）
      continue;
    }
    const bad = checkThumbBytes(buf);
    if (bad) {
      warn(bad);
      continue;
    }
    try {
      await io.mkdir(destDir, { recursive: true });
      await io.copyFile(path.join(srcDir, `${id}.webp`), dest, fs.constants.COPYFILE_EXCL); // 上書きしない作り
    } catch (e) {
      if (e && e.code === 'EEXIST') {
        available.add(id); // 同時に別の手で置かれた＝既にある扱い
        continue;
      }
      await io.unlink(dest).catch(() => {}); // コピー中の半端なファイルを残さない
      warn('thumb_copy_failed');
      continue;
    }
    available.add(id);
    added.push(dest);
  }
  return { available, added, warnings };
}

// 検査で止まったとき、今回足した画像だけを消す。既に無いものは無視する
export async function removeAdded(added, io = fsp) {
  for (const p of added ?? []) {
    try {
      await io.unlink(p);
    } catch {
      // 既に無い・消せないものは何もしない（今回足した分だけを戻す最善の努力）
    }
  }
}

