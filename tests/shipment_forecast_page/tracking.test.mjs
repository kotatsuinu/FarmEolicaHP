// 出荷予報 段3：押した所を数える印（あらすじ7章の A-1。押して数える A-2・A-3 は本物のブラウザで見る）
import { describe, test, expect, afterAll } from 'vitest';
import { closeAstro, renderComponent } from './helpers/astro_container.mjs';
import { f0, jan } from './helpers/calendar_inputs.mjs';
import { view } from './helpers/product_inputs.mjs';

afterAll(closeAstro);
/** 属性の値。名前だけの属性（data-track-month）は空文字、属性が無ければ undefined（ブラウザの読み方と同じ） */
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}(?:="([^"]*)")?(?=[\\s>])`));
  return m ? (m[1] ?? '') : undefined;
};
const LINE = /^https:\/\/(lin\.ee|line\.me|page\.line\.me)\//;
/** 画面の全部のリンクを、上から［行き先の種類, 場所, 月］と、本当の行き先で出す */
async function links(v) {
  const html = await renderComponent('/src/components/forecast/ForecastCalendar.astro', { view: v });
  return [...html.matchAll(/<a\b[^>]*>/g)].map(([tag]) => {
    const href = attr(tag, 'href').replaceAll('&amp;', '&');
    return { mark: ['data-track-to', 'data-track-at', 'data-track-month'].map((n) => attr(tag, n)), real: href.startsWith('/products/') ? 'product' : LINE.test(href) ? 'line' : href.startsWith('/contact/') ? 'contact' : href };
  });
}

describe('A-1 押せる所の全部に、行き先・場所・月の印', () => {
  test('F0＋G0：商品2・LINE2・問い合わせ7。印の種類は本当の行き先と同じ', async () => {
    const all = await links(view(f0()));
    expect(all.map((l) => l.mark)).toEqual([
      ['product', 'now', '2026-12'],
      ['product', 'now', '2026-12'],
      ['line', 'now', '2026-12'],
      ['contact', 'month', '2026-12'],
      ['contact', 'month', '2027-01'],
      ['contact', 'month', '2027-02'],
      ['contact', 'month', '2027-03'],
      ['contact', 'month', '2027-04'],
      ['line', 'footer', ''],
      ['contact', 'footer', ''],
      ['contact', 'footer', ''],
    ]);
    for (const l of all) expect(l.real).toBe(l.mark[0]);
  }, 120000);

  test('いまの花の月は「今月」。次の花（2月から）を出しているときも、書き出しの月', async () => {
    const f = jan(f0().items.map((it) => ({ ...it, rows: it.rows.filter((x) => x.variety.startsWith('カルテット')) })).filter((it) => it.rows.length));
    const photos = { crops: { ストック: { varieties: { カルテットマリン: { src: '/images/forecast/a.jpg', alt: 'a' } } } } };
    const all = await links(view(f, { photos }));
    expect(all[0].mark).toEqual(['line', 'now', '2027-01']);
    expect(all[1].mark).toEqual(['contact', 'month', '2027-03']);
  });
});
