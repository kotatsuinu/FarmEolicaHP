// 段3 の道具：本物の git を一時フォルダの中だけで動かす「小さな世界」
//  ・bare のリモート（main）＋種まき＋作業用の複製（work）＋先を越す役の複製（rival）
//  ・git の全体設定は使わない（この PC の core.autocrlf=true・init.defaultBranch=master を避ける）
//  ・HP の作業フォルダ（D:/GitHub/FarmEolicaHP）の git には一切向けない
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { makeGit } from '../../../scripts/note_map/git.mjs';
import { webp } from './bytes.mjs';
import { mkTmp } from './tmp.mjs';

// 手で書いた定数（実装の定数から写さない）
export const ROSTER = 'src/data/note_map_articles.json';
export const IMG_DIR = 'public/images/note-map';
export const COMMIT_MESSAGE = 'Update note map';
export const EXISTING_IMG = 'na619a27af7e6.webp'; // 種まきに入れる既存の画像（会議の議事録 ①）
export const OLD_ROSTER_TEXT = '{"asOf":"2026-12-17"}\n';
export const NEW_ROSTER_TEXT = '{"asOf":"2026-12-18"}\n';

export function defaultFiles() {
  return {
    'README.md': '# 試しのリポジトリ\n',
    [ROSTER]: OLD_ROSTER_TEXT,
    [`${IMG_DIR}/${EXISTING_IMG}`]: webp(300),
  };
}

export function makeGitEnv(root) {
  const cfg = path.join(root, 'gitconfig_test').replace(/\\/g, '/');
  fs.writeFileSync(
    cfg,
    ['[user]', '\tname = Test Runner', '\temail = test@example.invalid', '[core]', '\tautocrlf = false', '[init]', '\tdefaultBranch = main', '[commit]', '\tgpgsign = false', ''].join('\n'),
  );
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: cfg, GIT_TERMINAL_PROMPT: '0' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'NODE_OPTIONS']) delete env[k];
  return env;
}

// 失敗で投げる git（文字列で返す・前後の空白は落とす）
export function runGit(env, dir, ...args) {
  const r = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`テストの道具の git が失敗: git ${args.join(' ')} (${r.status}) ${r.stderr}`);
  return r.stdout.trim();
}
export function runGitBuf(env, dir, ...args) {
  const r = spawnSync('git', args, { cwd: dir, env });
  if (r.status !== 0) throw new Error(`テストの道具の git が失敗: git ${args.join(' ')} (${r.status}) ${String(r.stderr)}`);
  return r.stdout;
}

export function writeFiles(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
}
export const put = (w, rel, content) => {
  writeFiles(w.work, { [rel]: content });
  return path.join(w.work, rel);
};

