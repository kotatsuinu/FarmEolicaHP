// 知識の木 段2：見出し画像（あらすじ B24・B25・§4.4-11）
// checkThumbBytes の境目（0／81,920／81,921 バイト・偽装 PNG）と、syncThumbs の各分岐
import fsp from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { checkThumbBytes, removeAdded, syncThumbs } from '../../scripts/note_map/thumbs.mjs';
import { fakePng, webp } from './helpers/bytes.mjs';
import { cleanupTmp, mkTmp, tree } from './helpers/tmp.mjs';

afterAll(cleanupTmp);

const A = 'n111111111111';
const B = 'n222222222222';
const C = 'n333333333333';
const D = 'n444444444444';
const realIo = { ...fsp };

describe('checkThumbBytes の境目（上限 81,920 バイトは手で書いた値）', () => {
  test('0バイト＝thumb_empty', () => expect(checkThumbBytes(Buffer.alloc(0))).toBe('thumb_empty'));
  test('81,920 バイト（webp の印あり）＝通る（null）', () => expect(checkThumbBytes(webp(81920))).toBeNull());
  test('81,921 バイト＝thumb_too_large', () => expect(checkThumbBytes(webp(81921))).toBe('thumb_too_large'));
  test('通る側：12バイト（印だけ）・数百バイト', () => {
    expect(checkThumbBytes(webp(12))).toBeNull();
    expect(checkThumbBytes(webp(300))).toBeNull();
  });
  test('拡張子だけ webp の偽装（PNG の先頭）・印が足りない・WEBP が違う＝thumb_not_webp', () => {
    expect(checkThumbBytes(fakePng(100))).toBe('thumb_not_webp');
    expect(checkThumbBytes(Buffer.from('RIFF\u0000\u0000\u0000\u0000WEB', 'latin1'))).toBe('thumb_not_webp'); // 11バイト
    const wrong = webp(100);
    wrong.write('WEBX', 8, 'latin1');
    expect(checkThumbBytes(wrong)).toBe('thumb_not_webp');
    const noRiff = webp(100);
    noRiff.write('RIFX', 0, 'latin1');
    expect(checkThumbBytes(noRiff)).toBe('thumb_not_webp');
  });
});

async function setup({ src = {}, dest = {}, mkdest = true } = {}) {
  const root = await mkTmp('thumbs');
  const srcDir = path.join(root, 'src_thumbs');
  const destDir = path.join(root, 'public', 'images', 'note-map');
  await fsp.mkdir(srcDir, { recursive: true });
  for (const [id, b] of Object.entries(src)) await fsp.writeFile(path.join(srcDir, `${id}.webp`), b);
  if (mkdest) {
    await fsp.mkdir(destDir, { recursive: true });
    for (const [id, b] of Object.entries(dest)) await fsp.writeFile(path.join(destDir, `${id}.webp`), b);
  }
  return { root, srcDir, destDir };
}
const sorted = (set) => [...set].sort();

