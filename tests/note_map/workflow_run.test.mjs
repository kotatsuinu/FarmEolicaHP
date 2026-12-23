// 知識の木 段10 A12：実物の note_map_sync.yml の手順（run と env）をそのまま順に走らせて一周する
// GitHub の実行環境に寄せる：最新の1コミットだけの浅い複製・git の名前とメールの設定なし・鍵は手順の env からだけ渡る
// 正本と配信は偽の世界（段0 の写し）、リモートは一時フォルダの bare。note・GitHub・本番には触らない
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';
import { cleanLines, envLinesOfStep, runLinesOfStep, splitSteps } from '../shipment_forecast/helpers/workflow_shape.mjs';
import { prepareEntry } from './helpers/entry.mjs';
import { AGRIDX_URL, appendItems, readFx } from './helpers/feeds.mjs';
import { ROSTER, writeFiles } from './helpers/git_world.mjs';
import { ID, base } from './helpers/roster.mjs';
import { TOKEN, sourceTexts } from './helpers/source.mjs';
import { cleanupTmp } from './helpers/tmp.mjs';
import { readWorkflowText } from './helpers/workflow_shape.mjs';

afterAll(cleanupTmp);
const T = 180_000;

// Windows では PATH の bash が別物（WSL）のことがあるので、git に付いてくる bash を使う
function bashPath() {
  if (process.platform !== 'win32') return 'bash';
  const p = path.resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe');
  if (!fs.existsSync(p)) throw new Error(`git の bash が無い: ${p}`);
  return p;
}

