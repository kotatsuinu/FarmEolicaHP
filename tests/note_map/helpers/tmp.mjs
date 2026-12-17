// 一時フォルダ（afterAll で片付ける。リポジトリの中には書かない）
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const roots = [];
export async function mkTmp(label = 't') {
  const d = await fsp.mkdtemp(path.join(os.tmpdir(), `note_map_test_${label}-`));
  roots.push(d);
  return d;
}
export async function cleanupTmp() {
  while (roots.length) await fsp.rm(roots.pop(), { recursive: true, force: true });
}
// フォルダの中身を {相対パス: base64} にする（無いフォルダは {}）。変わっていないことの確かめ用
export async function tree(dir) {
  const out = {};
  async function walk(d, pre) {
    let ents;
    try {
      ents = await fsp.readdir(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p, `${pre}${e.name}/`);
      else out[`${pre}${e.name}`] = (await fsp.readFile(p)).toString('base64');
    }
  }
  await walk(dir, '');
  return out;
}
