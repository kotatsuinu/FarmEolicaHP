// 知識の木：本番の入口（毎朝の自動実行から起動する）
// 置き場所はこのファイルの位置から決める。止まったら終了コード1・標準エラーに約束の1行だけを出す（スタックトレース・例外の本文・鍵は出さない）
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IMAGES_REL_DIR, ROSTER_REL_PATH } from './note_map/config.mjs';
import { createGitPublisher } from './note_map/publish.mjs';
import { parseRemoveIds, runNoteMapSync } from './note_map/run.mjs';
import { fetchDocsSource, resolveSourceBaseDir } from './note_map/source.mjs';

const repoDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const outPath = path.join(repoDir, ROSTER_REL_PATH);
const imagesDir = path.join(repoDir, IMAGES_REL_DIR);

// 部品のログ（種類と数だけの短い文）を GitHub の注釈の形で出す
const logger = {
  info: (m) => console.log(m),
  warn: (m) => console.log(`::warning::${m}`),
  error: (m) => console.error(`::error::${m}`),
};

async function main() {
  const env = process.env;
  const result = await runNoteMapSync({
    now: new Date(),
    loadSource: () => fetchDocsSource({ token: env.DOCS_READ_TOKEN, baseDir: resolveSourceBaseDir(env) }),
    outPath,
    imagesDir,
    removeIds: parseRemoveIds(env.NOTE_MAP_REMOVE_IDS),
    publish: createGitPublisher({ repoDir, logger }),
    logger,
  });
  return result.exitCode;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch(() => {
    logger.error('note_map stopped reason=unexpected_error');
    process.exitCode = 1;
  });
