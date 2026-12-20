// 知識の木 段6：木の計算 model.ts（あらすじ §11 L1・L3〜L6・L8・L11・L13・L14・L-印・新しく咲いた記事）
// 期待は名簿の写し（35本）と見本の式から手で読んだ値（段6の記録 ⓪）。実装の定数・出力から写さない。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { buildTreeModel, parseTreeAnchor, worksKeyLink } from '../../src/lib/noteMap/model.ts';
import { base } from './helpers/roster.mjs';
import { tzTest } from './helpers/tz.mjs';
import {
  SHUFFLES, WORKS_KEYS_BY_UNIT, roster70, emptyRoster, hex12, mkArticle, mkBranch, mkNewArticle, mkUnit, onlyOne, reordered,
  validated, withEmptyStructure, withExtra, withWorksKeys,
} from './helpers/tree_rosters.mjs';
import {
  allBranches, branchOf, forkN, ids, leafN, lineN, railIds, shape, treeArticles, unitOf,
} from './helpers/tree_access.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const M35 = () => buildTreeModel(validated(base()));

describe('L1 本数が名簿どおり（モデル側）', () => {
  test('枝は下から house・voice・think・base・cms・photo の6本、根っこは別に1本', () => {
    const m = M35();
    expect(m.branches.map((b) => b.id)).toEqual(['house', 'voice', 'think', 'base', 'cms', 'photo']);
    expect(m.root?.id).toBe('root');
    expect(m.asOf).toBe('2026-12-18');
  });
  test('枝ごとの記事数 3/9/8/6/4/2・取り組み数 1/4/4/3/1/1・根っこは記事3・取り組み1', () => {
    const m = M35();
    expect(m.branches.map((b) => b.articleCount)).toEqual([3, 9, 8, 6, 4, 2]);
    expect(m.branches.map((b) => b.unitCount)).toEqual([1, 4, 4, 3, 1, 1]);
    expect(m.root?.articleCount).toBe(3);
    expect(m.root?.unitCount).toBe(1);
  });
  test('取り組みは根っこ1＋14＝15、木の花は32・根っこ3で、合わせて35', () => {
    const m = M35();
    expect(allBranches(m).flatMap((b) => b.units)).toHaveLength(15);
    expect(m.branches.flatMap((b) => b.units.flatMap((u) => u.articles))).toHaveLength(32);
    expect(m.root?.units.flatMap((u) => u.articles)).toHaveLength(3);
    expect(treeArticles(m)).toHaveLength(35);
  });
  test('枝の数（articleCount・unitCount）は実際の中身の数と同じ', () => {
    const m = M35();
    expect(allBranches(m)).toHaveLength(7);
    for (const b of allBranches(m)) {
      expect(b.unitCount).toBe(b.units.length);
      expect(b.articleCount).toBe(b.units.reduce((s, u) => s + u.articles.length, 0));
    }
  });
  test('枝・取り組みの名前・短い名前・説明・順序は名簿どおり（voice 枝と ひとりごと の例）', () => {
    const m = M35();
    const v = branchOf(m, 'voice');
    expect([v.order, v.name, v.treeName, v.short, v.line]).toEqual([
      2, '声と会議を、知識にする', '声と会議を知識に', '声と会議', '話した言葉を、記録・指示・知識に変える',
    ]);
    expect(v.units.map((u) => u.id)).toEqual(['hitorigoto', 'minutes', 'temoco', 'local-transcribe']);
    const u = unitOf(m, 'hitorigoto');
    expect([u.branch, u.order, u.name, u.short, u.line]).toEqual([
      'voice', 1, 'ひとりごとの振り分け', 'ひとりごと', 'スマホに話すと、作業の記録やAIへの指示に仕分けられる',
    ]);
  });
  test('記事の入れ物は金額（price）を持たず、isNew が真偽値で付く', () => {
    const arts = treeArticles(M35());
    expect(arts.length).toBe(35);
    for (const a of arts) {
      expect('price' in a).toBe(false);
      expect(typeof a.isNew).toBe('boolean');
      expect(a.state).toBe('placed');
    }
  });
});

