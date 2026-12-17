// 知識の木 段3：通し（取る → 組み立て → 検査 → 書く → 本物の publish → 見張り）。あらすじ B12（本物の git）・G14・G15
// 偽は「正本」と「配信」だけ。名簿・画像の置き場所・git・bare のリモートは本物。期待値は手で書いた
import { afterAll, describe, expect, test } from 'vitest';
import { webp } from './helpers/bytes.mjs';
import { AGRIDX_URL, appendItems, readFx } from './helpers/feeds.mjs';
import { IMG_DIR, ROSTER } from './helpers/git_world.mjs';
import { ID } from './helpers/roster.mjs';
import { runGitCase } from './helpers/run_git_env.mjs';
import { cleanupTmp } from './helpers/tmp.mjs';

afterAll(cleanupTmp);
const T = 120_000;
const X = 'n111111111111';
const dxFeed = (day) => ({ [AGRIDX_URL]: { status: 200, text: appendItems(readFx('rss_agridx_20261217.xml'), [{ id: X, title: '新しく公開した記事', pubDate: day }]) } });
const remoteRoster = (w) => JSON.parse(w.remoteFile(ROSTER).toString('utf8'));

describe('B12 置き場所の付かない新着の3日の見張り（本物の git）', () => {
  test('差3日（asOf 2026-12-18・公開 12-15）：終了コード0・リモートに今日の名簿', async () => {
    const o = await runGitCase({ feedOverrides: dxFeed('Tue, 15 Dec 2026 10:00:00 +0900') });
    expect(o.result).toMatchObject({ exitCode: 0, reason: null, wrote: true });
    expect(remoteRoster(o.w).asOf).toBe('2026-12-18');
    expect(o.w.remoteSubjects()[0]).toBe('Update note map');
    expect(o.logs.info).toContain('note_map pushed retries=0');
    expect(o.logs.error).toEqual([]);
  }, T);

  test('差4日（公開 12-14）：リモートの main に今日の名簿が着いている・終了コード1・理由 new_unplaced・止まった行は push のログより後', async () => {
    const o = await runGitCase({ feedOverrides: dxFeed('Mon, 14 Dec 2026 10:00:00 +0900') });
    expect(o.result).toMatchObject({ exitCode: 1, reason: 'new_unplaced', wrote: true, staleNew: [X] });
    const got = remoteRoster(o.w);
    expect(got.asOf).toBe('2026-12-18'); // 失敗で終わる朝でも、名簿は今日のものがリモートに着いている
    expect(got.articles.find((a) => a.id === X).state).toBe('new');
    expect(o.w.remoteRevs()).toHaveLength(2);
    expect(o.logs.error).toEqual(['note_map stopped reason=new_unplaced']);
    const pushedAt = o.ordered.findIndex(([k, m]) => k === 'info' && m === 'note_map pushed retries=0');
    const stoppedAt = o.ordered.findIndex(([k, m]) => k === 'error' && m === 'note_map stopped reason=new_unplaced');
    expect(pushedAt).toBeGreaterThanOrEqual(0);
    expect(stoppedAt).toBeGreaterThan(pushedAt);
  }, T);
});

describe('G14・G15 画像のコピーと本番への入れ方', () => {
  const B = ID.giji1; // HP に既にある画像の識別
  const A = ID.measure1;
  const C = ID.root1;
  const EXIST = webp(300);

  test('G14 正本の thumbs に3枚・HP に1枚：自分のコミットの変更は名簿の M と新しい画像2枚の A だけ。既存の1枚はリモートでも種まきとバイト同一', async () => {
    const o = await runGitCase({
      hpImages: { [`${B}.webp`]: EXIST },
      source: { thumbs: { [A]: webp(310), [B]: EXIST, [C]: webp(320) } },
    });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true });
    expect(o.w.remoteChanges(o.w.seedSha, 'refs/heads/main')).toEqual([`A ${IMG_DIR}/${C}.webp`, `A ${IMG_DIR}/${A}.webp`, `M ${ROSTER}`].sort());
    expect(o.w.remoteFile(`${IMG_DIR}/${B}.webp`).equals(EXIST)).toBe(true);
    expect(o.w.remoteFile(`${IMG_DIR}/${A}.webp`).equals(webp(310))).toBe(true);
    expect(o.w.remoteFile(`${IMG_DIR}/${C}.webp`).equals(webp(320))).toBe(true);
    const r = remoteRoster(o.w);
    expect(r.articles.filter((a) => a.thumb !== null).map((a) => a.id).sort()).toEqual([A, B, C].sort());
  }, T);

  test('G15 正本の同じ名前の画像のバイトが変わっても、HP の既存は上書きしない：リモートの画像は種まきのまま・コミットにその画像が無い', async () => {
    const o = await runGitCase({
      hpImages: { [`${B}.webp`]: EXIST },
      source: { thumbs: { [B]: webp(999) } },
    });
    expect(o.result).toMatchObject({ exitCode: 0, wrote: true });
    expect(o.w.remoteFile(`${IMG_DIR}/${B}.webp`).equals(EXIST)).toBe(true);
    expect(o.w.remoteChanges(o.w.seedSha, 'refs/heads/main')).toEqual([`M ${ROSTER}`]);
  }, T);
});

