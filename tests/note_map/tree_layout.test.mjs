// 知識の木 段6：木の計算 treeLayout.ts（あらすじ §11 L1・L2・L7・L9〜L12・L-照合・L-字）
// 期待は見本の式を手で計算した値（段6の記録 ⓪ の表）。実装の定数・出力から写さない。小数は toBeCloseTo(x, 6)。
// 「見本と同じ絵」は、見本の buildTree を1文字も変えずに写した照合役（helpers/mock_tree_oracle.mjs）と文字列で突き合わせる。
import { describe, expect, test } from 'vitest';
import { branchHalfWidth, layoutTree, renderTreeSvg, treeViewport } from '../../src/lib/noteMap/treeLayout.ts';
import { buildTreeModel } from '../../src/lib/noteMap/model.ts';
import { base } from './helpers/roster.mjs';
import { tzTest } from './helpers/tz.mjs';
import { mockBuildTree } from './helpers/mock_tree_oracle.mjs';
import { ROOT as SK_ROOT, T as SK_T } from './helpers/mock_tree_skeleton.mjs';
import {
  SHUFFLES, badNumbers, mkBranch, mkUnit, onlyOne, reordered, roster70, validated, withSoloBranch,
} from './helpers/tree_rosters.mjs';
import { allFlowers, ids, lbranch, lroots, r1 } from './helpers/tree_access.mjs';

const R35 = () => validated(base());
const model35 = () => buildTreeModel(R35());
const PC = { mode: 'pc', width: 1120 };
const SP = { mode: 'sp', width: 343 };
const lay = (roster, o) => layoutTree(buildTreeModel(roster), o);
const isRect = (h) => !!h && [h.x, h.y, h.width, h.height].every(Number.isFinite) && h.width > 0 && h.height > 0;
const HOUSE_TO_PHOTO = ['house', 'voice', 'think', 'base', 'cms', 'photo'];