describe('L3 並び：日付順（from の無い記事）', () => {
  test('取り組みの記事は公開日の古い順。識別の並びと日付の並びがずれる根っこの3本で確かめる', () => {
    const m = M35();
    // 識別の昇順は n28b…・n3b6…・nb3f…（日付順と違う）。日付順は 2025-12-12 → 2026-01-23 → 2026-03-20
    expect(ids(unitOf(m, 'root-three').articles)).toEqual(['n3b6c5516f7bb', 'nb3fc7bda4a79', 'n28b40fcdffc7']);
    expect(ids(unitOf(m, 'ai-journey').articles)).toEqual(['n9184b2b38993', 'nb4a41910f7fd', 'n7332e143fdf3', 'n7967814d9d2a']);
  });
  test('同じ日の記事は識別の昇順。名簿に並べた順（降順）に依らない', () => {
    const r = emptyRoster();
    r.branches.push(mkBranch('b1', 1));
    r.units.push(mkUnit('u1', 'b1', 1));
    // 日付は 03-01 が2本・02-01 が1本。識別は a2 > a1。名簿には新しい順・識別の降順で並べる
    r.articles.push(
      mkArticle(hex12(0xa2), '2026-03-01', 'b1', 'u1'),
      mkArticle(hex12(0xa1), '2026-03-01', 'b1', 'u1'),
      mkArticle(hex12(0xa3), '2026-02-01', 'b1', 'u1'),
    );
    const m = buildTreeModel(validated(r));
    expect(ids(unitOf(m, 'u1').articles)).toEqual([hex12(0xa3), hex12(0xa1), hex12(0xa2)]);
    expect(ids(unitOf(m, 'u1').loose)).toEqual([hex12(0xa3), hex12(0xa1), hex12(0xa2)]);
  });
  test('枝・取り組みの並びは order の順。同じ order は識別の昇順（名簿の並びに依らない）', () => {
    const r = withExtra({
      branches: [mkBranch('zzz', 7), mkBranch('aaa', 7)], // 名簿では zzz が先
      units: [mkUnit('u-b', 'aaa', 1), mkUnit('u-a', 'aaa', 1), mkUnit('u-z', 'zzz', 1)],
      articles: [
        mkArticle(hex12(0xb1), '2026-01-01', 'aaa', 'u-b'),
        mkArticle(hex12(0xb2), '2026-01-02', 'aaa', 'u-a'),
        mkArticle(hex12(0xb3), '2026-01-03', 'zzz', 'u-z'),
      ],
    });
    const m = buildTreeModel(r);
    expect(m.branches.map((b) => b.id)).toEqual(['house', 'voice', 'think', 'base', 'cms', 'photo', 'aaa', 'zzz']);
    expect(branchOf(m, 'aaa').units.map((u) => u.id)).toEqual(['u-a', 'u-b']);
  });
});