describe('B24 syncThumbs：付く・付かない', () => {
  test('正本に画像がある記事は available・コピーされる（バイトが同じ）・added に出す。警告なし', async () => {
    const good = webp(500);
    const { srcDir, destDir } = await setup({ src: { [A]: good, [B]: webp(81920) } });
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B], listedIds: [A, B], io: realIo });
    expect(sorted(out.available)).toEqual([A, B]);
    expect(out.added.map((p) => path.basename(p)).sort()).toEqual([`${A}.webp`, `${B}.webp`]);
    expect(out.warnings).toEqual({});
    expect(await fsp.readFile(path.join(destDir, `${A}.webp`))).toEqual(good);
    expect((await fsp.stat(path.join(destDir, `${B}.webp`))).size).toBe(81920);
  });
  test('正本の一覧に無い記事は写真なし（警告なし・コピーなし）。一覧にあるが対象の ids に無いものは触らない', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: webp(100), [C]: webp(100) } });
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B], listedIds: [A, C], io: realIo });
    expect(sorted(out.available)).toEqual([A]);
    expect(out.warnings).toEqual({});
    expect(Object.keys(await tree(destDir))).toEqual([`${A}.webp`]);
  });
  test('HP 側に同名が既にある＝写真あり・上書きしない（検査もしない）・added に入れない', async () => {
    const old = Buffer.from('HP側にもう置いてあるもの（検査しない）');
    const { srcDir, destDir } = await setup({ src: { [A]: webp(100) }, dest: { [A]: old } });
    const out = await syncThumbs({ srcDir, destDir, ids: [A], listedIds: [A], io: realIo });
    expect(sorted(out.available)).toEqual([A]);
    expect(out.added).toEqual([]);
    expect(out.warnings).toEqual({});
    expect(await fsp.readFile(path.join(destDir, `${A}.webp`))).toEqual(old);
  });
  test('listedIds を省いたら srcDir の <識別>.webp から決める', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: webp(100) } });
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B], io: realIo });
    expect(sorted(out.available)).toEqual([A]);
    expect(out.warnings).toEqual({});
  });
  test('画像のフォルダがまだ無くても作ってコピーする（初回）', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: webp(100) }, mkdest: false });
    const out = await syncThumbs({ srcDir, destDir, ids: [A], listedIds: [A], io: realIo });
    expect(sorted(out.available)).toEqual([A]);
    expect(Object.keys(await tree(destDir))).toEqual([`${A}.webp`]);
  });
});

describe('B25 syncThumbs：画像の問題はその記事だけ写真なし（止めない）', () => {
  test('0バイト・81,921 バイト・中身が webp でない・手元に無い（取得失敗）：それぞれ警告の種類・コピーされない・正常な1枚は付く', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: Buffer.alloc(0), [B]: webp(81921), [C]: fakePng(200), [D]: webp(200) } });
    const E = 'n555555555555';
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B, C, D, E], listedIds: [A, B, C, D, E], io: realIo });
    expect(sorted(out.available)).toEqual([D]);
    expect(out.warnings).toEqual({ thumb_empty: 1, thumb_too_large: 1, thumb_not_webp: 1, thumb_fetch_failed: 1 });
    expect(Object.keys(await tree(destDir))).toEqual([`${D}.webp`]);
    expect(out.added.map((p) => path.basename(p))).toEqual([`${D}.webp`]);
  });
  test('同じ種類が2枚なら数は 2', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: webp(81921), [B]: webp(90000) } });
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B], listedIds: [A, B], io: realIo });
    expect(out.warnings).toEqual({ thumb_too_large: 2 });
    expect(out.available.size).toBe(0);
  });
  test('コピーに失敗した1枚＝thumb_copy_failed（その記事だけ。コピー中の半端なファイルを残さない）・ほかは付く', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: webp(100), [B]: webp(100) } });
    const io = {
      ...realIo,
      copyFile: async (s, d, ...rest) => {
        if (d.includes(A)) throw new Error('コピー失敗（テストで起こした）');
        return fsp.copyFile(s, d, ...rest);
      },
    };
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B], listedIds: [A, B], io });
    expect(sorted(out.available)).toEqual([B]);
    expect(out.warnings).toEqual({ thumb_copy_failed: 1 });
    expect(Object.keys(await tree(destDir))).toEqual([`${B}.webp`]);
  });
});

describe('removeAdded（検査で止まったとき、今回足した画像だけ消す）', () => {
  test('added に入っているファイルだけ消す・元からあるものは残す・既に無いものは例外にしない', async () => {
    const { srcDir, destDir } = await setup({ src: { [A]: webp(100) }, dest: { [B]: webp(100) } });
    const out = await syncThumbs({ srcDir, destDir, ids: [A, B], listedIds: [A, B], io: realIo });
    expect(out.added).toHaveLength(1);
    await removeAdded([...out.added, path.join(destDir, 'n999999999999.webp')], realIo);
    expect(Object.keys(await tree(destDir))).toEqual([`${B}.webp`]);
  });
  test('空の配列なら何も消さない', async () => {
    const { destDir } = await setup({ dest: { [B]: webp(100) } });
    await removeAdded([], realIo);
    expect(Object.keys(await tree(destDir))).toEqual([`${B}.webp`]);
  });
});
