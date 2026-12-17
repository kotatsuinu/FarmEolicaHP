// 通し（runNoteMapSync）を「本物の publish・本物の git（bare リモート）」で1回流す道具（段3）
// 作業用の複製の中に名簿（前日分）と画像のフォルダを置き、正本と配信は偽。リモートの main を後から読む
import path from 'node:path';
import { runNoteMapSync } from '../../../scripts/note_map/run.mjs';
import { createGitPublisher } from '../../../scripts/note_map/publish.mjs';
import { webp } from './bytes.mjs';
import { defaultFeedMap, makeFetchFeed } from './feeds.mjs';
import { IMG_DIR, ROSTER, makeLogger, makeWorld, wrapGit } from './git_world.mjs';
import { base } from './roster.mjs';
import { NOW, prevRoster, realIo, stringify } from './run_env.mjs';
import { fsLoadSource, sourceTexts } from './source.mjs';

export const PREV_TEXT = stringify(prevRoster('2026-12-17'));

// o：{ now, previousText, hpImages:{名前:Buffer}, source:{articlesText,structureText,thumbs}, feedOverrides, removeIds }
export async function runGitCase(o = {}) {
  const files = { 'README.md': '# 試しのリポジトリ\n', [ROSTER]: o.previousText ?? PREV_TEXT };
  for (const [n, b] of Object.entries(o.hpImages ?? {})) files[`${IMG_DIR}/${n}`] = b;
  if (!o.hpImages) files[`${IMG_DIR}/na619a27af7e6.webp`] = webp(300);
  const w = await makeWorld({ files });
  const logger = makeLogger();
  const git = wrapGit(w.makeGit());
  const publish = createGitPublisher({ repoDir: w.work, git, logger });
  const outPath = path.join(w.work, ROSTER);
  const imagesDir = path.join(w.work, IMG_DIR);
  const loadSource = () => fsLoadSource({ ...sourceTexts(base()), ...(o.source ?? {}) });
  const fetchFeed = makeFetchFeed({ ...defaultFeedMap(), ...(o.feedOverrides ?? {}) });
  const args = { now: o.now ?? NOW, loadSource, fetchFeed, outPath, imagesDir, publish, logger, io: realIo };
  if (o.removeIds !== undefined) args.removeIds = o.removeIds;
  const result = await runNoteMapSync(args);
  return { w, result, logger, logs: logger.logs, ordered: logger.ordered, git, outPath, imagesDir };
}
