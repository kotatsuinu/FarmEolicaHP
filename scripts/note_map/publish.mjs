// 本番への入れ方：名簿と新規の画像だけを add → 守り → commit → 守り → push（先を越されたら取り直して最大3回）
// 止まるときは NoteMapStop(<理由>) を投げる（runNoteMapSync がそのまま reason にする）。強制 push はしない
import fs from 'node:fs';
import path from 'node:path';
import { COMMIT_MESSAGE, PUSH_MAX_REBASES } from './config.mjs';
import { NOTE_MAP_PUBLISH_STOP_REASONS as P, NoteMapStop } from './errors.mjs';
import { makeGit } from './git.mjs';
import { checkRange, checkStaged } from './guard_paths.mjs';

const RANGE = 'refs/remotes/origin/main...HEAD';
const REMOTE_MAIN = 'refs/remotes/origin/main';
const stop = (reason) => new NoteMapStop(reason, reason);

// repoDir からの相対パス（区切りは /）。repoDir の外は許可リストの外なので止める
function toRel(repoDir, p) {
  const rel = path.relative(repoDir, p).replace(/\\/g, '/');
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) throw stop(P.other_file_changed);
  return rel;
}

// rebase が途中で止まっているか（rebase-merge か rebase-apply が実在）
async function rebaseInProgress(git, repoDir) {
  for (const name of ['rebase-merge', 'rebase-apply']) {
    const r = await git(['rev-parse', '--git-path', name], { allowFail: true });
    if (r.code !== 0) continue;
    const p = r.stdout.trim();
    if (p && fs.existsSync(path.resolve(repoDir, p))) return true;
  }
  return false;
}

export function createGitPublisher({ repoDir, git = makeGit({ cwd: repoDir }), logger } = {}) {
  return async function publish({ outPath, addedImages = [] } = {}) {
    const paths = [outPath, ...addedImages].map((p) => toRel(repoDir, p));
    await git(['add', '--', ...paths]); // ファイルを指定して足す（-A・. は使わない）

    const staged = await checkStaged(git);
    if (!staged.ok) throw stop(staged.reason);

    await git(['commit', '-m', COMMIT_MESSAGE]);

    let retries = 0;
    for (;;) {
      const range = await checkRange(git, RANGE);
      if (!range.ok) throw stop(range.reason);

      const push = await git(['push', 'origin', 'HEAD:refs/heads/main'], { allowFail: true });
      if (push.code === 0) {
        logger?.info?.(`note_map pushed retries=${retries}`);
        return;
      }
      if (retries >= PUSH_MAX_REBASES) throw stop(P.push_rejected);

      const before = (await git(['rev-parse', REMOTE_MAIN])).stdout.trim();
      await git(['fetch', 'origin', `+refs/heads/main:${REMOTE_MAIN}`]);
      const after = (await git(['rev-parse', REMOTE_MAIN])).stdout.trim();
      if (before === after) throw stop(P.push_failed); // 先を越されたのではない失敗（権限・リモートの拒否）

      const rebase = await git(['rebase', REMOTE_MAIN], { allowFail: true });
      if (rebase.code !== 0) {
        if (await rebaseInProgress(git, repoDir)) {
          await git(['rebase', '--abort'], { allowFail: true });
          throw stop(P.rebase_conflict);
        }
        throw stop(P.git_failed);
      }
      retries += 1;
    }
  };
}
