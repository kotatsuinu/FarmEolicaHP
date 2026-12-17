// 知識の木 段3：許可リストの守り（checkStaged・checkRange）。あらすじ §8 G1〜G13・G19・G20・G21・G22 と PR0
// 本物の git を一時フォルダの中だけで使う（HP の作業フォルダの git には向けない）。期待値は手で書いた（実装の定数・出力から写さない）
// 止まる側は必ず理由まで確かめる（G21＝別の理由で偽の赤にならない）。理由は記録 ⓪ の表と優先順から決めた
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { NOTE_MAP_PUBLISH_STOP_REASONS, NOTE_MAP_STOP_REASONS, NOTE_MAP_SYNC_STOP_REASONS } from '../../scripts/note_map/errors.mjs';
import { checkRange, checkStaged } from '../../scripts/note_map/guard_paths.mjs';
import { makeGit } from '../../scripts/note_map/git.mjs';
import { fakePng, webp } from './helpers/bytes.mjs';
import { EXISTING_IMG, IMG_DIR, NEW_ROSTER_TEXT, ROSTER, makeWorld, put } from './helpers/git_world.mjs';
import { ALL_PUBLISH_REASONS, PR } from './helpers/publish_reasons.mjs';
import { STOP_SCENARIOS, prepareRoster, runGuardCase, scenario } from './helpers/stop_scenarios.mjs';
import { cleanupTmp, mkTmp } from './helpers/tmp.mjs';

afterAll(cleanupTmp);

const T = 120_000;
const RANGE = 'refs/remotes/origin/main...HEAD';
let w;
beforeAll(async () => {
  w = await makeWorld();
}, T);

describe('PR0 止まる理由の一覧', () => {
  test('手書きの12種と実装の3つ目の一覧が一致する', () => {
    expect(ALL_PUBLISH_REASONS).toHaveLength(12);
    expect(Object.values(NOTE_MAP_PUBLISH_STOP_REASONS).sort()).toEqual([...ALL_PUBLISH_REASONS].sort());
  });
  test('検査・組み立て・守りと入れ方の3つの一覧の値は重ならない（理由の文字だけでどの段で止まったか分かる）', () => {
    const a = Object.values(NOTE_MAP_STOP_REASONS);
    const b = Object.values(NOTE_MAP_SYNC_STOP_REASONS);
    const c = Object.values(NOTE_MAP_PUBLISH_STOP_REASONS);
    expect(new Set([...a, ...b, ...c]).size).toBe(a.length + b.length + c.length);
  });
});

describe('G1・G2・G11（通る）', () => {
  test('G1 名簿だけ変更：通る', async () => {
    w.reset();
    prepareRoster(w);
    expect(await checkStaged(w.makeGit())).toEqual({ ok: true });
  }, T);
  test('G2 名簿＋新規の画像：通る', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/n9b94d881407f.webp`, webp(300));
    w.git(w.work, 'add', '--', `${IMG_DIR}/n9b94d881407f.webp`);
    expect(await checkStaged(w.makeGit())).toEqual({ ok: true });
  }, T);
  test('G11 上限の境目：81,920 バイトの webp は通る（81,921 は止まる側で確かめる）', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/n9b94d881407f.webp`, webp(81920));
    w.git(w.work, 'add', '--', `${IMG_DIR}/n9b94d881407f.webp`);
    expect(await checkStaged(w.makeGit())).toEqual({ ok: true });
  }, T);
});

