// 知識の木 段3：本番への入れ方（createGitPublisher の publish）。あらすじ §8 G1〜G13・G16〜G18・G20 と ⓪ の push_failed
// 本物の git（bare リモート・本物の拒否）を一時フォルダの中だけで使う。期待値は手で書いた（コミットの文・パス・取り直しの回数）
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createGitPublisher } from '../../scripts/note_map/publish.mjs';
import { webp } from './helpers/bytes.mjs';
import { COMMIT_MESSAGE, IMG_DIR, NEW_ROSTER_TEXT, ROSTER, forceArgs, makeLogger, makeWorld, put, racer, wrapGit } from './helpers/git_world.mjs';
import { PR } from './helpers/publish_reasons.mjs';
import { STOP_SCENARIOS } from './helpers/stop_scenarios.mjs';
import { cleanupTmp } from './helpers/tmp.mjs';

afterAll(cleanupTmp);
const T = 120_000;
const IMG = 'n9b94d881407f.webp';

// 入れ方を1回呼ぶ。名簿は作業用に書き換え済みにして渡す（置き場所は repoDir の外から絶対パスで渡す＝run.mjs と同じ）
function start(w, { git, addedImages = [], writeRoster = true } = {}) {
  const logger = makeLogger();
  const wrapped = git ?? wrapGit(w.makeGit());
  const outPath = writeRoster ? put(w, ROSTER, NEW_ROSTER_TEXT) : path.join(w.work, ROSTER);
  const publish = createGitPublisher({ repoDir: w.work, git: wrapped, logger }); // run.mjs へそのまま渡す関数（記録 ⓪ の入口の書き方）
  return { logger, wrapped, outPath, run: () => publish({ outPath, addedImages }) };
}
const stopWith = (reason) => expect.objectContaining({ name: 'NoteMapStop', reason });

describe('入れ方 G1・G2・G11（成功）', () => {
  test('G1 名簿だけ：リモートの main に1コミット増え、変更は名簿の M だけ・中身は手元とバイト同一・文は Update note map・ログに pushed retries=0', async () => {
    const w = await makeWorld();
    const s = start(w);
    await s.run();
    expect(w.remoteRevs()).toHaveLength(2); // 種まき＋自分の1つ
    expect(w.remoteChanges(w.seedSha, 'refs/heads/main')).toEqual([`M ${ROSTER}`]);
    expect(w.remoteFile(ROSTER).equals(fs.readFileSync(s.outPath))).toBe(true);
    expect(w.remoteFile(ROSTER).toString('utf8')).toBe('{"asOf":"2026-12-18"}\n');
    expect(w.remoteSubjects()[0]).toBe('Update note map');
    expect(COMMIT_MESSAGE).toBe('Update note map');
    expect(s.logger.logs.info).toContain('note_map pushed retries=0');
    expect(s.wrapped.pushCalls()).toHaveLength(1);
    expect(forceArgs(s.wrapped.calls)).toEqual([]);
    expect(w.headSha()).toBe(w.remoteSha()); // 手元の HEAD とリモートの main が同じ
  }, T);

  test('G2 名簿＋新規の画像：変更は名簿の M と画像の A だけ・画像はバイト同一', async () => {
    const w = await makeWorld();
    const imgPath = put(w, `${IMG_DIR}/${IMG}`, webp(300));
    const s = start(w, { addedImages: [imgPath] });
    await s.run();
    expect(w.remoteChanges(w.seedSha, 'refs/heads/main')).toEqual([`A ${IMG_DIR}/${IMG}`, `M ${ROSTER}`]);
    expect(w.remoteFile(`${IMG_DIR}/${IMG}`).equals(webp(300))).toBe(true);
    expect(w.remoteSubjects()[0]).toBe('Update note map');
    expect(s.logger.logs.info).toContain('note_map pushed retries=0');
  }, T);

  test('G11 上限ちょうど（81,920 バイト）の画像は入る', async () => {
    const w = await makeWorld();
    const imgPath = put(w, `${IMG_DIR}/${IMG}`, webp(81920));
    await start(w, { addedImages: [imgPath] }).run();
    expect(w.remoteChanges(w.seedSha, 'refs/heads/main')).toEqual([`A ${IMG_DIR}/${IMG}`, `M ${ROSTER}`]);
  }, T);
});