async function runWorkflow({ secrets = { DOCS_READ_TOKEN: TOKEN }, removeIds = '', beforeRun, ...opts } = {}) {
  const { w, env, preload } = await prepareEntry({ ...opts, token: null });
  // actions/checkout と同じ浅い複製で走らせる（取り直しが浅い履歴でも通ることを見るため）
  w.git(w.root, 'clone', '--depth', '1', '--no-tags', '--branch', 'main', pathToFileURL(w.remote).href, 'job');
  const job = path.join(w.root, 'job');
  const noName = path.join(w.root, 'gitconfig_noname');
  fs.writeFileSync(noName, '[core]\n\tautocrlf = false\n[user]\n\tuseConfigOnly = true\n');
  const jobEnv = { ...env, GIT_CONFIG_GLOBAL: noName, NODE_OPTIONS: `--import ${preload}` };
  for (const k of ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL', 'EMAIL']) delete jobEnv[k];
  beforeRun?.({ w, job });

  const values = { ...Object.fromEntries(Object.entries(secrets).map(([k, v]) => [`secrets.${k}`, v])), 'inputs.remove_ids': removeIds };
  const fill = (s) => s.replace(/\$\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => values[k] ?? ''); // 無い鍵は空文字（GitHub と同じ）
  const rosterBefore = fs.readFileSync(path.join(job, ROSTER));
  let code = null;
  let output = '';
  for (const step of splitSteps(cleanLines(readWorkflowText()))) {
    const lines = runLinesOfStep(step);
    if (lines.length === 0) continue; // 部品（checkout・setup-node）は上の複製で済ませた
    const stepEnv = Object.fromEntries(envLinesOfStep(step).map((l) => [l.slice(0, l.indexOf(':')).trim(), fill(l.slice(l.indexOf(':') + 1).trim())]));
    const r = spawnSync(bashPath(), ['-e', '-c', fill(lines.join('\n'))], { cwd: job, env: { ...jobEnv, ...stepEnv }, encoding: 'utf8', timeout: 90_000 });
    output += `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    code = r.status;
    if (code !== 0) break;
  }
  return { w, code, output, rosterBefore, rosterAfter: fs.readFileSync(path.join(job, ROSTER)), remoteRoster: () => JSON.parse(w.remoteFile(ROSTER).toString('utf8')) };
}

describe('A12 実物の手順で一周する', () => {
  test('ふだんの朝：成功し、自動実行の名前のコミットが1つだけ増え、変わるのは名簿だけ', async () => {
    const r = await runWorkflow();
    expect(r.code, r.output).toBe(0);
    expect(r.w.remoteRevs()).toHaveLength(2);
    expect(r.w.git(r.w.remote, 'log', '-1', '--format=%an <%ae>|%s', 'refs/heads/main')).toBe('github-actions[bot] <github-actions[bot]@users.noreply.github.com>|Update note map');
    expect(r.w.commitChanges(r.w.remoteSha())).toEqual([`M ${ROSTER}`]);
    expect(r.remoteRoster().asOf).toBe('2026-12-18');
    expect(r.remoteRoster().articles).toHaveLength(35);
    expect(r.output).not.toContain(TOKEN);
  }, T);

  test('ほかの自動実行に先を越されても、浅い複製のまま取り直して両方が残る', async () => {
    const r = await runWorkflow({
      beforeRun: ({ w, job }) => {
        // 道具が名簿を作り終えて push する直前に、出荷予報の更新が1つ先に入る（1回だけ）
        writeFiles(w.rival, { 'src/data/shipment_forecast.json': '{"rival":1}\n' });
        w.git(w.rival, 'add', '-A');
        w.git(w.rival, 'commit', '-m', 'rival');
        const slash = (p) => p.replace(/\\/g, '/');
        const hook = `#!/bin/sh\nf="${slash(w.root)}/raced"\nif [ ! -e "$f" ]; then\n  : > "$f"\n  env -u GIT_DIR git -C "${slash(w.rival)}" push -q origin HEAD:refs/heads/main\nfi\nexit 0\n`;
        fs.writeFileSync(path.join(job, '.git', 'hooks', 'pre-push'), hook, { mode: 0o755 });
      },
    });
    expect(r.code, r.output).toBe(0);
    expect(r.output).toMatch(/note_map pushed retries=1/);
    expect(r.w.remoteSubjects()).toEqual(['Update note map', 'rival', 'seed']);
    expect(r.w.remoteFile('src/data/shipment_forecast.json').toString('utf8')).toBe('{"rival":1}\n');
  }, T);

  test('配信が壊れた朝：終了1・前の名簿は1バイトも変わらない・リモートも変わらない', async () => {
    const r = await runWorkflow({ feedOverrides: { [AGRIDX_URL]: { status: 200, text: '<html>メンテナンス中</html>' } } });
    expect(r.code, r.output).toBe(1);
    expect(r.output).toMatch(/::error::note_map stopped reason=feed_invalid/);
    expect(r.rosterAfter.equals(r.rosterBefore)).toBe(true);
    expect(r.w.remoteSha()).toBe(r.w.seedSha);
  }, T);

  test('鍵がまだ無い朝：終了1・理由は「鍵が無い」・リモートは変わらない', async () => {
    const r = await runWorkflow({ secrets: {} });
    expect(r.code, r.output).toBe(1);
    expect(r.output).toMatch(/reason=source_key_missing/);
    expect(r.w.remoteSha()).toBe(r.w.seedSha);
  }, T);

  test('置き場所の無い記事が4日前：失敗扱い（終了1）だが、名簿はリモートに入っている', async () => {
    const text = appendItems(readFx('rss_agridx_20261217.xml'), [{ id: 'n111111111111', title: '新しく公開した記事', pubDate: 'Mon, 14 Dec 2026 10:00:00 +0900' }]);
    const r = await runWorkflow({ feedOverrides: { [AGRIDX_URL]: { status: 200, text } } });
    expect(r.code, r.output).toBe(1);
    expect(r.output).toMatch(/reason=new_unplaced/);
    expect(r.remoteRoster().articles).toHaveLength(36);
  }, T);

  test('手動実行の「消す識別」が道具まで届く：正本から消えた記事は、指定した回だけ消せる（指定なしなら止まる）', async () => {
    const articlesText = JSON.stringify(JSON.parse(sourceTexts(base()).articlesText).filter((a) => a.id !== ID.measure1));
    const without = await runWorkflow({ articlesText });
    expect(without.code, without.output).toBe(1);
    expect(without.w.remoteSha()).toBe(without.w.seedSha);
    const withId = await runWorkflow({ articlesText, removeIds: ID.measure1 });
    expect(withId.code, withId.output).toBe(0);
    expect(withId.remoteRoster().articles).toHaveLength(34);
  }, T);
});
