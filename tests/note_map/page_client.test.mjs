// 知識の木 段7：ブラウザへ埋め込む名簿と、ブラウザの入口（treeClient.ts の純粋な部分）。
// 期待は記録 ⓪「埋め込む名簿」の項目表（手で書く）と、段6 の部品を直接つないだ結果。実装の出力から写さない。
// Astro を立てない（page.ts は node:fs を使うだけ）。
import { afterAll, describe, expect, test } from 'vitest';
import { preparePage } from '../../src/lib/noteMap/page.ts';
import { drawTree, parseEmbeddedRoster } from '../../src/lib/noteMap/treeClient.ts';
import { buildTreeModel } from '../../src/lib/noteMap/model.ts';
import { layoutTree, renderTreeSvg, treeViewport } from '../../src/lib/noteMap/treeLayout.ts';
import { ID, base } from './helpers/roster.mjs';
import { hex12, mkNewArticle, validated, withExtra } from './helpers/tree_rosters.mjs';
import { cleanupTmp, mkTmp } from './helpers/tmp.mjs';

afterAll(cleanupTmp);

const R35 = () => validated(base());
const RAW_CHARS = new RegExp('[<>&\\u2028\\u2029]');
const sorted = (o) => Object.keys(o ?? {}).sort();
// 記録 ⓪「埋め込む名簿」の項目（ちょうどこれ）
const KEYS = {
  top: ['articles', 'asOf', 'branches', 'schemaVersion', 'units'],
  branch: ['id', 'line', 'name', 'order', 'short', 'treeName'],
  unit: ['branch', 'id', 'line', 'name', 'order', 'short', 'worksKeys'],
  article: ['branch', 'fork', 'from', 'id', 'label', 'paid', 'publishedOn', 'series', 'state', 'thumb', 'title', 'unit', 'url'],
};
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

async function prepared(roster) {
  const publicDir = await mkTmp('client_public');
  return preparePage(roster, { publicDir });
}

describe('P-写し（前提）埋め込む名簿の項目がちょうど決めた集合', () => {
  test('P-写し 一番上・枝・取り組み・記事の項目の集合が約束どおり（多くても少なくても誤り）', async () => {
    const p = await prepared(R35());
    const emb = JSON.parse(p.embedJson);
    expect(sorted(emb)).toEqual(KEYS.top);
    expect(emb.articles.length).toBe(35);
    expect(emb.branches.length).toBe(7);
    expect(emb.units.length).toBe(15);
    for (const b of emb.branches) expect(sorted(b), b.id).toEqual(KEYS.branch);
    for (const u of emb.units) expect(sorted(u), u.id).toEqual(KEYS.unit);
    for (const a of emb.articles) expect(sorted(a), a.id).toEqual(KEYS.article);
  });
  test('P-写し 値は元の名簿のまま（価格・内部の番号・生成時刻・ほかの読みものは入らない）', async () => {
    const r = R35();
    const p = await prepared(r);
    const emb = JSON.parse(p.embedJson);
    expect(emb.asOf).toBe('2026-12-18');
    expect(emb.schemaVersion).toBe(1);
    expect(emb.articles.map((a) => a.id).sort()).toEqual(r.articles.map((a) => a.id).sort());
    for (const a of r.articles) {
      expect(emb.articles.find((x) => x.id === a.id), a.id).toEqual(pick(a, KEYS.article));
    }
    for (const b of r.branches) expect(emb.branches.find((x) => x.id === b.id)).toEqual(pick(b, KEYS.branch));
    for (const u of r.units) expect(emb.units.find((x) => x.id === u.id)).toEqual(pick(u, KEYS.unit));
    for (const word of ['price', 'articleId', 'generatedAt', 'others']) expect(p.embedJson, word).not.toContain(`"${word}"`);
  });
  test('P-写し new の記事も入る。note 以外の URL の記事・画像の無い thumb は直した値（外す／null）', async () => {
    const r = withExtra({ articles: [mkNewArticle(hex12(0xb01), '2026-12-17')] });
    const dirty = JSON.parse(JSON.stringify(r));
    dirty.articles.find((a) => a.id === ID.giji3).url = 'javascript:alert(1)';
    dirty.articles.find((a) => a.id === ID.root1).thumb = `/images/note-map/${ID.root1}.webp`; // ファイルが無い
    const p = await prepared(dirty);
    const emb = JSON.parse(p.embedJson);
    expect(Array.isArray(emb.articles)).toBe(true); // 形を先に確かめる
    expect(emb.articles.length).toBe(35); // 36 − 外した1
    expect(emb.articles.some((a) => a.id === hex12(0xb01) && a.state === 'new')).toBe(true);
    expect(emb.articles.some((a) => a.id === ID.giji3)).toBe(false);
    expect(emb.articles.find((a) => a.id === ID.root1).thumb).toBeNull();
    expect(p.droppedLinks).toBe(1);
    expect(p.missingThumbs).toBe(1);
  });
});

