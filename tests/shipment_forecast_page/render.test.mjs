// 出荷予報の部品（ForecastCalendar.astro）の、中身の無い2つの状態を Astro の Container API で描いて確かめる（中身のある画面は calendar_render.test.mjs・now.test.mjs）。
// 入力は「表示用の形」を手で書いたもの（view.ts を通さない＝部品だけを確かめる）。
import { describe, test, expect, afterAll } from 'vitest';
import { renderComponent, closeAstro } from './helpers/astro_container.mjs';
import { countAttr } from './helpers/builders.mjs';

const COMPONENT = '/src/components/forecast/ForecastCalendar.astro';
afterAll(closeAstro);

const GEN = '2026-11-13T04:30:00+09:00';
const ASOF = '11月13日 朝の時点';
const NOTE = '植えた本数の目安です。出荷できる本数や、品質をお約束する本数ではありません';
const EMPTY_TEXT = 'いま載せられる品目はありません。出荷の見込みはお問い合わせください';

const render = (view) => renderComponent(COMPONENT, { view });

describe('Container API の土台', () => {
  // 最初の1件で開発用サーバを起動して部品を読み込む。重い処理の順番待ちで遅れても誤報にしない
  test('R-0 健全性：入れ物の部品を Container で描ける（例外にならず文字列が返る）', async () => {
    const html = await render({ state: 'missing' });
    expect(typeof html).toBe('string');
  }, 120000);
});

describe('中身の無い2つの状態（V1）', () => {
  test('V1-missing 「出荷予報を準備しています」だけ。区分も注意書きも出さない', async () => {
    const html = await render({ state: 'missing' });
    expect(html).toContain('data-forecast-state="missing"');
    expect(html).toContain('出荷予報を準備しています');
    expect(countAttr(html, 'data-calendar')).toBe(0);
    expect(html).not.toContain(NOTE);
    expect(html).not.toContain('朝の時点');
  });

  test('V1-empty 見出し・日付・0件の文言。本数の注意書きは出さない', async () => {
    const html = await render({ state: 'empty', asOf: ASOF, generatedAt: GEN });
    expect(html).toContain('data-forecast-state="empty"');
    expect(html).toMatch(/<h[12][^>]*>[^<]*出荷予報/);
    expect(html).toContain(ASOF);
    expect(html).toContain(EMPTY_TEXT);
    expect(countAttr(html, 'data-calendar')).toBe(0);
    expect(html).not.toContain(NOTE);
    expect(html).not.toContain('出荷予報を準備しています');
  });
});