describe('G3〜G13・G20 止まる（理由まで・G21）', () => {
  for (const sc of STOP_SCENARIOS) {
    test(`${sc.id} ${sc.title} → ${sc.reason}`, async () => {
      const r = await runGuardCase(w, sc, checkStaged);
      expect(r).toEqual({ ok: false, reason: sc.reason });
    }, T);
  }
  test('名簿の削除（git rm）は other_file_changed（名簿は変更・追加だけ許す）', async () => {
    w.reset();
    w.git(w.work, 'rm', '--', ROSTER);
    expect(await checkStaged(w.makeGit())).toEqual({ ok: false, reason: PR.otherFile });
  }, T);
  test('未追跡でも画像のフォルダの下のフォルダは image_path_invalid（untracked_file ではない）', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/sub/x.webp`, webp(300));
    expect(await checkStaged(w.makeGit())).toEqual({ ok: false, reason: PR.imagePathInvalid });
  }, T);
});

describe('複数の外れがあるときの優先順（1つだけ返す）', () => {
  const cases = [
    ['画像の置き場所の不正 ＞ 他のファイルの変更', PR.imagePathInvalid, (w) => (put(w, 'README.md', 'x\n'), [put(w, `${IMG_DIR}/sub/x.webp`, webp(300))])],
    ['0バイトの画像 ＞ 他のファイルの変更', PR.imageEmpty, (w) => (put(w, 'README.md', 'x\n'), [put(w, `${IMG_DIR}/n9b94d881407f.webp`, Buffer.alloc(0))])],
    ['既存の画像の変更 ＞ 未追跡', PR.imageNotNew, (w) => (put(w, 'stray.txt', 'x\n'), put(w, `${IMG_DIR}/${EXISTING_IMG}`, webp(400)), [])],
    ['他のファイルの変更 ＞ 未追跡', PR.otherFile, (w) => (put(w, 'README.md', 'x\n'), put(w, 'stray.txt', 'x\n'), [])],
  ];
  for (const [name, reason, prepare] of cases) {
    test(name, async () => {
      const r = await runGuardCase(w, { prepare }, checkStaged);
      expect(r).toEqual({ ok: false, reason });
    }, T);
  }
});

describe('G19 git が失敗する状態では通さない（出力が空＝問題なし、にならない）', () => {
  test('リポジトリでない場所：git_failed', async () => {
    const dir = await mkTmp('notrepo');
    expect(await checkStaged(makeGit({ cwd: dir, env: w.env }))).toEqual({ ok: false, reason: PR.gitFailed });
  }, T);
  test('索引（.git/index）が壊れている：git_failed', async () => {
    w.reset();
    fs.writeFileSync(path.join(w.work, '.git', 'index'), 'これは索引ではない\n');
    expect(await checkStaged(w.makeGit())).toEqual({ ok: false, reason: PR.gitFailed });
    w.reset();
  }, T);
  test('git が見つからない（起動できない）：git_failed', async () => {
    w.reset();
    prepareRoster(w);
    expect(await checkStaged(makeGit({ cwd: w.work, env: w.env, gitBin: 'git-does-not-exist-xyz' }))).toEqual({ ok: false, reason: PR.gitFailed });
  }, T);
  test('checkRange でも git が使えなければ git_failed（範囲の参照が無い場合を含む）', async () => {
    w.reset();
    expect(await checkRange(w.makeGit(), 'refs/remotes/origin/nothing...HEAD')).toEqual({ ok: false, reason: PR.gitFailed });
    const dir = await mkTmp('notrepo2');
    expect(await checkRange(makeGit({ cwd: dir, env: w.env }), RANGE)).toEqual({ ok: false, reason: PR.gitFailed });
  }, T);
});

describe('checkRange（push の直前：自分のコミットの範囲）', () => {
  const commit = (message = 'own') => {
    w.git(w.work, 'commit', '-m', message);
  };
  test('自分のコミットが名簿だけ：通る', async () => {
    w.reset();
    prepareRoster(w);
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: true });
  }, T);
  test('自分のコミットが名簿＋新規の画像：通る', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/n9b94d881407f.webp`, webp(300));
    w.git(w.work, 'add', '--', `${IMG_DIR}/n9b94d881407f.webp`);
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: true });
  }, T);
  test('自分のコミットに README が混ざる：other_file_changed', async () => {
    w.reset();
    prepareRoster(w);
    put(w, 'README.md', '混ざった\n');
    w.git(w.work, 'add', '--', 'README.md');
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: false, reason: PR.otherFile });
  }, T);
  test('コミットのあとに未追跡のファイルが残っている：untracked_file', async () => {
    w.reset();
    prepareRoster(w);
    commit();
    put(w, 'stray.txt', 'x\n');
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: false, reason: PR.untracked });
  }, T);
  test('コミットの中の新規の画像が 81,921 バイト：image_too_large（コミット済みの中身を読む）', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/n9b94d881407f.webp`, webp(81921));
    w.git(w.work, 'add', '--', `${IMG_DIR}/n9b94d881407f.webp`);
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: false, reason: PR.imageTooLarge });
  }, T);
  test('コミットの中の新規の画像の中身が PNG：image_not_webp', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/n9b94d881407f.webp`, fakePng(100));
    w.git(w.work, 'add', '--', `${IMG_DIR}/n9b94d881407f.webp`);
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: false, reason: PR.imageNotWebp });
  }, T);
  test('コミットの中で既存の画像を書き換えている：image_not_new', async () => {
    w.reset();
    prepareRoster(w);
    put(w, `${IMG_DIR}/${EXISTING_IMG}`, webp(400));
    w.git(w.work, 'add', '--', `${IMG_DIR}/${EXISTING_IMG}`);
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: false, reason: PR.imageNotNew });
  }, T);
  test('コミットに名簿が無い（画像だけ）：roster_unchanged', async () => {
    w.reset();
    put(w, `${IMG_DIR}/n9b94d881407f.webp`, webp(300));
    w.git(w.work, 'add', '--', `${IMG_DIR}/n9b94d881407f.webp`);
    commit();
    expect(await checkRange(w.makeGit(), RANGE)).toEqual({ ok: false, reason: PR.rosterUnchanged });
  }, T);
  test('点3つの範囲：先にリモートへ積まれた他人のコミット（README）が手元の origin/main に入っていても、自分のコミットだけを見て通る', async () => {
    const w2 = await makeWorld();
    w2.rivalPush({ 'README.md': '他人が変えた\n' }, 'rival 1');
    w2.git(w2.work, 'fetch', 'origin');
    put(w2, ROSTER, NEW_ROSTER_TEXT);
    w2.git(w2.work, 'add', '--', ROSTER);
    w2.git(w2.work, 'commit', '-m', 'own');
    expect(await checkRange(w2.makeGit(), RANGE)).toEqual({ ok: true });
  }, T);
});

