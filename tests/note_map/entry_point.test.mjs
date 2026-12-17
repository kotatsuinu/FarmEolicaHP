// 知識の木 段3：本番の入口（scripts/note_map_sync.mjs）を起動して通す（あらすじ B12・B27・B28 の入口側・§18）
// 入口は時計を固定した偽の世界（正本・配信の偽の応答）の中で本物のまま動かす。リモートは本物の bare・作業用の複製の中で起動する
import fs from 'node:fs';
import { afterAll, describe, expect, test } from 'vitest';
import { AGRIDX_URL, appendItems, readFx } from './helpers/feeds.mjs';
import { runEntry } from './helpers/entry.mjs';
import { ID, base } from './helpers/roster.mjs';
import { TOKEN, sourceTexts } from './helpers/source.mjs';
import { cleanupTmp } from './helpers/tmp.mjs';

afterAll(cleanupTmp);
const T = 180_000;
const TZS = ['UTC', 'Asia/Tokyo'];
const STACK_LINE = /^\s+at\s+\S.*$/m;
const X = 'n111111111111';
const feedWith = (items) => ({ [AGRIDX_URL]: { status: 200, text: appendItems(readFx('rss_agridx_20261217.xml'), items) } });
const errorLine = (reason) => new RegExp(`^::error::note_map stopped reason=${reason}$`, 'm');
const WARNING_LINE = /^::warning::note_map kind=[a-z_]+ count=\d+$/;
const plainOutput = (r) => {
  expect(r.output).not.toContain(TOKEN);
  expect(STACK_LINE.test(r.output)).toBe(false);
};

describe('EN1 成功（毎朝の通常の道）', () => {
  for (const tz of TZS) {
    test(`終了コード0・リモートに今日の名簿が着く（asOf 2026-12-18）・標準出力に wrote と pushed retries=0・標準エラーは空 [TZ=${tz}]`, async () => {
      const r = await runEntry({ tz });
      expect(r.code, r.output).toBe(0);
      expect(r.remoteRoster().asOf).toBe('2026-12-18');
      expect(r.w.remoteRevs()).toHaveLength(2);
      expect(r.w.remoteSubjects()[0]).toBe('Update note map');
      expect(r.stdout).toMatch(/^note_map wrote articles=\d+/m);
      expect(r.stdout).toMatch(/^note_map pushed retries=0$/m);
      expect(r.stderr).toBe('');
      plainOutput(r); // EN7
    }, T);
  }
});

describe('EN2 B12 置き場所の付かない新着が4日前', () => {
  test('終了コード1・標準エラーは約束の1行だけ・リモートには今日の名簿が着いている', async () => {
    const r = await runEntry({ feedOverrides: feedWith([{ id: X, title: '新しく公開した記事', pubDate: 'Mon, 14 Dec 2026 10:00:00 +0900' }]) });
    expect(r.code, r.output).toBe(1);
    expect(r.stderr.trim()).toBe('::error::note_map stopped reason=new_unplaced');
    expect(r.stderr.trim().split('\n')).toHaveLength(1);
    expect(r.remoteRoster().asOf).toBe('2026-12-18');
    expect(r.stdout).toMatch(/^note_map pushed retries=0$/m);
    plainOutput(r); // EN7
  }, T);
});

describe('EN3 B27 正本の取得先は作業フォルダの外', () => {
  test('RUNNER_TEMP が作業用の外：成功し、RUNNER_TEMP の下に note_map_source- で始まるフォルダができている', async () => {
    const r = await runEntry({});
    expect(r.code, r.output).toBe(0);
    const made = fs.readdirSync(r.runnerTemp).filter((n) => n.startsWith('note_map_source-'));
    expect(made.length).toBeGreaterThanOrEqual(1);
    expect(r.remoteRoster().asOf).toBe('2026-12-18');
  }, T);

  test('相方：RUNNER_TEMP を作業用の中のフォルダにすると、取得ファイルが未追跡として見つかり untracked_file で止まる・リモート不変', async () => {
    const r = await runEntry({ runnerTempInside: true });
    expect(r.code, r.output).toBe(1);
    expect(r.stderr).toMatch(errorLine('untracked_file'));
    expect(r.w.remoteRevs()).toHaveLength(1);
    expect(r.w.remoteSha()).toBe(r.w.seedSha);
  }, T);
});

describe('EN4 鍵なし', () => {
  for (const [name, token] of [['DOCS_READ_TOKEN を消す', null], ['DOCS_READ_TOKEN が空文字', '']]) {
    test(`${name}：終了コード1・source_key_missing・api.github.com への呼び出し0件・手元の名簿はバイト同一・リモート不変`, async () => {
      const r = await runEntry({ token });
      expect(r.code, r.output).toBe(1);
      expect(r.stderr).toMatch(errorLine('source_key_missing'));
      expect(r.fetchLog.filter((e) => e.kind === 'github')).toEqual([]);
      expect(r.rosterAfter.equals(r.rosterBefore)).toBe(true);
      expect(r.w.remoteSha()).toBe(r.w.seedSha);
      plainOutput(r); // EN7
    }, T);
  }
});

describe('EN5 消す識別（手動実行の入力 NOTE_MAP_REMOVE_IDS）', () => {
  test('どこからも from で指されない記事の識別を指定し、正本からも消すと、リモートの名簿からその識別が消える・終了コード0', async () => {
    const T_ID = ID.measure1;
    const without = JSON.stringify(JSON.parse(sourceTexts(base()).articlesText).filter((a) => a.id !== T_ID));
    const r = await runEntry({ articlesText: without, removeIds: T_ID });
    expect(r.code, r.output).toBe(0);
    const got = r.remoteRoster();
    expect(got.articles.some((a) => a.id === T_ID)).toBe(false);
    expect(got.articles).toHaveLength(34);
  }, T);
});

describe('EN6 警告の形', () => {
  test('配信に URL の形が違う項目を1件足すと、標準出力に ::warning::note_map kind=feed_item_url_invalid count=1。すべての ::warning:: 行が約束の形', async () => {
    const r = await runEntry({ feedOverrides: feedWith([{ id: 'x', title: '外の記事', link: 'https://example.com/x', pubDate: 'Mon, 14 Dec 2026 10:00:00 +0900' }]) });
    expect(r.code, r.output).toBe(0);
    expect(r.stdout).toMatch(/^::warning::note_map kind=feed_item_url_invalid count=1$/m);
    const warnings = r.output.split('\n').filter((l) => l.includes('::warning::'));
    expect(warnings.length).toBeGreaterThan(0);
    for (const l of warnings) expect(l.trim()).toMatch(WARNING_LINE);
  }, T);
});

describe('EN7 出力に鍵・スタックトレースが出ない', () => {
  test('鍵が違って正本の取得が 401 になる朝：source_fetch_failed の1行だけ・出力に鍵（正しい鍵も使った鍵も）とスタックの行が出ない（成功・B12・鍵なしの出力は EN1・EN2・EN4 で確かめる）', async () => {
    const wrong = 'wrong-key-0000000000000000000000000000';
    const r = await runEntry({ token: wrong });
    expect(r.code, r.output).toBe(1);
    expect(r.stderr.trim()).toBe('::error::note_map stopped reason=source_fetch_failed');
    expect(r.output).not.toContain(wrong);
    plainOutput(r);
    expect(r.w.remoteSha()).toBe(r.w.seedSha);
  }, T);
});