describe('L4 並び：続きもの（同日の記事を含む）', () => {
  test('議事録の①②③（すべて 09-14）は from の順で1本の線。日付・識別の順（②③①）にしない', () => {
    const u = unitOf(M35(), 'minutes');
    expect(ids(u.articles)).toEqual(['na619a27af7e6', 'n3b19f11d49e1', 'n9855ad9f24c9']);
    expect(u.loose).toEqual([]);
    expect(u.rails).toHaveLength(1);
    expect(u.rails[0].series).toBe('議事録作って満足ですか？');
    expect(shape(u.rails[0].head)).toEqual(lineN('na619a27af7e6', lineN('n3b19f11d49e1', leafN('n9855ad9f24c9'))));
  });
  test('ひとりごと前編・後編（同日 09-25・識別は後編が小さい）は前編→後編。前の1本は1本ずつ（loose）', () => {
    const u = unitOf(M35(), 'hitorigoto');
    expect(ids(u.articles)).toEqual(['n40774c92226d', 'neef73f307b81', 'n7b6c72694988']);
    expect(ids(u.loose)).toEqual(['n40774c92226d']);
    expect(u.rails).toHaveLength(1);
    expect(u.rails[0].series).toBe('ひとりごとが指示書に');
    expect(shape(u.rails[0].head)).toEqual(lineN('neef73f307b81', leafN('n7b6c72694988')));
  });
  test('temoco の開発記→公開は1本の線（fork が無い）', () => {
    const u = unitOf(M35(), 'temoco');
    expect(u.rails).toHaveLength(1);
    expect(u.rails[0].series).toBe('temoco ができるまで');
    expect(shape(u.rails[0].head)).toEqual(lineN('n43911aea4b62', leafN('nb2130f15dbdd')));
    expect(u.loose).toEqual([]);
  });
  test('from の親を必ず先に並べ、そのうえで公開日の古い順（優先度つきの位相順）', () => {
    // 続きの子 Q（06-01）が親 P（06-10）より古い。独立の R は 06-05。候補は P(06-10)・R(06-05)→ R、P、Q の順
    const r = emptyRoster();
    r.branches.push(mkBranch('b1', 1));
    r.units.push(mkUnit('u1', 'b1', 1));
    r.articles.push(
      mkArticle(hex12(0xc1), '2026-06-01', 'b1', 'u1', { from: hex12(0xc2) }), // Q
      mkArticle(hex12(0xc2), '2026-06-10', 'b1', 'u1'), // P
      mkArticle(hex12(0xc3), '2026-06-05', 'b1', 'u1'), // R
    );
    const u = unitOf(buildTreeModel(validated(r)), 'u1');
    expect(ids(u.articles)).toEqual([hex12(0xc3), hex12(0xc2), hex12(0xc1)]);
    expect(ids(u.loose)).toEqual([hex12(0xc3)]);
    expect(shape(u.rails[0].head)).toEqual(lineN(hex12(0xc2), leafN(hex12(0xc1))));
  });
  test('1本ずつ（loose）・続きもの（rails）は取り組みの記事を過不足なく分ける（35本すべて）', () => {
    const m = M35();
    const us = allBranches(m).flatMap((b) => b.units);
    expect(us).toHaveLength(15);
    for (const u of us) {
      const fromRails = u.rails.flatMap((rl) => railIds(rl.head));
      expect([...ids(u.loose), ...fromRails].sort()).toEqual(ids(u.articles).sort());
    }
    // 1本ずつ・続きものの数（段6の記録 ⓪ の表）
    expect(us.map((u) => [u.id, u.loose.length, u.rails.length])).toEqual(
      expect.arrayContaining([
        ['root-three', 3, 0], ['eolica-system', 1, 1], ['hitorigoto', 1, 1], ['minutes', 0, 1], ['temoco', 0, 1],
        ['local-transcribe', 1, 0], ['ai-journey', 4, 0], ['ai-stages', 2, 0], ['farm-and-ai', 1, 0],
        ['effort-measure', 1, 0], ['ai-workers', 2, 0], ['sns-delegate', 2, 0], ['guard', 2, 0],
        ['cms-app', 0, 1], ['eolica-phonte', 0, 1],
      ]),
    );
  });
});

