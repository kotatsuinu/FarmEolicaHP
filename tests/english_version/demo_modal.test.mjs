// 英語のデモの窓の文言（段3-C）の単体テスト。組み立てはしない（速い層）。
// 期待値はこのファイルに手で書く。実装の一覧は「呼んで結果を見る」だけ。
import { describe, it, expect } from 'vitest';
import { DEMO_MODAL_EN } from '../../src/lib/en/demoModal.ts';

const JA = /[　-〿぀-ゟ゠-ヿ㐀-䶿一-鿿！-ﾟ￠-￮※]/;

describe('英語のデモの窓の文言', () => {
  it('手書きの期待どおりの文言', () => {
    expect(DEMO_MODAL_EN.defaultTitle).toBe('Demo');
    expect(DEMO_MODAL_EN.label).toBe('Demo');
    expect(DEMO_MODAL_EN.openInNewTab).toBe('Open in a new tab');
    expect(DEMO_MODAL_EN.closeAria).toBe('Close demo');
    expect(DEMO_MODAL_EN.loading).toBe('Loading');
    expect(DEMO_MODAL_EN.notice).toBe(
      'This demo runs on sample data and is not connected to real data. The demo itself is in Japanese.',
    );
    expect(DEMO_MODAL_EN.iframeTitle('Polyculture board')).toBe('Polyculture board demo');
  });

  it('文言の一覧に日本語の文字が0件（一覧が空で緑にならないよう件数も見る）', () => {
    const texts = Object.values(DEMO_MODAL_EN).map((v) => (typeof v === 'function' ? v('Title') : v));
    expect(texts.length).toBe(7);
    expect(texts.filter((t) => typeof t !== 'string' || t.length === 0)).toEqual([]);
    expect(texts.filter((t) => JA.test(t))).toEqual([]);
  });

  it('陽性の確かめ：日本語を含む文は拾う', () => {
    expect(JA.test('デモ')).toBe(true);
    expect(JA.test('Open in a new tab')).toBe(false);
  });
});
