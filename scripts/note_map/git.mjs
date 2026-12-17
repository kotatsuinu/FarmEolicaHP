// git の呼び出し口：シェルを通さず（spawn・引数は配列）、結果を { code, stdout, stderr } で返す。
// 起動できない・終了コードが0以外（allowFail でないとき）は NoteMapStop(git_failed)。例外の文に git の出力・パスを入れない
import { spawn } from 'node:child_process';
import { NOTE_MAP_PUBLISH_STOP_REASONS as P, NoteMapStop } from './errors.mjs';

const fail = () => new NoteMapStop(P.git_failed, P.git_failed);

// opts.binary: true なら stdout を Buffer で返す（画像の中身を読むとき）。既定は utf8 の文字列
export function makeGit({ cwd, gitBin = 'git', env = process.env } = {}) {
  const childEnv = { ...env, GIT_TERMINAL_PROMPT: '0' };
  return async function git(args, { allowFail = false, binary = false } = {}) {
    const result = await new Promise((resolve, reject) => {
      let child;
      try {
        child = spawn(gitBin, args, { cwd, env: childEnv, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) {
        reject(e);
        return;
      }
      const out = [];
      const err = [];
      child.stdout.on('data', (d) => out.push(d));
      child.stderr.on('data', (d) => err.push(d));
      child.on('error', reject);
      child.on('close', (code) => {
        const stdoutBuf = Buffer.concat(out);
        resolve({
          code: code ?? -1,
          stdout: binary ? stdoutBuf : stdoutBuf.toString('utf8'),
          stderr: Buffer.concat(err).toString('utf8'),
        });
      });
    }).catch(() => {
      throw fail(); // 起動できない（ENOENT など）。理由だけ
    });
    if (result.code !== 0 && !allowFail) throw fail();
    return result;
  };
}
