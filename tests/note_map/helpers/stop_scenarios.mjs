// 守りと本番への入れ方で共通の「止まる状態」（あらすじ G3〜G13・G20）。理由は記録 ⓪ の表と優先順から手で決めた
// prepare(w)：作業用（w.work）にその状態を作り、本番の入れ方で画像として渡す絶対パスの並びを返す
import fs from 'node:fs';
import path from 'node:path';
import { fakePng, webp } from './bytes.mjs';
import { EXISTING_IMG, IMG_DIR, NEW_ROSTER_TEXT, ROSTER, put } from './git_world.mjs';
import { PR } from './publish_reasons.mjs';

const NEW_ID_IMG = 'n9b94d881407f.webp';

// 守りの検査の前に使う標準の準備：名簿を書き換えてステージする（sc.keepRoster の場面を除く）
export function prepareRoster(w) {
  put(w, ROSTER, NEW_ROSTER_TEXT);
  w.git(w.work, 'add', '--', ROSTER);
}

export const STOP_SCENARIOS = [
  { id: 'G3', title: '他のファイル（README）が未ステージで変わっている', reason: PR.otherFile, prepare: (w) => void put(w, 'README.md', '変えた\n') },
  { id: 'G4', title: '未追跡の他ファイル', reason: PR.untracked, prepare: (w) => void put(w, 'stray.txt', 'x\n') },
  {
    id: 'G5',
    title: 'ステージ済みの他ファイル',
    reason: PR.otherFile,
    prepare: (w) => {
      put(w, 'README.md', '変えた\n');
      w.git(w.work, 'add', '--', 'README.md');
    },
  },
  { id: 'G6a', title: '既存の画像のバイトを書き換え（未ステージ）', reason: PR.imageNotNew, prepare: (w) => void put(w, `${IMG_DIR}/${EXISTING_IMG}`, webp(400)) },
  {
    id: 'G6b',
    title: '既存の画像のバイトを書き換え（ステージ済み）',
    reason: PR.imageNotNew,
    prepare: (w) => {
      put(w, `${IMG_DIR}/${EXISTING_IMG}`, webp(400));
      w.git(w.work, 'add', '--', `${IMG_DIR}/${EXISTING_IMG}`);
    },
  },
  {
    id: 'G7a',
    title: '既存の画像を rm（未ステージの削除）',
    reason: PR.imageNotNew,
    prepare: (w) => void fs.rmSync(path.join(w.work, IMG_DIR, EXISTING_IMG)),
  },
  {
    id: 'G7b',
    title: '既存の画像を git rm（ステージ済みの削除）',
    reason: PR.imageNotNew,
    prepare: (w) => void w.git(w.work, 'rm', '--', `${IMG_DIR}/${EXISTING_IMG}`),
  },
  {
    id: 'G8a',
    title: '既存の画像を git mv',
    reason: PR.imageNotNew,
    prepare: (w) => void w.git(w.work, 'mv', `${IMG_DIR}/${EXISTING_IMG}`, `${IMG_DIR}/nffffffffffff.webp`),
  },
  {
    id: 'G8b',
    title: '既存の画像を素の mv（削除と未追跡の新名）',
    reason: PR.imageNotNew,
    prepare: (w) => void fs.renameSync(path.join(w.work, IMG_DIR, EXISTING_IMG), path.join(w.work, IMG_DIR, 'nffffffffffff.webp')),
  },
  {
    id: 'G9a',
    title: '置き場所が違う（public/images/other/x.webp）',
    reason: PR.otherFile,
    prepare: (w) => [put(w, 'public/images/other/x.webp', webp(300))],
  },
  { id: 'G9b', title: '画像のフォルダの下のフォルダ（note-map/sub/x.webp）', reason: PR.imagePathInvalid, prepare: (w) => [put(w, `${IMG_DIR}/sub/x.webp`, webp(300))] },
  { id: 'G9c', title: '拡張子違い（.png）', reason: PR.imagePathInvalid, prepare: (w) => [put(w, `${IMG_DIR}/n9b94d881407f.png`, webp(300))] },
  { id: 'G10a', title: 'ファイル名が識別の形でない（foo.webp）', reason: PR.imagePathInvalid, prepare: (w) => [put(w, `${IMG_DIR}/foo.webp`, webp(300))] },
  { id: 'G10b', title: 'ファイル名が大文字（N9B94D881407F.webp）', reason: PR.imagePathInvalid, prepare: (w) => [put(w, `${IMG_DIR}/N9B94D881407F.webp`, webp(300))] },
  { id: 'G11b', title: '画像が 81,921 バイト', reason: PR.imageTooLarge, prepare: (w) => [put(w, `${IMG_DIR}/${NEW_ID_IMG}`, webp(81921))] },
  { id: 'G12', title: '0バイトの画像', reason: PR.imageEmpty, prepare: (w) => [put(w, `${IMG_DIR}/${NEW_ID_IMG}`, Buffer.alloc(0))] },
  { id: 'G13', title: '拡張子だけ webp（中身は PNG）', reason: PR.imageNotWebp, prepare: (w) => [put(w, `${IMG_DIR}/${NEW_ID_IMG}`, fakePng(100))] },
  { id: 'G20', title: '名簿が変わっていない（変更0件）', reason: PR.rosterUnchanged, keepRoster: true, prepare: () => [] },
];

export const scenario = (id) => {
  const s = STOP_SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`テスト側の誤り：場面 ${id} が無い`);
  return s;
};

// 守りの直接の確かめ：作業用を最新の状態に戻し、名簿をステージし、場面を作り、渡された画像を add して、守りを呼ぶ
export async function runGuardCase(w, sc, guard) {
  w.reset();
  if (!sc.keepRoster) prepareRoster(w);
  const added = sc.prepare(w) ?? [];
  for (const p of added) w.git(w.work, 'add', '--', path.relative(w.work, p).replace(/\\/g, '/'));
  return guard(w.makeGit());
}