describe('入れ方 G3〜G13・G20 止まる（コミットされない・理由・手元の HEAD もリモートも変わらない）', () => {
  let w;
  beforeAll(async () => {
    w = await makeWorld();
  }, T);
  for (const sc of STOP_SCENARIOS) {
    test(`${sc.id} ${sc.title} → NoteMapStop(${sc.reason})`, async () => {
      w.reset();
      const headBefore = w.headSha();
      const remoteBefore = w.remoteSha();
      const added = sc.prepare(w) ?? [];
      const s = start(w, { addedImages: added, writeRoster: !sc.keepRoster });
      await expect(s.run()).rejects.toEqual(stopWith(sc.reason));
      expect(w.headSha()).toBe(headBefore); // コミットされていない
      expect(w.remoteSha()).toBe(remoteBefore);
      expect(s.wrapped.pushCalls()).toHaveLength(0);
      expect(s.logger.logs.info.filter((m) => m.startsWith('note_map pushed'))).toEqual([]);
    }, T);
  }
});

describe('G16 先を越されたら取り直してやり直す（最大3回・本物の拒否）', () => {
  async function race(times, { image = false } = {}) {
    const w = await makeWorld();
    const addedImages = image ? [put(w, `${IMG_DIR}/${IMG}`, webp(300))] : [];
    const r = racer(w, { times });
    const git = wrapGit(w.makeGit(), { beforePush: r.beforePush });
    const s = start(w, { git, addedImages });
    return { w, r, s, git, outcome: s.run().then(() => null, (e) => e) };
  }
  const ownChanges = (w, image) => (image ? [`A ${IMG_DIR}/${IMG}`, `M ${ROSTER}`] : [`M ${ROSTER}`]);

  for (const [times, pushes, retries] of [[1, 2, 1], [3, 4, 3]]) {
    test(`先を越されること${times}回：成功（push ${pushes}回・取り直し${retries}回）。リモートの履歴に rival のコミットがすべて残り、その上に自分のコミット1つ（名簿と画像だけ）`, async () => {
      const { w, r, s, git, outcome } = await race(times, { image: true });
      expect(await outcome).toBeNull();
      expect(git.pushCalls()).toHaveLength(pushes);
      expect(git.fetchCalls()).toHaveLength(retries);
      expect(s.logger.logs.info).toContain(`note_map pushed retries=${retries}`);
      const revs = w.remoteRevs(); // 新しい順
      expect(revs).toHaveLength(1 + times + 1);
      expect(revs.slice(1, 1 + times)).toEqual([...r.rivals].reverse()); // rival のコミットは全部残っている
      expect(revs[revs.length - 1]).toBe(w.seedSha);
      expect(w.remoteSubjects()[0]).toBe('Update note map');
      expect(w.commitChanges(revs[0])).toEqual(ownChanges(w, true));
      expect(w.remoteFile(ROSTER).toString('utf8')).toBe('{"asOf":"2026-12-18"}\n');
      expect(forceArgs(git.calls)).toEqual([]);
    }, T);
  }

  test('先を越されること4回：push_rejected（push 4回・リモートの main は rival の4つ目・自分のコミットはリモートに無い）', async () => {
    const { w, r, s, git, outcome } = await race(4);
    expect(await outcome).toEqual(stopWith(PR.pushRejected));
    expect(git.pushCalls()).toHaveLength(4);
    expect(w.remoteSha()).toBe(r.rivals[3]);
    expect(w.remoteSubjects()).not.toContain('Update note map');
    expect(s.logger.logs.info.filter((m) => m.startsWith('note_map pushed'))).toEqual([]);
    expect(forceArgs(git.calls)).toEqual([]);
  }, T);
});

