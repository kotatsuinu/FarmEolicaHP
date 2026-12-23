// 本番の入口（scripts/note_map_sync.mjs）をそのまま起動して通す道具
// 入口は自分の位置から名簿・画像の置き場所を決めるので、scripts/ を丸ごと写したものを「種まきのコミット」に入れた
// 小さなリポジトリ（bare のリモート＋作業用の複製）を一時フォルダに作り、作業用の複製の中で起動する。偽の世界は preload_fake_world.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { webp } from './bytes.mjs';
import { defaultFeedMap } from './feeds.mjs';
import { IMG_DIR, ROSTER, makeWorld } from './git_world.mjs';
import { ID, base } from './roster.mjs';
import { PREV_TEXT } from './run_git_env.mjs';
import { TOKEN, sourceTexts } from './source.mjs';
import { mkTmp } from './tmp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HP_ROOT = path.join(HERE, '..', '..', '..');
const PRELOAD = path.join(HERE, 'preload_fake_world.mjs');
export const EXISTING = `${ID.giji1}.webp`;

function readTree(dir, rel = '') {
  const out = {};
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) Object.assign(out, readTree(dir, r));
    else out[r] = fs.readFileSync(path.join(dir, r));
  }
  return out;
}

// opts: now(ISO)・tz・feedOverrides({url:{status,text}})・articlesText・token（null で環境変数を消す・'' で空）・
//       extraEnv・runnerTempInside(true で RUNNER_TEMP を作業用の中にする)・removeIds
// 世界の用意だけ（段10 の「ワークフローの手順で通す」と共用する）
export async function prepareEntry(opts = {}) {
  const scripts = readTree(HP_ROOT, 'scripts');
  const files = { 'README.md': '# 試しのリポジトリ\n', [ROSTER]: PREV_TEXT, [`${IMG_DIR}/${EXISTING}`]: webp(300), ...scripts };
  const w = await makeWorld({ files });
  const outside = await mkTmp('entry-world');
  const runnerTemp = opts.runnerTempInside ? path.join(w.work, '_runner_tmp') : path.join(outside, 'runner_temp');
  fs.mkdirSync(runnerTemp, { recursive: true });
  const logFile = path.join(outside, 'fetch_log.jsonl');
  const configFile = path.join(outside, 'config.json');
  const src = sourceTexts(base());
  fs.writeFileSync(
    configFile,
    JSON.stringify({
      nowIso: opts.now ?? '2026-12-17T21:00:00Z',
      logFile,
      token: TOKEN,
      files: { 'articles.json': opts.articlesText ?? src.articlesText, 'structure.json': src.structureText },
      thumbsBase64: {},
      feeds: { ...defaultFeedMap(), ...(opts.feedOverrides ?? {}) },
    }),
  );
  const env = { ...w.env, TZ: opts.tz ?? 'UTC', FAKE_WORLD_CONFIG: configFile, RUNNER_TEMP: runnerTemp };
  delete env.DOCS_READ_TOKEN;
  delete env.NOTE_MAP_REMOVE_IDS;
  const token = opts.token === undefined ? TOKEN : opts.token;
  if (token !== null) env.DOCS_READ_TOKEN = token;
  if (opts.removeIds !== undefined) env.NOTE_MAP_REMOVE_IDS = opts.removeIds;
  Object.assign(env, opts.extraEnv ?? {});

  return { w, env, runnerTemp, logFile, preload: pathToFileURL(PRELOAD).href };
}

export async function runEntry(opts = {}) {
  const { w, env, runnerTemp, logFile, preload } = await prepareEntry(opts);
  const rosterBefore = fs.readFileSync(path.join(w.work, ROSTER));
  const r = spawnSync(process.execPath, ['--import', preload, path.join(w.work, 'scripts', 'note_map_sync.mjs')], {
    cwd: w.work,
    env,
    encoding: 'utf8',
    timeout: 90_000,
  });
  const fetchLog = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return {
    w,
    code: r.status,
    signal: r.signal,
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    output: `${r.stdout ?? ''}\n${r.stderr ?? ''}`,
    fetchLog,
    runnerTemp,
    rosterBefore,
    rosterAfter: fs.readFileSync(path.join(w.work, ROSTER)),
    remoteRoster: () => JSON.parse(w.remoteFile(ROSTER).toString('utf8')),
  };
}
