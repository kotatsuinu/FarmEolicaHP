// 出荷予報の暦 段1：画面の部品（ForecastCalendar.astro）を本物の描き方で描く（あらすじ 5.5 の R-1〜R-5）。
// 段2 で写真と買うボタン、段3 で問い合わせの引き継ぎを足すときに、R-1（いまの花の位置）と R-4（写真の説明・リンク）を広げる
import { describe, test, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import { buildCalendarView } from '../../src/lib/shipmentForecast/calendar.ts';
import { renderComponent, closeAstro } from './helpers/astro_container.mjs';
import { countAttr, LEAK } from './helpers/builders.mjs';
import { f0, realNames, dec, r, item, NAMES } from './helpers/calendar_inputs.mjs';

const COMPONENT = '/src/components/forecast/ForecastCalendar.astro';
afterAll(closeAstro);

const render = (view) => renderComponent(COMPONENT, { view });
// 写真と買うボタンのある画面は now.test.mjs。ここでは渡さない
const build = (forecast, names = NAMES) => buildCalendarView({ forecast, names, products: [], photos: { crops: {} } });
const renderForecast = (forecast, names) => render(build(forecast, names));
const renderF0 = () => renderForecast(f0(), realNames());
const count = (html, needle) => html.split(needle).length - 1;
const NOTE = '植えた本数の目安です。出荷できる本数や、品質をお約束する本数ではありません。時期は前後することがあります';

/** 目印の付いた要素の中の文字（入れ子の無い小さな要素用） */
const textsOf = (html, attr) =>
  [...html.matchAll(new RegExp(String.raw`<(\w+)[^>]*\b${attr}(?=[\s=>])[^>]*>([\s\S]*?)</\1>`, 'g'))].map((m) =>
    m[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(),
  );
/** 開発用の目印と、空白の数の違いだけをそろえる */
const normalize = (html) => html.replace(/ data-astro-source-(?:file|loc)="[^"]*"/g, '').replace(/\s+/g, ' ').trim();
const before = (name) => fs.readFileSync(new URL(`./fixtures/before_${name}.html`, import.meta.url), 'utf8');

describe('R 画面', () => {
  test('R-1 上からの順が仕様どおり。注意書きは1回', async () => {
    const html = await renderF0();
    const order = ['data-title', '12月26日 朝の時点', 'data-calendar', 'data-month-list', NOTE, 'data-ask'].map((s) => html.indexOf(s));
    expect(order.every((i) => i >= 0), String(order)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(textsOf(html, 'data-title')).toEqual(['12月から4月までに出る花']);
    expect(count(html, '<h1')).toBe(1);
    expect(count(html, NOTE)).toBe(1);
    expect(html).toContain('data-forecast-state="present"');
    expect(html).not.toContain('出荷予報を準備しています');
  }, 120000);

  test('R-2 帯に文字で状態が出て、読み上げ用の文もある', async () => {
    const html = await renderF0();
    expect(textsOf(html, 'data-bar-status')).toEqual(['出荷中', '生育中', '生育中', '生育中']);
    expect(textsOf(html, 'data-spoken')).toEqual([
      'ストック ハイカルテット、12月、出荷中',
      'ストック アーリーアイアン、1月から2月、生育中',
      'ストック カルテット、3月、生育中',
      'キンギョソウ レジェ、3月から4月、生育中',
    ]);
  });

  test('R-2b 中身の数：帯4・一覧の月5・品種の行16。月ごとの問い合わせが5つ', async () => {
    const html = await renderF0();
    expect(countAttr(html, 'data-bar')).toBe(4);
    expect(countAttr(html, 'data-month')).toBe(5);
    expect(countAttr(html, 'data-row')).toBe(16);
    for (const m of [12, 1, 2, 3, 4]) expect(html).toMatch(new RegExp(`>\\s*${m}月の花を問い合わせる`));
    expect(html).toContain('ストック アーリーアイアン（3色）が、1月から続いて出ます');
    const rows = [...html.matchAll(/<li[^>]*\bdata-row(?=[\s=>])[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
    expect(rows.slice(0, 3)).toEqual(['写真は準備中 マリン 薄紫 約1千本', '写真は準備中 ホワイト 白 約1千本', '写真は準備中 チェリー ピンク 約1千本']);
  });

  test('R-2c 帯の位置：始まりと終わりの月が、暦の列に合う（終わりは「次の線」まで）', async () => {
    const html = await renderF0();
    const cols = [...html.matchAll(/\bdata-bar-fill[^>]*style="grid-column:\s*(\d+)\s*\/\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(cols).toEqual([
      [1, 2],
      [2, 4],
      [4, 5],
      [4, 6],
    ]);
  });

  test('R-2d 「○月から」「続く」「その先」が、当てはまる花にだけ出る', async () => {
    const plain = await renderF0();
    expect(countAttr(plain, 'data-from-label')).toBe(0);
    expect(countAttr(plain, 'data-continues')).toBe(0);
    expect(plain).not.toContain('その先');
    const html = await renderForecast(
      dec([item('ストック', [r('アルファ赤', '2027-02', null), r('ベータ赤', '2027-05', '2027-06'), r('ガンマ赤', '2027-06', '2027-06')])]),
    );
    expect(textsOf(html, 'data-from-label')).toEqual(['2月から']);
    expect(countAttr(html, 'data-continues')).toBe(1);
    expect(textsOf(html, 'data-beyond')).toEqual(['その先：6月 ストック ガンマ']);
  });

  test.each(['missing', 'empty'])('R-3 %s の画面は、今の部品の出力と全文が同じ', async (state) => {
    const view = state === 'missing' ? { state } : { state, asOf: '12月26日 朝の時点', generatedAt: '2026-12-26T04:00:07+09:00' };
    expect(before(state)).toContain(`data-forecast-state="${state}"`);
    expect(normalize(await render(view))).toBe(normalize(before(state)));
  });

  test('R-4 名前に入った記号は文字として出る', async () => {
    const names = { crops: { '<script>alert(1)</script>': { series: { 'A&B': { '"q"': '<b>色</b>' } } } } };
    const html = await renderForecast(
      dec([item('<script>alert(1)</script>', [r('A&B"q"', '2026-12', '2027-01', 'growing', '<i>約1千本</i>'), r('A&B"q"', '2027-07', '2027-07')])]),
      names,
    );
    for (const raw of ['<script>alert(1)', 'A&B', '<b>色</b>', '<i>約1千本</i>']) expect(html, raw).not.toContain(raw);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('A&amp;B');
    expect(html).toMatch(/(&quot;|&#34;)q(&quot;|&#34;)/);
    expect(html).toContain('&lt;b&gt;色&lt;/b&gt;');
  });

  test('R-5 知らない項目は出ない（入力と表示用の形の、各階層に目印）', async () => {
    const mark = (o, i) => Object.assign(o, { cultivation_no: LEAK.strings[i % LEAK.strings.length], planned_count: LEAK.numbers[i % LEAK.numbers.length], memo: LEAK.strings[4] });
    const f = f0();
    mark(f, 0);
    f.items.forEach((it, i) => {
      mark(it, i + 1);
      it.rows.forEach((x, j) => mark(x, i + j));
    });
    const view = build(f, realNames());
    mark(view, 2);
    let n = 0;
    for (const list of [view.months, view.bars, view.monthList, view.monthList.flatMap((m) => m.groups), view.monthList.flatMap((m) => m.groups.flatMap((g) => g.rows))]) {
      expect(list.length).toBeGreaterThan(0);
      list.forEach((o) => mark(o, n++));
    }
    const html = await render(view);
    expect(html).toContain('ハイカルテット');
    expect(countAttr(html, 'data-row')).toBe(16);
    for (const m of LEAK.strings) expect(html, m).not.toContain(m);
    for (const x of LEAK.numbers) expect(html.match(new RegExp(`(?<![0-9.])${x}(?![0-9])`)), String(x)).toBeNull();
  });

  test('R-6 本数や色のひとことの無い行・品種名の無い行で、「null」や空の欄が出ない', async () => {
    const html = await renderForecast(dec([item('ストック', [r('アルファ白', '2027-01', '2027-01', 'growing', null), r(null, '2027-01', '2027-01', 'growing', null)])]));
    expect(html).not.toMatch(/null|undefined|NaN/);
    expect(countAttr(html, 'data-row')).toBe(2);
    expect(countAttr(html, 'data-count')).toBe(0);
    expect(countAttr(html, 'data-color-note')).toBe(0);
    const full = await renderForecast(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-01')])]));
    expect([countAttr(full, 'data-count'), countAttr(full, 'data-color-note')]).toEqual([1, 1]);
  });
});