// G22（陽性）：G3〜G8 の確かめを関数にまとめ、本物の守りに「細工した git」を渡した偽の守りでは、その確かめが外れることを示す
describe('G22 守りの道具が効く（偽の守りでは G3〜G8 の確かめが外れる）', () => {
  const G3_G8 = ['G3', 'G4', 'G5', 'G6a', 'G6b', 'G7a', 'G7b', 'G8a', 'G8b'];
  // 確かめの関数：場面を作って守りを呼び、狙いの理由で止まることを確かめる（外れると AssertionError）
  async function verify(id, guard) {
    const sc = scenario(id);
    const r = await runGuardCase(w, sc, guard);
    expect(r).toEqual({ ok: false, reason: sc.reason });
  }
  const keep = (p) => p === ROSTER || p.startsWith(`${IMG_DIR}/`);
  const filterNameStatus = (out) => {
    const t = out.split('\0');
    const res = [];
    for (let i = 0; i + 1 < t.length; i += 2) if (keep(t[i + 1])) res.push(t[i], t[i + 1]);
    return res.length ? `${res.join('\0')}\0` : '';
  };
  const filterPorcelain = (out) =>
    out
      .split('\0')
      .filter(Boolean)
      .filter((e) => keep(e.slice(3)))
      .map((e) => `${e}\0`)
      .join('');
  // 偽1：許可リストを緩めた（名簿と画像のフォルダ以外の行を git の出力から落とす＝他のファイルを通す）
  const fake1 = (git) => async (args, opts) => {
    const r = await git(args, opts);
    if (args.includes('diff')) return { ...r, stdout: filterNameStatus(r.stdout) };
    if (args.includes('status')) return { ...r, stdout: filterPorcelain(r.stdout) };
    return r;
  };
  // 偽2：git の出力を読まず常に空とみなす
  const fake2 = () => async () => ({ code: 0, stdout: '', stderr: '' });

  test('偽1（他のファイルを通す）：他のファイルが絡む G3・G4・G5 の確かめが外れる', async () => {
    for (const id of ['G3', 'G4', 'G5']) {
      await expect(verify(id, (git) => checkStaged(fake1(git)))).rejects.toMatchObject({ name: 'AssertionError' });
    }
  }, T);
  test('偽2（git の出力をいつも空とみなす）：G3〜G8 のすべての確かめが外れる', async () => {
    for (const id of G3_G8) {
      await expect(verify(id, (git) => checkStaged(fake2(git)))).rejects.toMatchObject({ name: 'AssertionError' });
    }
  }, T);
});