// ─────────────────────────────────────────────
describe('L1 本数が名簿どおり（絵の側）', () => {
  test('パソコン：枝6本が下から house〜photo、記事数 3/9/8/6/4/2、取り組み数 1/4/4/3/1/1、向きは交互', () => {
    const l = layoutTree(model35(), PC);
    expect(l.branches.map((b) => b.id)).toEqual(HOUSE_TO_PHOTO);
    expect(l.branches.map((b) => b.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(l.branches.map((b) => b.articleCount)).toEqual([3, 9, 8, 6, 4, 2]);
    expect(l.branches.map((b) => b.unitCount)).toEqual([1, 4, 4, 3, 1, 1]);
    expect(l.branches.map((b) => b.dir)).toEqual([-1, 1, -1, 1, -1, 1]);
  });
  test('花は枝の側が32・根っこが3で合わせて35。取り組みごとの花の数は 3 / 3,3,2,1 / 4,2,1,1 / 2,2,2 / 4 / 2', () => {
    const l = layoutTree(model35(), PC);
    expect(l.branches).toHaveLength(6); // 対象があることを先に確かめる
    expect(allFlowers(l)).toHaveLength(32);
    expect(lroots(l).articles).toHaveLength(3);
    expect(l.branches.map((b) => b.units.map((u) => u.flowers.length))).toEqual([[3], [3, 3, 2, 1], [4, 2, 1, 1], [2, 2, 2], [4], [2]]);
    expect(l.branches.map((b) => b.units.map((u) => u.index))).toEqual([[0], [0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2], [0], [0]]);
  });
  test('花の識別は名簿の木の記事（根っこ以外）32本と過不足なく同じ。1本ずつ重ならない', () => {
    const l = layoutTree(model35(), PC);
    const want = base().articles.filter((a) => a.branch !== 'root').map((a) => a.id).sort();
    expect(want).toHaveLength(32);
    expect(allFlowers(l).map((f) => f.articleId).sort()).toEqual(want);
  });
  test('取り組みの中の花は下から公開の順（エオリカシステム・議事録・CMS の例）', () => {
    const l = layoutTree(model35(), PC);
    const fl = (bid, i) => lbranch(l, bid).units[i]?.flowers.map((f) => f.articleId) ?? [];
    expect(fl('house', 0)).toEqual(['nfdb5308c3027', 'n6cb38b24dc84', 'n9b94d881407f']);
    expect(fl('voice', 1)).toEqual(['na619a27af7e6', 'n3b19f11d49e1', 'n9855ad9f24c9']);
    expect(fl('cms', 0)).toEqual(['n2d6405fb21a2', 'nd405add56ac4', 'nba454fddc869', 'n7a895c79a9c5']);
  });
  test('根っこの3本は公開日の古い順に左から（根っこの記事の識別）', () => {
    const l = layoutTree(model35(), PC);
    expect(lroots(l).articles.map((a) => a.articleId)).toEqual(['n3b6c5516f7bb', 'nb3fc7bda4a79', 'n28b40fcdffc7']);
  });
  test('新着の花（isNew）は 12-04 以降の7本（測る①・写真の蔵・Gemini・作付け計画・トークン・全体構想・バックアップ）', () => {
    const l = layoutTree(model35(), PC);
    const flagged = allFlowers(l).filter((f) => f.isNew).map((f) => f.articleId).sort();
    expect(allFlowers(l)).toHaveLength(32);
    expect(flagged).toEqual(['n6a7097acda5b', 'n786182d68776', 'n7967814d9d2a', 'n7a895c79a9c5', 'n9b94d881407f', 'nab9678de2ca6', 'neae4a039c065']);
  });
});

// ─────────────────────────────────────────────
describe('L2 太さは本数で決まる', () => {
  const CASES = [
    ['pc', 0, 1.7], ['pc', 1, 2.65], ['pc', 2, 3.0435029], ['pc', 9, 4.55],
    ['sp', 0, 1.3], ['sp', 1, 2.0], ['sp', 2, 2.2899495], ['sp', 9, 3.4],
  ];
  for (const [mode, n, hw] of CASES) {
    test(`${mode} 本数 ${n} → ${hw}`, () => {
      expect(branchHalfWidth(n, mode)).toBeCloseTo(hw, 6);
    });
  }
  test('多い枝ほど太く、同じ本数なら同じ。1本の枝も描ける太さ（0より大きい）', () => {
    for (const mode of ['pc', 'sp']) {
      let prev = branchHalfWidth(0, mode);
      expect(prev).toBeGreaterThan(0);
      for (let n = 1; n <= 30; n++) {
        const cur = branchHalfWidth(n, mode);
        expect(cur).toBeGreaterThan(prev);
        expect(branchHalfWidth(n, mode)).toBe(cur);
        prev = cur;
      }
    }
  });
  test('絵の枝の太さ（35本・パソコン）は表のとおり', () => {
    const l = layoutTree(model35(), PC);
    const want = [3.3454483, 4.55, 4.3870058, 4.0270152, 3.6, 3.0435029];
    expect(l.branches).toHaveLength(6);
    l.branches.forEach((b, i) => expect(b.halfWidth).toBeCloseTo(want[i], 6));
  });
  test('絵の枝の太さ（35本・スマホ）は表のとおり', () => {
    const l = layoutTree(model35(), SP);
    const want = [2.5124356, 3.4, 3.279899, 3.0146428, 2.7, 2.2899495];
    expect(l.branches).toHaveLength(6);
    l.branches.forEach((b, i) => expect(b.halfWidth).toBeCloseTo(want[i], 6));
  });
  test('花の大きさ r：35本は取り組みの本数が1〜4なのでパソコン 8・スマホ 5.5', () => {
    const pc = allFlowers(layoutTree(model35(), PC));
    const sp = allFlowers(layoutTree(model35(), SP));
    expect(pc).toHaveLength(32);
    expect(sp).toHaveLength(32);
    for (const f of pc) expect(f.r).toBeCloseTo(8, 6);
    for (const f of sp) expect(f.r).toBeCloseTo(5.5, 6);
  });
  test('花の大きさ r：5本の取り組みはパソコン 6.8・スマホ 4.7、20本の取り組みはパソコン 4.2・スマホ 3.2', () => {
    const find = (l, bid, uid) => lbranch(l, bid).units.find((u) => u.id === uid)?.flowers ?? [];
    for (const [o, r5, r20] of [[PC, 6.8, 4.2], [SP, 4.7, 3.2]]) {
      const l = lay(roster70(), o);
      expect(find(l, 'base', 'chain5')).toHaveLength(5);
      expect(find(l, 'think', 'big-unit')).toHaveLength(20);
      for (const f of find(l, 'base', 'chain5')) expect(f.r).toBeCloseTo(r5, 6);
      for (const f of find(l, 'think', 'big-unit')) expect(f.r).toBeCloseTo(r20, 6);
    }
  });
});

// ─────────────────────────────────────────────
describe('L9 幅の違い', () => {
  describe('画面の幅 → 絵の幅（treeViewport）', () => {
    const CASES = [
      [1280, 'pc', 1120], [780, 'pc', 720], [779, 'sp', 398], [375, 'sp', 343], [2000, 'pc', 1120], [320, 'sp', 288],
      [1180, 'pc', 1120], [1181, 'pc', 1120], [1000, 'pc', 940], [430, 'sp', 398], [431, 'sp', 398], [33, 'sp', 1],
    ];
    for (const [cw, mode, width] of CASES) {
      test(`画面 ${cw} → ${mode} ${width}`, () => {
        expect(treeViewport(cw)).toEqual({ mode, width });
      });
    }
    // 数でない・負の幅は0として扱う（0 → スマホ・幅 0）
    for (const [name, v] of [['NaN', NaN], ['負の数', -50], ['undefined', undefined], ['文字', 'abc']]) {
      test(`数でない・負の幅（${name}）は 0 として扱う`, () => {
        expect(treeViewport(v)).toEqual({ mode: 'sp', width: 0 });
      });
    }
    test('前提：数の幅では雛形の値（sp・0）と違う結果になる（上の確かめが空振りでないことの目印）', () => {
      expect(treeViewport(1280)).not.toEqual({ mode: 'sp', width: 0 });
    });
  });

  describe('パソコン（画面 1280 → 幅 1120）の入れ物', () => {
    test('枝6本：gap 80・top 118・地面 608・高さ 678・中心 560', () => {
      const l = layoutTree(model35(), PC);
      expect(l.branches).toHaveLength(6);
      expect(l.mode).toBe('pc');
      expect([l.width, l.top, l.ground, l.height, l.cx]).toEqual([1120, 118, 608, 678, 560]);
    });
    test('枝の y は下から 518・438・358・278・198・118、長さは 201・429・424・348・206・196', () => {
      const l = layoutTree(model35(), PC);
      expect(l.branches.map((b) => b.y)).toEqual([518, 438, 358, 278, 198, 118]);
      expect(l.branches.map((b) => b.len)).toEqual([201, 429, 424, 348, 206, 196]);
    });
    test('文字：枝の名前（treeName）・本数「9本」。向きが右（＋1）の枝は end、左は start', () => {
      const l = layoutTree(model35(), PC);
      expect(l.branches.map((b) => b.label.text)).toEqual([
        'ハウスの環境制御', '声と会議を知識に', 'AIとの付き合い方', 'AIの土台と守り', '栽培と販売の記録', '写真と動画を回す',
      ]);
      expect(l.branches.map((b) => b.label.count)).toEqual(['3本', '9本', '8本', '6本', '4本', '2本']);
      // パソコンは2行目（sub）を出さない（親の決定・2026-12-20。見本はパソコンで「取り組み N・記事 N本」の行を描かない）
      expect(l.branches.map((b) => b.label.sub)).toEqual([null, null, null, null, null, null]);
      expect(l.branches.map((b) => b.label.anchor)).toEqual(['start', 'end', 'start', 'end', 'start', 'end']);
    });
    test('取り組みの名前：35本では14個すべてに付く（取り組みの短い名前）・当たりも14個とも持つ', () => {
      const l = layoutTree(model35(), PC);
      expect(l.branches).toHaveLength(6);
      const us = l.branches.flatMap((b) => b.units);
      expect(us).toHaveLength(14);
      expect(us.map((u) => u.label)).toEqual([
        'エオリカシステム',
        'ひとりごと', '会議の議事録', 'temoco', '文字起こし',
        '歩んだ道のり', '使う人の段階', '農業とAI', '手間と効果',
        'AIの働き手', 'SNSを任せる', '守り',
        '栽培管理アプリ',
        'Eolica Phonte',
      ]);
      for (const u of us) expect(isRect(u.hit)).toBe(true);
    });
    test('枝の当たり・根っこの当たりは大きさのある長方形', () => {
      const l = layoutTree(model35(), PC);
      expect(l.branches).toHaveLength(6);
      for (const b of l.branches) expect(isRect(b.hit)).toBe(true);
      expect(isRect(lroots(l).hit)).toBe(true);
    });
    test('根っこ：種の先は (502,639)・(560,648)・(618,639)。文字は「まず全体像から」・「根っこの3本」', () => {
      const l = layoutTree(model35(), PC);
      const a = lroots(l).articles;
      expect(a).toHaveLength(3);
      [[502, 639], [560, 648], [618, 639]].forEach(([x, y], i) => {
        expect(a[i].x).toBeCloseTo(x, 6);
        expect(a[i].y).toBeCloseTo(y, 6);
      });
      expect(lroots(l).label.text).toBe('まず全体像から');
      expect(lroots(l).label.count).toBe('根っこの3本');
      expect(lroots(l).label.sub).toBeNull();
    });
    test('縦横：パソコンは横長（高さ÷幅 ＜ 1）', () => {
      const l = layoutTree(model35(), PC);
      expect(l.branches).toHaveLength(6);
      expect(l.height / l.width).toBeLessThan(1);
    });
  });

  describe('スマホ（画面 375 → 幅 343）の入れ物', () => {
    test('枝6本：gap 72・top 94・地面 534・高さ 610・中心 171.5', () => {
      const l = layoutTree(model35(), SP);
      expect(l.branches).toHaveLength(6);
      expect(l.mode).toBe('sp');
      expect([l.width, l.top, l.ground, l.height]).toEqual([343, 94, 534, 610]);
      expect(l.cx).toBeCloseTo(171.5, 6);
    });
    test('枝の y は 454・382・310・238・166・94、長さは 122・161.5・161.5・157・122・122（上限 161.5）', () => {
      const l = layoutTree(model35(), SP);
      expect(l.branches.map((b) => b.y)).toEqual([454, 382, 310, 238, 166, 94]);
      expect(l.branches.map((b) => b.len)).toEqual([122, 161.5, 161.5, 157, 122, 122]);
    });
    test('文字：本数は count に出さず（null）、sub に「取り組み 4・記事 9本」。取り組みの名前・当たりは無い', () => {
      const l = layoutTree(model35(), SP);
      expect(l.branches).toHaveLength(6);
      expect(l.branches.map((b) => b.label.count)).toEqual([null, null, null, null, null, null]);
      expect(l.branches.map((b) => b.label.sub)).toEqual([
        '取り組み 1・記事 3本', '取り組み 4・記事 9本', '取り組み 4・記事 8本', '取り組み 3・記事 6本', '取り組み 1・記事 4本', '取り組み 1・記事 2本',
      ]);
      const us = l.branches.flatMap((b) => b.units);
      expect(us).toHaveLength(14);
      for (const u of us) {
        expect(u.label).toBeNull();
        expect(u.hit).toBeNull();
      }
      for (const b of l.branches) expect(isRect(b.hit)).toBe(true);
    });
    test('根っこ：種の先は (127.5,567)・(171.5,576)・(215.5,567)。文字は sub「根っこ・記事 3本」', () => {
      const l = layoutTree(model35(), SP);
      const a = lroots(l).articles;
      expect(a).toHaveLength(3);
      [[127.5, 567], [171.5, 576], [215.5, 567]].forEach(([x, y], i) => {
        expect(a[i].x).toBeCloseTo(x, 6);
        expect(a[i].y).toBeCloseTo(y, 6);
      });
      expect(lroots(l).label.sub).toBe('根っこ・記事 3本');
      expect(lroots(l).label.text).toBe('まず全体像から');
    });
    test('縦長：スマホは 高さ÷幅 ＞ 1', () => {
      const l = layoutTree(model35(), SP);
      expect(l.branches).toHaveLength(6);
      expect(l.height / l.width).toBeGreaterThan(1);
    });
  });

  describe('幅の境目（見本の判定値の両側）での絵', () => {
    test('パソコン 720（画面 780）：枝の長さの上限が 332 に縮む（429・424 は 332）', () => {
      const l = layoutTree(model35(), { mode: 'pc', width: 720 });
      expect(l.branches).toHaveLength(6);
      expect(l.width).toBe(720);
      expect(l.cx).toBe(360);
      expect(l.branches.map((b) => b.len)).toEqual([201, 332, 332, 332, 206, 196]);
    });
    test('スマホ 398（画面 779）：上限 W/2−10＝189 まで伸びる（voice 190→189・think 188・base 157）', () => {
      const l = layoutTree(model35(), { mode: 'sp', width: 398 });
      expect(l.branches).toHaveLength(6);
      expect(l.branches.map((b) => b.len)).toEqual([122, 189, 188, 157, 122, 122]);
    });
  });

  describe('枝が7本になると sp の gap が変わる（6本以下 72・7本以上 64）', () => {
    test('パソコン：36本（solo を足す）は y0 598・地面 688・高さ 758。solo は下から7本目', () => {
      const l = lay(withSoloBranch(), PC);
      expect(l.branches).toHaveLength(7);
      expect([l.top, l.ground, l.height]).toEqual([118, 688, 758]);
      expect(l.branches.map((b) => b.y)).toEqual([598, 518, 438, 358, 278, 198, 118]);
      const s = lbranch(l, 'solo');
      expect([s.index, s.dir, s.y, s.len]).toEqual([6, -1, 118, 196]);
      expect(s.halfWidth).toBeCloseTo(2.65, 6);
      for (const b of l.branches.filter((x) => x.id !== 'solo')) expect(b.halfWidth).toBeGreaterThan(s.halfWidth); // 全枝で最小
    });
    test('スマホ：gap が 64 に変わる。y0 478・地面 558・高さ 634。solo は y 94・長さ 122・太さ 2.0', () => {
      const l = lay(withSoloBranch(), SP);
      expect(l.branches).toHaveLength(7);
      expect([l.top, l.ground, l.height]).toEqual([94, 558, 634]);
      expect(l.branches.map((b) => b.y)).toEqual([478, 414, 350, 286, 222, 158, 94]);
      const s = lbranch(l, 'solo');
      expect([s.y, s.len]).toEqual([94, 122]);
      expect(s.halfWidth).toBeCloseTo(2.0, 6);
    });
    test('6本のときは gap 72（スマホ）で、7本の 64 と違う', () => {
      const six = layoutTree(model35(), SP);
      const seven = lay(withSoloBranch(), SP);
      expect(six.branches).toHaveLength(6);
      expect(seven.branches).toHaveLength(7);
      expect(six.branches[0].y - six.branches[1].y).toBe(72);
      expect(seven.branches[0].y - seven.branches[1].y).toBe(64);
    });
  });

  describe('取り組みの名前の境目（パソコン・base 枝＝取り組み3・記事6・長さ348・間の長さ115）', () => {
    // 9字は 9×11＋8＝107 ≦ 115 → 書く／10字は 118 ＞ 115 → 書かない
    const withShorts = (shorts) => {
      const r = base();
      ['ai-workers', 'sns-delegate', 'guard'].forEach((id, i) => {
        r.units.find((u) => u.id === id).short = shorts[i];
      });
      return validated(r);
    };
    const S9 = '一二三四五六七八九';
    const S10 = '一二三四五六七八九十';
    test('9字は名前が出て、10字は出ない（当たりは出なくても持つ）', () => {
      const l = lay(withShorts([S9, S10, 'ABCDEFGHI']), PC);
      const us = lbranch(l, 'base').units;
      expect(lbranch(l, 'base').len).toBe(348);
      expect(us).toHaveLength(3);
      expect(us.map((u) => u.label)).toEqual([S9, null, 'ABCDEFGHI']);
      for (const u of us) expect(isRect(u.hit)).toBe(true);
    });
    test('取り組みが1つの枝は、名前が長くても必ず出る', () => {
      const r = base();
      const long = 'とても長い取り組みの短い名前がここに入ります。三十字を超えても出る';
      r.units.find((u) => u.id === 'eolica-system').short = long;
      const l = lay(validated(r), PC);
      expect(lbranch(l, 'house').units.map((u) => u.label)).toEqual([long]);
    });
  });
});

// ─────────────────────────────────────────────
describe('L7 1本だけの枝・取り組み', () => {
  for (const [name, o] of [['パソコン', PC], ['スマホ', SP]]) {
    test(`${name}：枝1・取り組み1・記事1だけ（根っこ無し）でも描ける・座標が有限・太さは最小`, () => {
      const l = lay(onlyOne(), o);
      expect(l.branches).toHaveLength(1);
      expect(l.roots).toBeNull();
      expect(allFlowers(l)).toHaveLength(1);
      expect(badNumbers(l)).toEqual([]);
      expect(l.branches[0].halfWidth).toBeCloseTo(branchHalfWidth(1, o.mode), 6);
      expect(l.branches[0].halfWidth).toBeCloseTo(o.mode === 'pc' ? 2.65 : 2.0, 6);
      expect(l.branches[0].len).toBe(o.mode === 'pc' ? 196 : 122);
      expect(renderTreeSvg(l)).toMatch(/^<svg[\s>]/);
      expect(renderTreeSvg(l)).not.toMatch(/NaN|Infinity|undefined/);
    });
  }
});

// ─────────────────────────────────────────────
describe('L10 同じ名簿から2回で同じ座標（乱数の種を固定）', () => {
  const posOf = (l) => allFlowers(l).map((f) => [f.articleId, f.x, f.y, f.r]);
  const fixedOf = (l) => ({
    branches: l.branches.map((b) => [b.id, b.dir, b.y, b.len, b.halfWidth]),
    roots: lroots(l).articles,
    size: [l.width, l.height, l.top, l.ground, l.cx],
  });
  test('前提：枝6本・花32', () => {
    const l = layoutTree(model35(), PC);
    expect(l.branches).toHaveLength(6);
    expect(allFlowers(l)).toHaveLength(32);
  });
  test('同じ名簿を2回：座標も SVG も完全に一致。種を省くのと seed 0 は同じ', () => {
    const a = layoutTree(model35(), PC);
    expect(allFlowers(a)).toHaveLength(32);
    expect(layoutTree(model35(), PC)).toEqual(a);
    expect(layoutTree(model35(), { ...PC, seed: 0 })).toEqual(a);
    expect(renderTreeSvg(layoutTree(model35(), PC))).toBe(renderTreeSvg(a));
  });
  test('相方：種を変える（seed 1）と花の位置・SVG が変わる（乱数が効いている）', () => {
    const a = layoutTree(model35(), PC);
    const b = layoutTree(model35(), { ...PC, seed: 1 });
    expect(allFlowers(a)).toHaveLength(32);
    expect(allFlowers(b)).toHaveLength(32);
    expect(posOf(b)).not.toEqual(posOf(a));
    expect(renderTreeSvg(b)).not.toBe(renderTreeSvg(a));
  });
  test('seed 1 でも枝の y・長さ・太さ・向きと根っこは seed 0 と同じ（乱数が効くのは花の位置などだけ）', () => {
    const a = layoutTree(model35(), PC);
    const b = layoutTree(model35(), { ...PC, seed: 1 });
    expect(a.branches).toHaveLength(6);
    expect(fixedOf(b)).toEqual(fixedOf(a));
  });
  test('seed 1 を2回：座標も SVG も一致', () => {
    const a = layoutTree(model35(), { ...SP, seed: 1 });
    expect(allFlowers(a)).toHaveLength(32);
    expect(layoutTree(model35(), { ...SP, seed: 1 })).toEqual(a);
    expect(renderTreeSvg(layoutTree(model35(), { ...SP, seed: 1 }))).toBe(renderTreeSvg(a));
  });
});

// ─────────────────────────────────────────────
describe('L11 入力の並びに依らない（絵）', () => {
  const orig = layoutTree(model35(), PC);
  const origSvg = renderTreeSvg(orig);
  test('前提：元の絵は枝6本・花32', () => {
    expect(orig.branches).toHaveLength(6);
    expect(allFlowers(orig)).toHaveLength(32);
    expect(origSvg.length).toBeGreaterThan(1000);
  });
  for (const [name, fn] of Object.entries(SHUFFLES)) {
    test(`名簿の枝・取り組み・記事を ${name} で並べ替えても、同じ座標・同じ SVG`, () => {
      const l = lay(reordered(base(), fn), PC);
      expect(l.branches).toHaveLength(6); // 対象があることを先に確かめる（空どうしの一致で緑にならない）
      expect(allFlowers(l)).toHaveLength(32);
      expect(l).toEqual(orig);
      expect(renderTreeSvg(l)).toBe(origSvg);
    });
  }
});

// ─────────────────────────────────────────────
describe('L12 座標が壊れない', () => {
  test('前提：約70本の名簿は枝7本（35本の写し6本＋新しい枝）・花67・根っこ3', () => {
    const l = lay(roster70(), PC);
    expect(l.branches.map((b) => b.id)).toEqual([...HOUSE_TO_PHOTO, 'extra']);
    expect(allFlowers(l)).toHaveLength(67);
    expect(lroots(l).articles).toHaveLength(3);
  });
  test('確かめの道具そのものの試し：NaN・Infinity・負の幅を見つける', () => {
    expect(badNumbers({ a: { r: NaN }, b: [Infinity], width: -1, x: -5 })).toHaveLength(3);
    expect(badNumbers({ a: 1, width: 0, r: 0 })).toEqual([]);
  });
  const ROSTERS = [['35本', R35], ['約70本', roster70]];
  const OPTS = [
    ['パソコン 1120', { mode: 'pc', width: 1120 }],
    ['パソコン 720', { mode: 'pc', width: 720 }],
    ['スマホ 343', { mode: 'sp', width: 343 }],
    ['スマホ 398', { mode: 'sp', width: 398 }],
  ];
  for (const [rn, mk] of ROSTERS) {
    for (const [on, o] of OPTS) {
      for (const seed of [0, 1]) {
        test(`${rn}・${on}・seed ${seed}：数はすべて有限・幅/高さ/r/太さ/長さは負でなく、SVG に NaN・Infinity・undefined が無い`, () => {
          const l = lay(mk(), { ...o, seed });
          expect(l.branches.length).toBeGreaterThanOrEqual(6); // 対象があることを先に確かめる
          expect(allFlowers(l).length).toBeGreaterThanOrEqual(32);
          expect(badNumbers(l)).toEqual([]);
          const svg = renderTreeSvg(l);
          expect(svg).toMatch(/^<svg[\s>]/);
          expect(svg).not.toMatch(/NaN|Infinity|undefined/);
        });
      }
    }
  }
  test('絵の座標と SVG が食い違わない：花の座標（0.1 に丸めた値）が SVG の translate に出る', () => {
    for (const o of [PC, SP]) {
      const l = layoutTree(model35(), o);
      const svg = renderTreeSvg(l);
      expect(allFlowers(l)).toHaveLength(32);
      for (const f of allFlowers(l)) expect(svg).toContain(`translate(${r1(f.x)} ${r1(f.y)})`);
    }
  });
});

// ─────────────────────────────────────────────
describe('L-照合 見本と同じ絵（見本の buildTree を写した照合役と、SVG の文字列が1文字も違わない）', () => {
  const ORACLE = (mode, W, newFrom = '2026-12-04') => mockBuildTree({ ROOT: SK_ROOT, T: SK_T, newFrom, mode, W });
  const MODES = [['pc', 1120], ['pc', 720], ['sp', 343], ['sp', 398]];

  test('照合役の前提：骨組みは名簿の写しと同じ枝・取り組み・公開日（題・URL は持たない）', () => {
    const r = base();
    const sk = [SK_ROOT, ...SK_T];
    expect(sk.map((b) => b.id)).toEqual(['root', ...HOUSE_TO_PHOTO]);
    for (const b of sk) {
      const rb = r.branches.find((x) => x.id === b.id);
      expect([b.name, b.tree, b.short]).toEqual([rb.name, rb.treeName, rb.short]);
      const ru = r.units.filter((u) => u.branch === b.id).sort((p, q) => p.order - q.order);
      if (b.id === 'root') {
        // 根っこの取り組みの短い名前だけは見本が ''・名簿が「根っこの3本」で違う。木の絵には出ない
        // （根っこの文字は枝の tree・short から出す）ので照合には効かない。違いを明示して確かめる（2026-12-20 親）
        expect(b.units.map((u) => u.name)).toEqual(ru.map((u) => u.name));
        expect([b.units[0].short, ru[0].short]).toEqual(['', '根っこの3本']);
      } else {
        expect(b.units.map((u) => [u.name, u.short])).toEqual(ru.map((u) => [u.name, u.short]));
      }
      b.units.forEach((u, i) => {
        const dates = r.articles.filter((a) => a.unit === ru[i].id).map((a) => a.publishedOn).sort();
        expect(u.arts.map((a) => a.d).sort()).toEqual(dates);
        for (const a of u.arts) expect(Object.keys(a).sort()).toEqual(['d', 'id']);
      });
    }
  });
  test('照合役の前提：花は32本（新着7本）・枝6本の絵が出る。新着の境目を動かすと照合役の絵が変わる', () => {
    const o = ORACLE('pc', 1120);
    expect((o.match(/<use href="#fl/g) ?? []).length).toBe(32);
    expect((o.match(/<use href="#fln"/g) ?? []).length).toBe(7);
    expect(o).toContain('ハウスの環境制御');
    expect(ORACLE('pc', 1120, '2026-12-09')).not.toBe(o);
  });
  for (const [mode, W] of MODES) {
    tzTest(`${mode} ${W}：renderTreeSvg(layoutTree(buildTreeModel(35本))) は照合役の絵と同じ`, () => {
      const svg = renderTreeSvg(layoutTree(model35(), { mode, width: W }));
      expect(svg).toBe(ORACLE(mode, W));
    });
  }
  tzTest('新着の境目：asOf を 12-23 にすると境が 12-09 に動き、見本の NEWFROM を 12-09 にした絵と同じ（12-08 のバックアップが印なしになる）', () => {
    const r = base();
    r.asOf = '2026-12-23';
    const svg = renderTreeSvg(layoutTree(buildTreeModel(validated(r)), PC));
    expect(svg).toBe(ORACLE('pc', 1120, '2026-12-09'));
    expect(svg).not.toBe(ORACLE('pc', 1120, '2026-12-04'));
  });
  test('演出（intro）：intro を付けると class に intro が増えるだけで、あとは照合役と同じ', () => {
    const intro = renderTreeSvg(layoutTree(model35(), PC), { intro: true });
    expect(intro).toBe(ORACLE('pc', 1120).replace('id="tree" class="w"', 'id="tree" class="w intro"'));
    const introSp = renderTreeSvg(layoutTree(model35(), SP), { intro: true });
    expect(introSp).toBe(ORACLE('sp', 343).replace('id="tree" class="p"', 'id="tree" class="p intro"'));
    expect(renderTreeSvg(layoutTree(model35(), PC))).not.toContain(' intro');
  });
  test('文字の出方（SVG）：パソコンは「根っこの3本」・本数。スマホは「取り組み 4・記事 9本」・「根っこ・記事 3本」', () => {
    const pc = renderTreeSvg(layoutTree(model35(), PC));
    const sp = renderTreeSvg(layoutTree(model35(), SP));
    expect(pc).toContain('根っこの3本');
    expect(pc).toContain('9本');
    expect(pc).not.toContain('取り組み 4・記事 9本');
    expect(sp).toContain('取り組み 4・記事 9本');
    expect(sp).toContain('根っこ・記事 3本');
    expect(sp).not.toContain('根っこの3本');
  });
});

// ─────────────────────────────────────────────
describe('L-字 木の絵に出る名前は、要素として出ず & lt; で出る（木の絵はブラウザで innerHTML に入る）', () => {
  const H1 = '<script>alert(1)</script>';
  const H2 = '"><img src=x onerror=1>';
  const H3 = "O'Reilly";
  function hostile() {
    const r = base();
    const house = r.branches.find((b) => b.id === 'house');
    Object.assign(house, { treeName: H1, name: H2, short: H1 });
    const voice = r.branches.find((b) => b.id === 'voice');
    Object.assign(voice, { treeName: H3 });
    const root = r.branches.find((b) => b.id === 'root');
    Object.assign(root, { treeName: H1, name: H2, short: H2 });
    const u = r.units.find((x) => x.id === 'eolica-system');
    Object.assign(u, { name: H2, short: H1 });
    return validated(r);
  }
  for (const [mode, W] of [['pc', 1120], ['sp', 343]]) {
    test(`${mode}：枝・根っこ・取り組みの名前に < > " ' があっても、生の要素にならない`, () => {
      const svg = renderTreeSvg(lay(hostile(), { mode, width: W }));
      expect(svg).toMatch(/^<svg[\s>]/); // 対象（絵）が出ている
      expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(svg).toContain('&quot;&gt;&lt;img src=x onerror=1&gt;');
      expect(svg).toContain('O&#39;Reilly');
      expect(svg).not.toMatch(/<script/);
      expect(svg).not.toMatch(/<img/);
      expect(svg).not.toContain("O'Reilly");
    });
  }
  test('取り組みの名前（パソコンの当たりの title）も同じエスケープ', () => {
    const svg = renderTreeSvg(lay(hostile(), PC));
    expect(svg).toContain('「&quot;&gt;&lt;img src=x onerror=1&gt;」');
  });
  test('対照：ふつうの名前の絵には &lt; も &quot; も出ない', () => {
    const svg = renderTreeSvg(layoutTree(model35(), PC));
    expect(svg).toMatch(/^<svg[\s>]/);
    expect(svg.length).toBeGreaterThan(1000);
    expect(svg).not.toContain('&lt;');
    expect(svg).not.toContain('&gt;&lt;');
  });
});
