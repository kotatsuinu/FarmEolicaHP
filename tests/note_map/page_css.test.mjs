// 知識の木 段7：CSS を静的に読んで確かめる（あらすじ P14・P18）。見た目そのものは園主が見る。
// 判定の道具（helpers/css_checks.mjs）が効くことは、実装に依らない固定の CSS で先に確かめる（陽性の確かめ・赤の理由まで固定）。
import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  FONT_TARGETS, TAP_TARGETS, fontProblems, hidingProblems, hidingRulesFound, motionProblems, tapProblems,
} from './helpers/css_checks.mjs';

const CSS_PATH = new URL('../../src/styles/knowledge-tree.css', import.meta.url);
const REAL = fs.readFileSync(CSS_PATH, 'utf8');

const CLEAN = `
.ktree [hidden]{display:none !important}
.js-ready .ktree-hero:not(.sel) .ktree-panel{display:none}
.js-ready .ktree-branch:not(.is-open){display:none}
.ktree .x{opacity:.5;height:10px}
@keyframes grow{from{opacity:0}to{opacity:1}}
`;

describe('P14 判定の道具が効く（陽性の確かめ・実装に依らない）', () => {
  test('P14 陽性 きれいな CSS（.js-ready の下だけ＋例外1つ・keyframes の opacity:0 は数えない）は問題なし', () => {
    expect(hidingProblems(CLEAN)).toEqual([]);
  });
  const bads = [
    ['.ktree-branch:not(.is-open){display:none}', 'hide:.ktree-branch:not(.is-open)|display'],
    ['.ktree .a{visibility:hidden}', 'hide:.ktree .a|visibility'],
    ['.ktree .a{opacity:0}', 'hide:.ktree .a|opacity'],
    ['.ktree .a{height:0}', 'hide:.ktree .a|height'],
    ['.ktree .a{max-height:0px}', 'hide:.ktree .a|max-height'],
    ['.ktree .a{clip-path:inset(50%)}', 'hide:.ktree .a|clip-path'],
    ['.ktree .a{clip:rect(0,0,0,0)}', 'hide:.ktree .a|clip'],
    ['.ktree .a{content-visibility:hidden}', 'hide:.ktree .a|content-visibility'],
    ['.ktree [hidden]{display:none}', 'hide:.ktree [hidden]|display'], // !important が無い例外はだめ
    [':not(.js-ready) .ktree .a{display:none}', 'hide::not(.js-ready) .ktree .a|display'], // js-ready が「無い」とき隠すのは外と同じ
    ['@media (max-width:700px){.ktree .a{display:none}}', 'hide:.ktree .a|display'], // メディアクエリの中も数える
  ];
  for (const [rule, reason] of bads) {
    test(`P14 陽性 外に隠す規則を足すと赤になり、理由は「${reason}」`, () => {
      expect(hidingProblems(CLEAN + rule)).toEqual([reason]);
    });
  }
  test('P14 陽性 隠さない値（opacity:.5・height:10px・display:block）は赤にならない', () => {
    expect(hidingProblems(`.ktree .a{opacity:.5;height:10px;display:block;visibility:visible}`)).toEqual([]);
  });
  test('P14 陽性 実際の CSS に外に隠す規則を足しても、その規則が理由に出る', () => {
    expect(hidingProblems(`${REAL}\n.ktree-panel{display:none}`)).toContain('hide:.ktree-panel|display');
  });
});

describe('P14 実際の CSS（knowledge-tree.css）', () => {
  test('P14 先に「ある」を確かめる：.js-ready の下の絞り込みの規則・舞う葉を消す規則・hidden の例外が在る', () => {
    expect(hidingRulesFound(REAL)).toEqual({ hiddenException: true, branchFilter: true, panelFilter: true, windHidden: true });
  });
  test('P14 隠す規則はすべて .js-ready の下だけ（例外は .ktree [hidden]{display:none !important} の1つ）', () => {
    expect(hidingProblems(REAL)).toEqual([]);
  });
});

describe('P18 判定の道具が効く（陽性の確かめ）', () => {
  test('P18 陽性 本文15px・押す所34px・値の無い対象は、対象ごとに理由つきで赤になる', () => {
    const css = `.ktree .ti{font-size:15px}.ktree .ps{font-size:1rem}.ktree .ac{min-height:34px}.ktree .uj a{min-height:2.75rem}`;
    const f = fontProblems(css);
    expect(f).toContain('font-small:.ti|15px');
    expect(f).not.toContain('font-small:.ps|1rem'); // 1rem＝16px は合格（境目の合格側）
    expect(f).toContain('font-missing:.ul2');
    expect(f).toContain('font-missing:.oa');
    const t = tapProblems(css);
    expect(t).toContain('tap-small:.ac|34px');
    expect(t).not.toContain('tap-small:.uj a|2.75rem'); // 44px ちょうどは合格
    expect(t).toContain('tap-missing:.oth-mag');
  });
  test('P18 陽性 16px・44px ちょうどは問題なし。15.9px・43px は赤', () => {
    const ok = `${FONT_TARGETS.map((s) => `.ktree ${s}{font-size:16px}`).join('')}${TAP_TARGETS.map((s) => `.ktree ${s}{min-height:44px}`).join('')}`;
    expect(fontProblems(ok)).toEqual([]);
    expect(tapProblems(ok)).toEqual([]);
    expect(fontProblems(`${ok}.ktree .ti{font-size:15.9px}`)).toEqual(['font-small:.ti|15.9px']);
    expect(tapProblems(`${ok}@media (max-width:700px){.ktree .ac{min-height:43px}}`)).toEqual(['tap-small:.ac|43px']); // メディアクエリの中も数える
  });
  test('P18 陽性 動きを減らす設定が無い CSS は理由つきで赤。有る CSS は問題なし', () => {
    expect(motionProblems('.ktree .a{color:red}')).toEqual([
      'motion-no-animation-stop', 'motion-no-media', 'motion-no-transition-stop', 'motion-no-wind-hide',
    ]);
    const ok = `@media (prefers-reduced-motion: reduce){.ktree *{animation:none !important;transition:none !important}.ktree .wind{display:none}}`;
    expect(motionProblems(ok)).toEqual([]);
  });
});

describe('P18 実際の CSS（knowledge-tree.css）', () => {
  test('P18 prefers-reduced-motion：.ktree の animation・transition を止め、舞う葉（.wind）を出さない', () => {
    expect(motionProblems(REAL)).toEqual([]);
  });
  test('P18 本文の文字は16px以上（.ti・.ps・.ul2・.ktree-lead・.ol・.oa。それぞれ値が在り、メディアクエリの中も全部）', () => {
    expect(fontProblems(REAL)).toEqual([]);
  });
  test('P18 押す所は高さ44px以上（.ac・枝ボタン・操作ボタン・.uj a・.oth-mag・.oth-latest。それぞれ値が在り、メディアクエリの中も全部）', () => {
    expect(tapProblems(REAL)).toEqual([]);
  });
  test('P18 木が小さいとき（選んだあと）舞う葉を出さない：.js-ready .ktree-hero.sel .wind{display:none}', () => {
    expect(hidingRulesFound(REAL).windHidden).toBe(true);
  });
});