describe('L5 枝分かれ', () => {
  test('エオリカシステム：入口から、分かれ目「測る」（子が1本でも fork があれば分かれ目）→ 測る①', () => {
    const u = unitOf(M35(), 'eolica-system');
    expect(ids(u.articles)).toEqual(['nfdb5308c3027', 'n6cb38b24dc84', 'n9b94d881407f']);
    expect(ids(u.loose)).toEqual(['nfdb5308c3027']);
    expect(u.rails).toHaveLength(1);
    expect(u.rails[0].series).toBe('エオリカシステムを全部見せる');
    expect(shape(u.rails[0].head)).toEqual(forkN('n6cb38b24dc84', ['測る', leafN('n9b94d881407f')]));
  });
  test('CMS：①から3本が分かれる（栽培の記録・収穫と出荷・作付けの計画。公開日の順）', () => {
    const u = unitOf(M35(), 'cms-app');
    expect(ids(u.articles)).toEqual(['n2d6405fb21a2', 'nd405add56ac4', 'nba454fddc869', 'n7a895c79a9c5']);
    expect(u.rails).toHaveLength(1);
    expect(u.rails[0].series).toBe('農家自作アプリ全解剖');
    expect(shape(u.rails[0].head)).toEqual(
      forkN(
        'n2d6405fb21a2',
        ['栽培の記録', leafN('nd405add56ac4')],
        ['収穫と出荷', leafN('nba454fddc869')],
        ['作付けの計画', leafN('n7a895c79a9c5')],
      ),
    );
  });
  test('Phonte：①から分かれ目「写真の蔵」→ ②', () => {
    const u = unitOf(M35(), 'eolica-phonte');
    expect(u.rails).toHaveLength(1);
    expect(u.rails[0].series).toBe('Eolica Phonte を全部見せる');
    expect(shape(u.rails[0].head)).toEqual(forkN('nab9678de2ca6', ['写真の蔵', leafN('neae4a039c065')]));
  });
  test('分かれ目の名前：子の fork、無ければ子の label、無ければ null。fork の無い子が1本なら1本の線', () => {
    const [h, c1, c2, c3, h2, s1, s2] = [0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7].map(hex12);
    const r = emptyRoster();
    r.branches.push(mkBranch('b1', 1));
    r.units.push(mkUnit('u1', 'b1', 1));
    r.articles.push(
      mkArticle(h, '2026-01-01', 'b1', 'u1', { series: '三つに分かれる' }),
      mkArticle(c1, '2026-01-02', 'b1', 'u1', { from: h, fork: 'X', label: '無視される' }),
      mkArticle(c2, '2026-01-02', 'b1', 'u1', { from: h, label: '②ラベル' }),
      mkArticle(c3, '2026-01-03', 'b1', 'u1', { from: h }),
      mkArticle(h2, '2026-02-01', 'b1', 'u1', { series: '途中で分かれる' }),
      mkArticle(s1, '2026-02-02', 'b1', 'u1', { from: h2 }),
      mkArticle(s2, '2026-02-03', 'b1', 'u1', { from: s1, fork: 'Y' }),
    );
    const u = unitOf(buildTreeModel(validated(r)), 'u1');
    expect(u.rails.map((x) => x.series)).toEqual(['三つに分かれる', '途中で分かれる']);
    expect(shape(u.rails[0].head)).toEqual(forkN(h, ['X', leafN(c1)], ['②ラベル', leafN(c2)], [null, leafN(c3)]));
    expect(shape(u.rails[1].head)).toEqual(lineN(h2, forkN(s1, ['Y', leafN(s2)])));
  });
});

describe('L6 記事0件の枝・取り組みは出さない（§4.4-7）', () => {
  test('前提：記事0件の枝（売る・届ける）と取り組みを名簿に足しても、検査を通り、木の枝は6本のまま', () => {
    const m = buildTreeModel(withEmptyStructure());
    expect(m.branches.map((b) => b.id)).toEqual(['house', 'voice', 'think', 'base', 'cms', 'photo']);
  });
  test('記事0件の枝（sell）・取り組み（shipping・empty-unit）はどこにも出ない', () => {
    const r = withEmptyStructure();
    expect(r.branches.map((b) => b.id)).toContain('sell'); // 名簿にはある
    const m = buildTreeModel(r);
    expect(m.branches).toHaveLength(6); // 対象（6本）があることを先に確かめる
    expect(allBranches(m).map((b) => b.id)).not.toContain('sell');
    const us = allBranches(m).flatMap((b) => b.units.map((u) => u.id));
    expect(us).not.toContain('shipping');
    expect(us).not.toContain('empty-unit');
    expect(branchOf(m, 'house').unitCount).toBe(1);
    expect(us).toHaveLength(15);
  });
  test('根っこの記事が0件（根っこの枝が名簿に無い）なら model.root は null', () => {
    const r = base();
    r.articles = r.articles.filter((a) => a.branch !== 'root');
    r.units = r.units.filter((u) => u.branch !== 'root');
    r.branches = r.branches.filter((b) => b.id !== 'root');
    const m = buildTreeModel(validated(r));
    expect(m.branches).toHaveLength(6); // 対象があることを先に確かめる
    expect(m.root).toBeNull();
  });
});

