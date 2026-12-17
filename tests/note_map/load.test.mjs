// 知識の木 段1：ページの読み込み load.ts（あらすじ §6 V21・V22）
// 検査は validate.mjs と同じ部品（片方だけ緩いと、検査を通ったのにビルドが落ちる）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { loadNoteMapFile, resolveNoteMapSettings } from '../../src/lib/noteMap/load.ts';
import { validateRoster } from '../../scripts/note_map/validate.mjs';
import { ID, art, base } from './helpers/roster.mjs';
import { R } from './helpers/reasons.mjs';
import { STOP_CASES, buildCase } from './helpers/stop_cases.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'note-map-load-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
function write(content) {
  const f = path.join(tmp, `roster_${n++}.json`);
  fs.writeFileSync(f, typeof content === 'string' ? content : JSON.stringify(content), 'utf8');
  return f;
}
function loadError(file) {
  try {
    loadNoteMapFile(file);
  } catch (e) {
    return e;
  }
  return null;
}

describe('V21 ページの読み込みと検査が同じ部品', () => {
  test('V21 正しい名簿は両方が通る（読み込みは名簿を返す）', () => {
    expect(validateRoster(base())).toEqual({ ok: true });
    const got = loadNoteMapFile(write(base()));
    expect(got).toEqual(base());
  });
  const cases = STOP_CASES.filter((c) => !c.prev); // 前回の名簿が要るものは load.ts には渡せない（読み込みは1ファイルだけを見る）
  test('V21 前提：読み込みから流せる「止まる」入力が20件以上ある（空振り防止）', () => {
    expect(cases.length).toBeGreaterThanOrEqual(20);
  });
  for (const c of cases) {
    test(`V21 ${c.id} ${c.name} → 検査も読み込みも同じ理由（${c.reason}）で止まる`, () => {
      const roster = buildCase(c);
      const v = validateRoster(roster, c.opts);
      expect(v).toMatchObject({ ok: false, reason: c.reason });
      const err = loadError(write(roster));
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toContain(c.reason);
    });
  }
  test('V21 通る側：検査が通る名簿の変種は読み込みも通る（thumb あり・new あり）', () => {
    const r = base();
    art(r, ID.measure1).thumb = `/images/note-map/${ID.measure1}.webp`;
    expect(validateRoster(r)).toEqual({ ok: true });
    expect(loadNoteMapFile(write(r))).toEqual(r);
  });
});

describe('V22 読み込みの「無い」と「壊れている」の区別', () => {
  test('V22 ファイル無し（ENOENT）だけ null（準備中）', () => {
    expect(loadNoteMapFile(path.join(tmp, 'ありません.json'))).toBeNull();
  });
  test('V22 壊れた JSON は例外（ビルド失敗）・null にしない', () => {
    expect(loadError(write('{"schemaVersion": 1,'))).toBeInstanceOf(Error);
    expect(loadError(write(''))).toBeInstanceOf(Error);
  });
  test('V22 形が違う（配列・空オブジェクト）は例外・理由の種類が入る', () => {
    expect(loadError(write('[]')).message).toContain(R.shape);
    expect(loadError(write('{}')).message).toContain(R.schema);
  });
  test('V22 読めない（ファイルでなくフォルダ）も null にしない', () => {
    const dir = path.join(tmp, 'a_dir.json');
    fs.mkdirSync(dir);
    expect(loadError(dir)).toBeInstanceOf(Error);
  });
});

describe('名簿の位置の設定', () => {
  test('既定は <cwd>/src/data/note_map_articles.json', () => {
    expect(resolveNoteMapSettings({})).toEqual({ dataFile: path.join(process.cwd(), 'src', 'data', 'note_map_articles.json') });
  });
  test('NOTE_MAP_DATA_FILE で差し替えられる（空文字は既定のまま）', () => {
    expect(resolveNoteMapSettings({ NOTE_MAP_DATA_FILE: '/x/y.json' })).toEqual({ dataFile: '/x/y.json' });
    expect(resolveNoteMapSettings({ NOTE_MAP_DATA_FILE: '' }).dataFile).toBe(path.join(process.cwd(), 'src', 'data', 'note_map_articles.json'));
  });
});