export async function makeWorld({ files = defaultFiles() } = {}) {
  const root = await mkTmp('gw');
  const env = makeGitEnv(root);
  const g = (dir, ...a) => runGit(env, dir, ...a);
  const remote = path.join(root, 'remote.git');
  fs.mkdirSync(remote);
  g(remote, 'init', '--bare', '-b', 'main');
  const seed = path.join(root, 'seed');
  fs.mkdirSync(seed);
  g(seed, 'init', '-b', 'main');
  writeFiles(seed, files);
  g(seed, 'add', '-A');
  g(seed, 'commit', '-m', 'seed');
  g(seed, 'remote', 'add', 'origin', remote);
  g(seed, 'push', 'origin', 'main');
  const seedSha = g(seed, 'rev-parse', 'HEAD');
  const work = path.join(root, 'work');
  const rival = path.join(root, 'rival');
  g(root, 'clone', remote, 'work');
  g(root, 'clone', remote, 'rival');

  const w = {
    root,
    remote,
    work,
    rival,
    env,
    seedSha,
    git: (dir, ...a) => g(dir, ...a),
    makeGit: (opts = {}) => makeGit({ cwd: work, env, ...opts }),
    headSha: () => g(work, 'rev-parse', 'HEAD'),
    remoteSha: () => g(remote, 'rev-parse', 'refs/heads/main'),
    remoteRevs: () => g(remote, 'rev-list', 'refs/heads/main').split('\n').filter(Boolean), // 新しい順
    remoteSubjects: () => g(remote, 'log', '--format=%s', 'refs/heads/main').split('\n').filter(Boolean),
    // 2つのコミットの間の変更を「M path」の文字列の並びにする（並べ替え済み）
    remoteChanges: (a, b) =>
      g(remote, 'diff', '--name-status', '--no-renames', a, b)
        .split('\n')
        .filter(Boolean)
        .map((l) => l.replace('\t', ' '))
        .sort(),
    commitChanges: (sha) =>
      g(remote, 'diff-tree', '--no-commit-id', '--name-status', '-r', '--no-renames', sha)
        .split('\n')
        .filter(Boolean)
        .map((l) => l.replace('\t', ' '))
        .sort(),
    remoteFile: (rel, ref = 'refs/heads/main') => runGitBuf(env, remote, 'show', `${ref}:${rel}`),
    // 先を越す：rival が最新のリモートの上に1コミット積んで push する。積んだコミットの sha を返す
    rivalPush(changes, message = 'rival') {
      g(rival, 'fetch', 'origin');
      g(rival, 'reset', '--hard', 'refs/remotes/origin/main');
      writeFiles(rival, changes);
      g(rival, 'add', '-A');
      g(rival, 'commit', '-m', message);
      g(rival, 'push', 'origin', 'HEAD:refs/heads/main');
      return g(rival, 'rev-parse', 'HEAD');
    },
    // 作業用に1コミット足す（自分より前の「他のコミット」を作る）
    commitInWork(changes, message = 'work extra') {
      writeFiles(work, changes);
      g(work, 'add', '-A');
      g(work, 'commit', '-m', message);
      return g(work, 'rev-parse', 'HEAD');
    },
    // 作業用を最新のリモートの状態へ戻す（索引が壊れていても戻る）
    reset() {
      fs.rmSync(path.join(work, '.git', 'index'), { force: true });
      fs.rmSync(path.join(work, '.git', 'index.lock'), { force: true });
      g(work, 'reset', '--hard', 'refs/remotes/origin/main');
      g(work, 'clean', '-fdx');
    },
    rebaseInProgress() {
      return ['rebase-merge', 'rebase-apply'].some((n) => {
        const p = g(work, 'rev-parse', '--git-path', n);
        return fs.existsSync(path.resolve(work, p));
      });
    },
  };
  return w;
}

// git を包む：呼ばれた引数を全部記録し、push・fetch の直前に好きな動きを差し込める
export function wrapGit(inner, { beforePush, beforeFetch } = {}) {
  const calls = [];
  let pushes = 0;
  let fetches = 0;
  const fn = async (args, opts) => {
    calls.push([...args]);
    if (args.includes('push')) {
      pushes += 1;
      if (beforePush) await beforePush(pushes);
    }
    if (args.includes('fetch')) {
      fetches += 1;
      if (beforeFetch) await beforeFetch(fetches);
    }
    return inner(args, opts);
  };
  fn.calls = calls;
  fn.pushCalls = () => calls.filter((a) => a.includes('push'));
  fn.fetchCalls = () => calls.filter((a) => a.includes('fetch'));
  return fn;
}

// push の直前に rival が先を越す（times 回まで）。積んだコミットは rivals に残る
export function racer(w, { times, change = (n) => ({ [`docs/rival_${n}.txt`]: `rival ${n}\n` }) }) {
  const rivals = [];
  return {
    rivals,
    beforePush: async (n) => {
      if (n <= times) rivals.push(w.rivalPush(change(n), `rival ${n}`));
    },
  };
}

// 強制 push の指定が無いこと（--force・-f・--force-with-lease・先頭 + の指定）
export function forceArgs(calls) {
  return calls
    .filter((a) => a.includes('push'))
    .flatMap((a) => a.filter((x) => /^--force/.test(x) || x === '-f' || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(x) || x.startsWith('+')));
}

export function makeLogger() {
  const logs = { info: [], warn: [], error: [] };
  const ordered = [];
  const mk = (k) => (m) => {
    logs[k].push(String(m));
    ordered.push([k, String(m)]);
  };
  return { info: mk('info'), warn: mk('warn'), error: mk('error'), logs, ordered };
}