describe('L8 new の記事は木に出ない（新着の欄にだけ出る）', () => {
  const N1 = hex12(0x1111);
  const N2 = hex12(0x0a0a);
  const N3 = hex12(0x2222);
  const withNew = () =>
    validated({
      ...base(),
      articles: [...base().articles, mkNewArticle(N1, '2026-12-17'), mkNewArticle(N2, '2026-12-17'), mkNewArticle(N3, '2026-12-10')],
    });
  test('枝・取り組みの記事は35本のまま（new の3本は入らない）', () => {
    const m = buildTreeModel(withNew());
    expect(treeArticles(m)).toHaveLength(35); // 対象があることを先に確かめる
    for (const id of [N1, N2, N3]) expect(ids(treeArticles(m))).not.toContain(id);
    expect(m.branches.map((b) => b.articleCount)).toEqual([3, 9, 8, 6, 4, 2]);
  });
  test('新着は new の3本の中の上位が先に並ぶ（同日は識別の昇順）。3本で打ち切る', () => {
    const m = buildTreeModel(withNew());
    // 12-17 の2本（識別 …0a0a < …1111）→ 12-16 の2本（n9b94… < neae4…）から n9b94… まで。3本で止まる
    expect(ids(m.fresh)).toEqual([N2, N1, 'n9b94d881407f']);
    expect(m.fresh.map((a) => a.state)).toEqual(['new', 'new', 'placed']);
  });
});

describe('新しく咲いた記事（placed・new の両方から公開日の新しい順に3本）', () => {
  tzTest('35本：12-16 の2本（識別の昇順）→ 12-15 の n79…（n7a… より前）', () => {
    const m = M35();
    expect(ids(m.fresh)).toEqual(['n9b94d881407f', 'neae4a039c065', 'n7967814d9d2a']);
  });
  test('記事が1本しかなければ1本。new だけの名簿でも出る', () => {
    expect(ids(buildTreeModel(onlyOne()).fresh)).toEqual([hex12(0xa001)]);
    const r = emptyRoster();
    r.articles.push(mkNewArticle(hex12(0xe1), '2026-12-17'));
    expect(ids(buildTreeModel(validated(r)).fresh)).toEqual([hex12(0xe1)]);
  });
});

describe('L-印 新着の印（asOf から14日以内。公開日が先なら印あり）', () => {
  const NEW35 = ['n9b94d881407f', 'neae4a039c065', 'n7967814d9d2a', 'n7a895c79a9c5', 'n786182d68776', 'nab9678de2ca6', 'n6a7097acda5b'];
  const isNewById = (m) => new Map(treeArticles(m).map((a) => [a.id, a.isNew]));
  function flagsFor(asOf, dates) {
    const r = emptyRoster(asOf);
    r.branches.push(mkBranch('b1', 1));
    r.units.push(mkUnit('u1', 'b1', 1));
    dates.forEach((d, i) => r.articles.push(mkArticle(hex12(0xf00 + i), d, 'b1', 'u1')));
    const map = isNewById(buildTreeModel(validated(r)));
    return dates.map((_, i) => map.get(hex12(0xf00 + i)));
  }
  tzTest('35本（asOf 12-18）：12-04 以降の7本だけ印あり。12-02 の収穫・出荷は印なし', () => {
    const map = isNewById(M35());
    expect(map.size).toBe(35); // 対象があることを先に確かめる
    expect([...map].filter(([, v]) => v).map(([k]) => k).sort()).toEqual([...NEW35].sort());
    expect(map.get('nba454fddc869')).toBe(false);
  });
  tzTest('境目：12-03（差15日）なし・12-04（差14日）あり・12-18（同日）あり・12-19／12-31（先の日）あり', () => {
    expect(flagsFor('2026-12-18', ['2026-12-03', '2026-12-04', '2026-12-18', '2026-12-19', '2026-12-31'])).toEqual([false, true, true, true, true]);
  });
  tzTest('月をまたぐ境目：asOf 2027-01-05 で 12-21（差15日）なし・12-22（差14日）あり', () => {
    expect(flagsFor('2027-01-05', ['2026-12-21', '2026-12-22'])).toEqual([false, true]);
  });
  tzTest('2月の境目：asOf 2026-03-05（2月は28日）で 02-18 なし・02-19 あり／asOf 2028-03-01（閏年）で 02-15 なし・02-16 あり', () => {
    expect(flagsFor('2026-03-05', ['2026-02-18', '2026-02-19'])).toEqual([false, true]);
    expect(flagsFor('2028-03-01', ['2028-02-15', '2028-02-16'])).toEqual([false, true]);
  });
});

