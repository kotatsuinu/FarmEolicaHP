// サイトの写しを一時フォルダに作って、本物の組み立てを流す（出荷予報の差し替え W-1〜W-6。知識の木の note_map_build と同じやり方）。
// ・商品ページや写真を見本に置き換えて試すため、本物の src/・public/ には何も書かない
// ・node_modules は写さずジャンクションで借りる。片付けは必ずジャンクションを先に外す（中身ごと消す事故を防ぐ）
// ・時計と通信は固定する（still_world）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNode } from './run_node.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STILL_WORLD = new URL('./still_world.mjs', import.meta.url).href;
const COPIED = ['src', 'public', 'scripts', 'astro.config.mjs', 'tailwind.config.mjs', 'package.json'];

export function copySite() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-site-copy-'));
  const site = path.join(work, 'site');
  fs.mkdirSync(site);
  for (const name of COPIED) fs.cpSync(path.join(ROOT, name), path.join(site, name), { recursive: true });
  const link = path.join(site, 'node_modules');
  fs.symlinkSync(path.join(ROOT, 'node_modules'), link, 'junction');

  let seq = 0;
  return {
    site,
    /** 予報のデータを渡して組み立てる。{ status, output, outDir } */
    async build(forecast) {
      const n = ++seq;
      const dataFile = path.join(work, `data${n}.json`);
      fs.writeFileSync(dataFile, JSON.stringify(forecast));
      const env = {
        ...process.env,
        FORECAST_DATA_FILE: dataFile,
        NOTE_MAP_DATA_FILE: path.join(work, 'no_such_note_map.json'),
        NODE_OPTIONS: `--import=${STILL_WORLD}`,
      };
      // vitest が足す設定を引き継ぐと、本番と違う形で組み立てられる
      for (const k of ['FORECAST_PREVIEW', 'NODE_ENV', 'MEMBERSHIP_PUBLISHED', 'TEST', 'MODE', 'PROD', 'DEV', 'SSR', 'BASE_URL']) delete env[k];
      for (const k of Object.keys(env)) if (k.startsWith('VITEST')) delete env[k];
      const outDir = path.join(work, `dist${n}`);
      return { ...(await runNode([path.join(link, 'astro', 'astro.js'), 'build', '--outDir', outDir], { cwd: site, env })), outDir };
    },
    remove() {
      if (fs.existsSync(link)) fs.unlinkSync(link);
      if (fs.existsSync(link)) throw new Error(`ジャンクションを外せないので片付けない: ${link}`);
      fs.rmSync(work, { recursive: true, force: true });
    },
  };
}
