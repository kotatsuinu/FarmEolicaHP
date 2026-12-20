// 知識の木 段7：P21（陽性の確かめ）P9・P10 の判定の道具が効く。
// 実装に依らない：エスケープしない偽の描き方（文字列を生でつなぐ）の出力で、判定が決まった理由で赤になる。
// 相方：エスケープした正しい描き方の出力は問題なし（空振りでなく、判定が「良い」ものを通す）。
import { describe, expect, test } from 'vitest';
import { REASON, embeddedRoster, pageProblems } from './helpers/page_checks.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeJson = (o) =>
  JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// 偽の描き方：safe=false は文字を生でつなぐ（実装が誤ったときの姿）
function fakeRender(titles, { safe }) {
  const e = safe ? esc : (s) => s;
  const j = safe ? safeJson : JSON.stringify;
  const body = titles.map((t) => `<p class="ti">${e(t)}</p>`).join('');
  return `<!DOCTYPE html><html><body><div id="ktree-panel"><h2>${e('枝')}</h2>${body}</div><script type="application/json" id="ktree-data">${j({ articles: titles.map((title) => ({ title })) })}</script></body></html>`;
}

const A = '<b>x</b>';
const B = '<script>alert(1)</script>';
const C = '"><img src=x onerror=1>';
const D = '</script><script>alert(1)</script>';

describe('P21 判定の道具の陽性の確かめ', () => {
  test('P21 相方 エスケープした描き方は問題なし（4つの悪い題を全部入れても）。題は読み戻すと元のまま', () => {
    const html = fakeRender([A, B, C, D, 'ふつうの題'], { safe: true });
    expect(pageProblems(html)).toEqual([]);
    expect(embeddedRoster(html).articles.map((a) => a.title)).toEqual([A, B, C, D, 'ふつうの題']);
  });
  test('P21 <b>x</b> を生でつなぐ → 「injected-b」と、埋め込みの生の < >（embed-raw-lt・embed-raw-gt）', () => {
    expect(pageProblems(fakeRender([A], { safe: false }))).toEqual([REASON.injectedB, REASON.rawGt, REASON.rawLt].sort());
  });
  test('P21 <script>alert(1)</script> を生でつなぐ → 「script-element-with-payload」が出る', () => {
    const problems = pageProblems(fakeRender([B], { safe: false }));
    expect(problems).toContain(REASON.scriptPayload);
  });
  test('P21 "><img src=x onerror=1> を生でつなぐ → 「onerror-attr」「injected-img」が出る', () => {
    const problems = pageProblems(fakeRender([C], { safe: false }));
    expect(problems).toContain(REASON.onAttr);
    expect(problems).toContain(REASON.injectedImg);
  });
  test('P21 </script><script>alert(1)</script> を生でつなぐ → 埋め込みが途中で閉じて「json-unreadable」＋別のスクリプトが出る', () => {
    const problems = pageProblems(fakeRender([D], { safe: false }));
    expect(problems).toContain(REASON.jsonUnreadable);
    expect(problems).toContain(REASON.scriptPayload);
  });
  test('P21 エスケープしたのに埋め込みだけ生で出すと「embed-raw-lt」「embed-raw-gt」だけ（P10 の判定が単独で効く。ほかの理由は出ない）', () => {
    const html = `<!DOCTYPE html><html><body><p>${esc(A)}</p><script type="application/json" id="ktree-data">${JSON.stringify({ t: A })}</script></body></html>`;
    expect(pageProblems(html)).toEqual([REASON.rawGt, REASON.rawLt].sort());
  });
  test('P21 埋め込みの名簿が無い HTML は「no-data-script」', () => {
    expect(pageProblems('<!DOCTYPE html><html><body><p>x</p></body></html>')).toEqual([REASON.noData]);
  });
  test('P21 U+2028 を生で埋め込むと「embed-raw-u2028」', () => {
    const html = `<!DOCTYPE html><html><body><script type="application/json" id="ktree-data">${JSON.stringify({ t: 'a\u2028b' }).replace(/\u2028/g, '\u2028')}</script></body></html>`;
    // JSON.stringify は U+2028 をそのまま出す（エスケープしない）
    expect(pageProblems(html)).toEqual([REASON.rawLs]);
  });
});