describe('L11 入力の並びに依らない（モデル）', () => {
  const orig = M35();
  test('前提：元のモデルは枝6本・花32', () => {
    expect(orig.branches).toHaveLength(6);
    expect(orig.branches.flatMap((b) => b.units.flatMap((u) => u.articles))).toHaveLength(32);
  });
  for (const [name, fn] of Object.entries(SHUFFLES)) {
    test(`枝・取り組み・記事の配列を ${name} で並べ替えても、同じモデル（並び・続きもの・新着）`, () => {
      const m = buildTreeModel(reordered(base(), fn));
      expect(m.branches).toHaveLength(6); // 対象があることを先に確かめる（空どうしの一致で緑にならない）
      expect(treeArticles(m)).toHaveLength(35);
      expect(m).toEqual(orig);
    });
  }
  for (const [name, fn] of Object.entries(SHUFFLES)) {
    test(`約70本の名簿を ${name} で並べ替えても、同じモデル`, () => {
      const r = roster70();
      const a = buildTreeModel(r);
      expect(a.branches).toHaveLength(7); // 対象があることを先に確かめる
      expect(buildTreeModel(reordered(r, fn))).toEqual(a);
    });
  }
});

describe('L13 アンカーの読み取り', () => {
  // 記事0件の枝（sell）・取り組み（empty-unit）は木に無い
  const model = buildTreeModel(withEmptyStructure());
  test('前提：木に eolica-system（house 枝）・根っこがある', () => {
    expect(unitOf(model, 'eolica-system').id).toBe('eolica-system');
    expect(branchOf(model, 'house').id).toBe('house');
    expect(model.root?.id).toBe('root');
  });
  test('#unit-eolica-system → 取り組みを開く', () => {
    expect(parseTreeAnchor(model, '#unit-eolica-system')).toEqual({ kind: 'unit', branchId: 'house', unitId: 'eolica-system' });
  });
  test('#unit-root-three → 根っこの取り組み', () => {
    expect(parseTreeAnchor(model, '#unit-root-three')).toEqual({ kind: 'unit', branchId: 'root', unitId: 'root-three' });
  });
  test('#branch-house → 枝を開く', () => {
    expect(parseTreeAnchor(model, '#branch-house')).toEqual({ kind: 'branch', branchId: 'house' });
  });
  test('#branch-root → 根っこの枝も開ける', () => {
    expect(parseTreeAnchor(model, '#branch-root')).toEqual({ kind: 'branch', branchId: 'root' });
  });
  test('#unit-ai-journey → 別の枝の取り組み（枝の識別は取り組みの属す枝）', () => {
    expect(parseTreeAnchor(model, '#unit-ai-journey')).toEqual({ kind: 'unit', branchId: 'think', unitId: 'ai-journey' });
  });
  // 何もしない（null・例外なし）。1件ずつのテストにする
  const NOTHING = [
    ['存在しない取り組み #unit-xxx', '#unit-xxx'],
    ['存在しない枝 #branch-xxx', '#branch-xxx'],
    ['空の文字', ''],
    ['# だけ', '#'],
    ['#unit- だけ', '#unit-'],
    ['#branch- だけ', '#branch-'],
    ['種類の違う文字 #foo', '#foo'],
    ['記事0件の枝 #branch-sell（木に描かれない）', '#branch-sell'],
    ['記事0件の取り組み #unit-empty-unit（木に描かれない）', '#unit-empty-unit'],
    ['取り組みの識別を枝として #branch-eolica-system', '#branch-eolica-system'],
    ['枝の識別を取り組みとして #unit-house', '#unit-house'],
    ['__proto__ という名前 #unit-__proto__', '#unit-__proto__'],
    ['__proto__ という名前 #branch-__proto__', '#branch-__proto__'],
    ['constructor という名前 #branch-constructor', '#branch-constructor'],
    ['toString という名前 #unit-toString', '#unit-toString'],
    ['hasOwnProperty という名前 #unit-hasOwnProperty', '#unit-hasOwnProperty'],
    ['undefined', undefined],
    ['null', null],
  ];
  for (const [name, hash] of NOTHING) {
    test(`何もしない（null・例外なし）：${name}`, () => {
      expect(() => parseTreeAnchor(model, hash)).not.toThrow();
      expect(parseTreeAnchor(model, hash)).toBeNull();
    });
  }
});