describe('P4 埋め込みの名簿に金額・内部の番号が無い', () => {
  test('P4 どの記事にも price・articleId が無い（有料の8本を含む）', async () => {
    const p = await prepared(R35());
    const emb = JSON.parse(p.embedJson);
    expect(Array.isArray(emb.articles)).toBe(true); // 形を先に確かめる
    expect(emb.articles.filter((a) => a.paid === true).length).toBe(8); // 出る側
    expect(emb.articles.some((a) => 'price' in a || 'articleId' in a)).toBe(false);
  });
});

describe('P10 埋め込みの文字が HTML を壊さない（埋め込みの文字の側）', () => {
  test('P10 < > & U+2028 U+2029 が生で入らず、JSON として読み戻すと元の題に戻る', async () => {
    const r = base();
    const title = '</script><script>alert(1)</script> & >     末尾';
    r.articles.find((a) => a.id === ID.root1).title = title;
    const p = await prepared(validated(r));
    expect(p.embedJson).not.toMatch(RAW_CHARS);
    expect(p.embedJson).toContain('\\u003c'); // 置き換えた印（エスケープされている）
    expect(JSON.parse(p.embedJson).articles.find((a) => a.id === ID.root1).title).toBe(title);
    expect(parseEmbeddedRoster(p.embedJson).articles.find((a) => a.id === ID.root1).title).toBe(title);
  });
});

// 木の絵：埋め込みから描いたものが、元の名簿から描いたものと1文字も違わない
describe('P-写し 埋め込みから描いた木＝元の名簿から描いた木', () => {
  const direct = (roster, vp, opts) => renderTreeSvg(layoutTree(buildTreeModel(roster), vp), opts);
  for (const [name, vp] of [['パソコン 1120', { mode: 'pc', width: 1120 }], ['スマホ 343', { mode: 'sp', width: 343 }]]) {
    test(`P-写し ${name}：1文字も違わない`, async () => {
      const r = R35();
      const p = await prepared(r);
      const emb = parseEmbeddedRoster(p.embedJson);
      expect(Array.isArray(emb.articles)).toBe(true); // 形を先に確かめる（空の埋め込みで例外にしない）
      expect(emb.articles.length).toBe(35);
      const a = direct(r, vp);
      const b = direct(emb, vp);
      expect(a.startsWith('<svg') || a.includes('<svg')).toBe(true); // 空どうしで一致しない
      expect(a.length).toBeGreaterThan(1000);
      expect(b).toBe(a);
      expect(direct(emb, vp, { intro: true })).toBe(direct(r, vp, { intro: true }));
    });
  }
  test('P-写し parseEmbeddedRoster は JSON を読むだけ（埋め込みの文字の読み戻し）', async () => {
    const p = await prepared(R35());
    const parsed = parseEmbeddedRoster(p.embedJson);
    expect(parsed).toEqual(JSON.parse(p.embedJson));
    expect(sorted(parsed)).toEqual(KEYS.top);
  });
});

describe('P-描く ブラウザの入口 drawTree は段6の部品を直接つないだ結果と同じ', () => {
  const cases = [
    // [画面の幅, モード, 木の幅]（treeViewport の式を手で計算：780 以上は min(幅,1180)−60、未満は max(0,min(幅,430)−32)）
    [1280, 'pc', 1120],
    [375, 'sp', 343],
    [780, 'pc', 720],
    [779, 'sp', 398],
  ];
  for (const [cw, mode, width] of cases) {
    test(`P-描く 画面の幅 ${cw}：モード ${mode}・木の幅 ${width}・絵は直接つないだものと同じ（intro あり／なし）`, async () => {
      const r = R35();
      const p = await prepared(r);
      const emb = parseEmbeddedRoster(p.embedJson);
      expect(Array.isArray(emb.articles)).toBe(true);
      expect(emb.articles.length).toBe(35);
      const vp = treeViewport(cw);
      expect(vp).toEqual({ mode, width }); // 手で計算した値と段6 の式が合っている（前提）
      for (const intro of [false, true]) {
        const out = drawTree(emb, cw, { intro });
        const want = renderTreeSvg(layoutTree(buildTreeModel(r), vp), { intro });
        expect(out.mode).toBe(mode);
        expect(out.width).toBe(width);
        expect(want.length).toBeGreaterThan(1000);
        expect(out.svg).toBe(want);
      }
    });
  }
});