describe('G17 取り直したあとにも守りをもう一度走らせる', () => {
  const readme = (n) => ({ 'README.md': `rival が変えた ${n}\n` });

  test('rival が README を変えて先を越す：取り直して成功。自分のコミットの変更は名簿だけ', async () => {
    const w = await makeWorld();
    const r = racer(w, { times: 1, change: readme });
    const git = wrapGit(w.makeGit(), { beforePush: r.beforePush });
    const s = start(w, { git });
    await s.run();
    const revs = w.remoteRevs();
    expect(revs).toHaveLength(3);
    expect(revs[1]).toBe(r.rivals[0]);
    expect(w.commitChanges(revs[0])).toEqual([`M ${ROSTER}`]);
    expect(w.remoteFile('README.md').toString('utf8')).toBe('rival が変えた 1\n');
    expect(s.logger.logs.info).toContain('note_map pushed retries=1');
  }, T);

  test('相方(a) publish の前に作業用へ README を変えたコミットが1つ残っている：最初の push の前に other_file_changed・push 0回・リモート不変', async () => {
    const w = await makeWorld();
    w.commitInWork({ 'README.md': '手元で変えた\n' }, 'work readme');
    const before = w.remoteSha();
    const git = wrapGit(w.makeGit());
    const s = start(w, { git });
    await expect(s.run()).rejects.toEqual(stopWith(PR.otherFile));
    expect(git.pushCalls()).toHaveLength(0);
    expect(w.remoteSha()).toBe(before);
  }, T);

  test('相方(b) 1回目の push が拒否されたあと（取り直しより前）に作業用へ README を変えたコミットが足された：取り直しのあとの守りで other_file_changed・push 1回・リモートは rival のまま', async () => {
    const w = await makeWorld();
    const r = racer(w, { times: 1 });
    const git = wrapGit(w.makeGit(), {
      beforePush: r.beforePush,
      beforeFetch: (n) => {
        if (n === 1) w.commitInWork({ 'README.md': '拒否のあとに混ざった\n' }, 'work readme late');
      },
    });
    const s = start(w, { git });
    await expect(s.run()).rejects.toEqual(stopWith(PR.otherFile));
    expect(git.pushCalls()).toHaveLength(1);
    expect(w.remoteSha()).toBe(r.rivals[0]);
    expect(w.remoteSubjects()).not.toContain('Update note map');
  }, T);
});

describe('G18 先に積まれたコミットが名簿を触っていて衝突', () => {
  test('rebase が衝突→rebase_conflict。rebase の途中の印が無い・手元の HEAD は自分のコミットのまま・リモートの main は rival のコミット（強制しない）', async () => {
    const w = await makeWorld();
    const rivalSha = w.rivalPush({ [ROSTER]: '{"asOf":"2026-12-17","rival":true}\n' }, 'rival roster');
    const git = wrapGit(w.makeGit());
    const s = start(w, { git });
    await expect(s.run()).rejects.toEqual(stopWith(PR.rebaseConflict));
    expect(w.rebaseInProgress()).toBe(false);
    expect(w.git(w.work, 'log', '-1', '--format=%s')).toBe('Update note map');
    expect(w.git(w.work, 'rev-parse', 'HEAD~1')).toBe(w.seedSha); // 自分のコミットのまま（取り込めていない）
    expect(w.git(w.work, 'status', '--porcelain')).toBe(''); // 衝突の印（マーカー）が作業ツリーに残っていない
    expect(w.remoteSha()).toBe(rivalSha);
    expect(git.pushCalls()).toHaveLength(1);
    expect(forceArgs(git.calls)).toEqual([]);
  }, T);
});

describe('push_failed（先を越されたのではない失敗）', () => {
  test('リモートが必ず拒否する（pre-receive が exit 1）：push_failed・push は1回だけ（くり返さない）・リモート不変', async () => {
    const w = await makeWorld();
    const hook = path.join(w.remote, 'hooks', 'pre-receive');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\nexit 1\n');
    fs.chmodSync(hook, 0o755);
    const before = w.remoteSha();
    const git = wrapGit(w.makeGit());
    const s = start(w, { git });
    await expect(s.run()).rejects.toEqual(stopWith(PR.pushFailed));
    expect(git.pushCalls()).toHaveLength(1);
    expect(w.remoteSha()).toBe(before);
    expect(forceArgs(git.calls)).toEqual([]);
  }, T);
});