describe('L14 営農の仕組みの対応表（works-systems.ts の key → 木のリンク）', () => {
  // works-systems.ts は import しない（works.ts だけが import してよい決まり）。key は文字として読む
  const src = fs.readFileSync(path.join(HERE, '..', '..', 'src', 'data', 'works-systems.ts'), 'utf8');
  const KEYS = [...new Set([...src.matchAll(/key:\s*'([^']+)'/g)].map((m) => m[1]))];
  const BASEPATH = '/products/research/knowledge-tree/#unit-';
  const EXPECTED = {
    'agri-eolica-system': 'eolica-system',
    'agri-voice-record': 'hitorigoto',
    'auto-meeting-minutes': 'minutes',
    'auto-openclaw': 'ai-workers',
    'mkt-sns-publisher': 'sns-delegate',
    'agri-cultivation-manager': 'cms-app',
  };
  // 35本の写しの worksKeys（仮の値）を表で置き換え、記事0件の取り組み empty-unit（agri-irrigation）も足した名簿
  const model = buildTreeModel(withWorksKeys(withEmptyStructure(), { ...WORKS_KEYS_BY_UNIT, 'empty-unit': ['agri-irrigation'] }));

  test('前提：works-systems.ts から key を読めた（35個以上）・6個の対応先がその一覧に実在する', () => {
    expect(KEYS.length).toBeGreaterThanOrEqual(35);
    for (const k of Object.keys(EXPECTED)) expect(KEYS).toContain(k);
  });
  test('前提：木に対応先の取り組みが6つとも描かれる・記事0件の empty-unit は描かれない', () => {
    for (const unitId of Object.values(EXPECTED)) expect(unitOf(model, unitId).id).toBe(unitId);
    expect(unitOf(model, 'empty-unit').id).toBeNull();
  });
  for (const [key, unitId] of Object.entries(EXPECTED)) {
    test(`${key} → ${BASEPATH}${unitId}`, () => {
      expect(worksKeyLink(model, key)).toBe(`${BASEPATH}${unitId}`);
    });
  }
  // 対応の無い key は null（1件ずつ）。works-systems.ts の key 全部から、上の6つを除いたもの
  for (const key of KEYS.filter((k) => !(k in EXPECTED))) {
    test(`対応なし：${key} → null`, () => {
      expect(worksKeyLink(model, key)).toBeNull();
    });
  }
  test('記事0件の取り組みの worksKeys（agri-irrigation）はリンクにしない＝null', () => {
    expect(KEYS).toContain('agri-irrigation');
    expect(worksKeyLink(model, 'agri-irrigation')).toBeNull();
  });
  test('works-systems.ts に無い key・__proto__・空の文字は null で例外なし', () => {
    for (const k of ['no-such-key', '__proto__', 'constructor', '']) {
      expect(() => worksKeyLink(model, k)).not.toThrow();
      expect(worksKeyLink(model, k)).toBeNull();
    }
  });
});
