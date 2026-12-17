// 通し（runNoteMapSync）の道具：一時フォルダに「前の名簿・画像のフォルダ・正本・偽の配信・偽の publish」を作って1回流す
import fsp from 'node:fs/promises';
import path from 'node:path';
import { runNoteMapSync } from '../../../scripts/note_map/run.mjs';
import { base } from './roster.mjs';
import { defaultFeedMap, makeFetchFeed } from './feeds.mjs';
import { fsLoadSource, sourceTexts } from './source.mjs';
import { mkTmp, tree } from './tmp.mjs';

export const realIo = { ...fsp };
export const NOW = new Date('2026-12-17T21:00:00Z'); // 日本時間 12-18 06:00 ＝ asOf 2026-12-18
export const ASOF = '2026-12-18';
export const GENERATED_AT = '2026-12-18T06:00:00+09:00';

export const stringify = (r) => JSON.stringify(r, null, 2) + '\n';

// 前の日の名簿（最初の35本の名簿の日付だけ動かす。ほかの読みものの最後に取れた日も同じ日にする）
export function prevRoster(asOf, fetchedOn = asOf) {
  const r = base();
  r.asOf = asOf;
  r.generatedAt = `${asOf}T06:00:12+09:00`;
  for (const o of r.others) o.fetchedOn = fetchedOn;
  return r;
}

// 偽の publish：書いた名簿（と足した画像）を「リモート」役の一時フォルダへ写す
export function makeFakePublish(remoteDir, calls) {
  return async ({ outPath, addedImages }) => {
    calls.push({ outPath, addedImages: [...(addedImages ?? [])] });
    await fsp.mkdir(path.join(remoteDir, 'images'), { recursive: true });
    await fsp.copyFile(outPath, path.join(remoteDir, 'note_map.json'));
    for (const p of addedImages ?? []) await fsp.copyFile(p, path.join(remoteDir, 'images', path.basename(p)));
  };
}

// o：{ now, previousText, imagesPre, source:{articlesText,structureText,thumbs,omit}, loadSource, feedOverrides, fetchFeed,
//      removeIds, io, publish }
export async function runCase(o = {}) {
  const root = await mkTmp('run');
  const outDir = path.join(root, 'data');
  const outPath = path.join(outDir, 'note_map.json');
  const imagesDir = path.join(root, 'public', 'images', 'note-map');
  const remoteDir = path.join(root, 'remote');
  await fsp.mkdir(outDir, { recursive: true });
  if (o.previousText !== undefined && o.previousText !== null) await fsp.writeFile(outPath, o.previousText);
  if (o.imagesPre) {
    await fsp.mkdir(imagesDir, { recursive: true });
    for (const [n, b] of Object.entries(o.imagesPre)) await fsp.writeFile(path.join(imagesDir, n), b);
  }
  const logs = { info: [], warn: [], error: [] };
  const ordered = [];
  const logger = {
    info: (m) => (logs.info.push(String(m)), ordered.push(['info', String(m)])),
    warn: (m) => (logs.warn.push(String(m)), ordered.push(['warn', String(m)])),
    error: (m) => (logs.error.push(String(m)), ordered.push(['error', String(m)])),
  };
  const publishCalls = [];
  const publish = 'publish' in o ? o.publish : makeFakePublish(remoteDir, publishCalls);
  const loadSource = o.loadSource ?? (() => fsLoadSource({ ...sourceTexts(base()), ...(o.source ?? {}) }));
  const fetchFeed = o.fetchFeed ?? makeFetchFeed({ ...defaultFeedMap(), ...(o.feedOverrides ?? {}) });
  const args = { now: o.now ?? NOW, loadSource, fetchFeed, outPath, imagesDir, publish, logger, io: o.io ?? realIo };
  if (o.removeIds !== undefined) args.removeIds = o.removeIds;
  const imagesBefore = await tree(imagesDir);
  const result = await runNoteMapSync(args);
  const readOrNull = async (p) => fsp.readFile(p, 'utf8').then((t) => t, () => null);
  return {
    result,
    logs,
    ordered,
    allLogs: [...logs.info, ...logs.warn, ...logs.error],
    outText: await readOrNull(outPath),
    outFiles: (await fsp.readdir(outDir)).sort(),
    imagesBefore,
    imagesAfter: await tree(imagesDir),
    remoteText: await readOrNull(path.join(remoteDir, 'note_map.json')),
    publishCalls,
    outPath,
    imagesDir,
    root,
  };
}

// 結果の木の比べ用：asOf・generatedAt・ほかの読みものの最後に取れた日を揃える
export function normalizeDates(roster) {
  const r = structuredClone(roster);
  r.asOf = 'X';
  r.generatedAt = 'X';
  for (const o of r.others) o.fetchedOn = 'X';
  return r;
}
