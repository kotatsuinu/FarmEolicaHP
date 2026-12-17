// 入口（scripts/note_map_sync.mjs）を本物のまま起動するときの「偽の世界」。node --import で先に読み込む。
// ・時計を固定する（new Date()・Date.now() が設定の日時になる）
// ・fetch を差し替える：api.github.com は段2 の makeGithub（正本の偽）、note.com の配信は設定の中身。それ以外は 404。呼び出しは全部ログに残す
// 設定は環境変数 FAKE_WORLD_CONFIG のファイル（JSON）：{ nowIso, logFile, token, files, thumbsBase64, feeds }
import fs from 'node:fs';
import { makeGithub } from './source.mjs';

const cfg = JSON.parse(fs.readFileSync(process.env.FAKE_WORLD_CONFIG, 'utf8'));

const RealDate = Date;
const FIXED = new RealDate(cfg.nowIso).getTime();
class FakeDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(FIXED);
    else super(...args);
  }
  static now() {
    return FIXED;
  }
}
globalThis.Date = FakeDate;

const log = (entry) => fs.appendFileSync(cfg.logFile, `${JSON.stringify(entry)}\n`);
const thumbs = Object.fromEntries(Object.entries(cfg.thumbsBase64 ?? {}).map(([n, b]) => [n, Buffer.from(b, 'base64')]));
const github = makeGithub({ token: cfg.token, files: cfg.files ?? {}, thumbs });

globalThis.fetch = async (input, init = {}) => {
  const url = String(input instanceof Request ? input.url : input);
  const host = new URL(url).hostname;
  if (host === 'api.github.com') {
    log({ kind: 'github', url });
    return github(url, init);
  }
  if (host === 'note.com') {
    log({ kind: 'feed', url });
    const v = (cfg.feeds ?? {})[url];
    return v ? new Response(v.text, { status: v.status }) : new Response('', { status: 404 });
  }
  log({ kind: 'other_host', url });
  return new Response('', { status: 404 });
};
