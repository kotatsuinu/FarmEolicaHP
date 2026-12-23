// 知識の木 段10：毎朝の自動実行（.github/workflows/note_map_sync.yml）の「書き方」を確かめる道具（あらすじ §15.1 A1〜A10）
// 行と字下げの読み取りは出荷予報の道具を共用する。各 check* は「約束を破っている点」の配列を返す。空配列＝約束どおり
// コミット・push・許可リストの検査・3日見張りは入口の中（段3 で確かめ済み）なので、ワークフローの側は
// 「名前の設定 → 入口を1回呼ぶ」だけ。ワークフローに git add・commit・push を書いたら、許可リストの検査を通らない道ができるので赤にする
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTriggers, cleanLines, envLinesOfStep, indentOf, runLinesOfStep, splitSteps, topBlock } from '../../shipment_forecast/helpers/workflow_shape.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const WORKFLOW_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'note_map_sync.yml');
export const FORECAST_WORKFLOW_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'shipment_forecast_sync.yml');

// 手で書いた期待値（日本時間 6:00 ＝ UTC 21:00 の前日）
export const EXPECTED_CRON = '0 21 * * *';
export const KEY = 'DOCS_READ_TOKEN';
export const ENTRY_COMMAND = 'node scripts/note_map_sync.mjs';

// NOTE_MAP_WORKFLOW_PATH はわざと壊した写しで赤になるかを見るときだけ使う
export function readWorkflowText(p = process.env.NOTE_MAP_WORKFLOW_PATH || WORKFLOW_PATH) {
  if (!fs.existsSync(p)) throw new Error(`ワークフローのファイルが無い: ${p}`); // 飛ばさず赤にする
  return fs.readFileSync(p, 'utf8');
}

const stepsOf = (text) => splitSteps(cleanLines(text));
const allRun = (text) => stepsOf(text).flatMap(runLinesOfStep);
const isEntryStep = (s) => runLinesOfStep(s).some((l) => l.includes('note_map_sync'));

// A1 起動
export const checkStart = (text, { forbiddenCron } = {}) => checkTriggers(text, { expectedCron: EXPECTED_CRON, forbiddenCron });

