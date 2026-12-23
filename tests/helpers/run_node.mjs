// 本物の組み立てなど、長くかかる node の命令を流して { status, output } を返す。
// 待つあいだも vitest の返事を止めない。spawnSync で待つと、組み立てが続いて60秒を超えたときに
// 「Timeout calling "onTaskUpdate"」で、全部合格でも赤になり、`npm run test:build` の後ろの層が流れない（2026-12-24）
import { spawn } from 'node:child_process';

export function runNode(args, { cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, env });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (d) => (output += d));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output }));
  });
}