// A3 同時に2つ走らない
export function checkConcurrency(text) {
  const b = topBlock(cleanLines(text), 'concurrency');
  if (!b) return ['最上位の concurrency が無い'];
  const v = [];
  const body = b.body.map((l) => l.trim());
  if (!body.some((l) => /^group\s*:\s*['"]?note-map-sync['"]?$/.test(l))) v.push('group が note-map-sync でない');
  if (!body.some((l) => /^cancel-in-progress\s*:\s*false$/.test(l))) v.push('cancel-in-progress: false が無い');
  return v;
}

// A4 打ち切り（ジョブに1つ・1〜10分）
export function checkTimeout(text) {
  const t = cleanLines(text).map((l) => l.match(/^\s*timeout-minutes\s*:\s*(.*)$/)).filter(Boolean).map((m) => m[1].trim());
  if (t.length !== 1) return [`timeout-minutes が ${t.length} 個（1個のはず）`];
  return /^\d+$/.test(t[0]) && Number(t[0]) >= 1 && Number(t[0]) <= 10 ? [] : [`timeout-minutes が ${t[0]}（1〜10 のはず）`];
}

// A6・A9 ワークフローの側で git の書き込みをしない（入口の守りを通らない道を作らない）。許す git は名前とメールの設定だけ
export function checkNoGitWrite(text) {
  const v = [];
  for (const l of allRun(text)) if (/\bgit\b/.test(l) && !/^git config user\.(name|email) '[^'$`]+'$/.test(l)) v.push(`許していない git: ${l}`);
  return v;
}

// A7 失敗を握り潰さない
export function checkFailureNotSwallowed(text) {
  const v = [];
  for (const l of cleanLines(text)) {
    if (/continue-on-error/.test(l)) v.push(`continue-on-error: ${l.trim()}`);
    if (/^\s*(?:- )?if\s*:/.test(l)) v.push(`条件つきの手順: ${l.trim()}`);
    if (/^\s*(?:- )?shell\s*:/.test(l)) v.push(`shell の指定（-e が外れうる）: ${l.trim()}`);
    if (/^\s*(?:- )?run\s*:\s*>/.test(l)) v.push(`run の折り返し: ${l.trim()}`);
  }
  for (const l of allRun(text)) if (/\|\||;|&|\bset\s+\+e\b|\bexit\b|^if\b|^!/.test(l)) v.push(`失敗を隠せる書き方: ${l}`);
  return v;
}

// A8 鍵は入口の手順の env の1行だけ。run の中に差し込み（${{ }}）・表示の命令を書かない
export function checkKey(text) {
  const v = [];
  const lines = cleanLines(text);
  const okKey = new RegExp(`^${KEY}\\s*:\\s*\\$\\{\\{\\s*secrets\\.${KEY}\\s*\\}\\}$`);
  const okRemove = /^NOTE_MAP_REMOVE_IDS\s*:\s*\$\{\{\s*inputs\.remove_ids\s*\}\}$/;
  const entry = stepsOf(text).filter(isEntryStep);
  const env = entry.length === 1 ? envLinesOfStep(entry[0]) : [];
  if (env.filter((l) => okKey.test(l)).length !== 1) v.push('入口の手順の env に鍵の1行が無い');
  if (env.filter((l) => okRemove.test(l)).length !== 1) v.push('入口の手順の env に「消す識別」の1行が無い');
  for (const l of env) if (!okKey.test(l) && !okRemove.test(l)) v.push(`入口の env に余分な行: ${l}`);
  const secretLines = lines.filter((l) => /\bsecrets\b/i.test(l));
  if (secretLines.length !== 1) v.push(`secrets が ${secretLines.length} か所（1か所のはず）`);
  if (lines.filter((l) => /^\s*(?:- )?env\s*:/.test(l)).length !== 1) v.push('env が入口の手順以外にもある');
  if (lines.some((l) => /ACTIONS_(STEP|RUNNER)_DEBUG/.test(l))) v.push('デバッグ出力の指定がある');
  for (const l of allRun(text)) {
    if (/\$\{\{/.test(l)) v.push(`run の中に差し込み: ${l}`);
    if (/\b(echo|cat|printf|tee|printenv|env)\b|\bset\s+-/.test(l)) v.push(`表示しうる命令: ${l}`);
  }
  return v;
}

// A10 手順の並び：取り出し → Node → 名前とメール → 入口（最後・1回）。3日見張りだけの手順などを前後に足さない
export function checkSteps(text) {
  const kinds = stepsOf(text).map((s) => {
    const uses = s.map((l) => l.match(/^\s*(?:- )?uses\s*:\s*(\S+)$/)).find(Boolean)?.[1];
    const run = runLinesOfStep(s);
    if (uses) return /^actions\/(checkout|setup-node)@v\d+$/.test(uses) ? uses.replace(/@.*/, '') : `知らない部品 ${uses}`;
    if (run.length === 1 && run[0] === ENTRY_COMMAND) return 'entry';
    if (run.length === 2 && /^git config user\.name '/.test(run[0]) && /^git config user\.email '/.test(run[1])) return 'identity';
    return `知らない手順 ${run.join(' / ')}`;
  });
  const want = ['actions/checkout', 'actions/setup-node', 'identity', 'entry'];
  const v = JSON.stringify(kinds) === JSON.stringify(want) ? [] : [`手順の並びが約束と違う: ${kinds.join(' → ')}`];
  const jobs = topBlock(cleanLines(text), 'jobs');
  const childIndent = jobs?.body.length ? Math.min(...jobs.body.map(indentOf)) : 0;
  const n = jobs ? jobs.body.filter((l) => indentOf(l) === childIndent).length : 0;
  if (n !== 1) v.push(`ジョブが ${n} 個（1個のはず）`);
  return v;
}
