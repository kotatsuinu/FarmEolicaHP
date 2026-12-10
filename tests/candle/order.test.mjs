// B 並び（速い層）。期待は手で並べる（テストのあらすじ 2章 B・付録 A）。
import { describe, it, expect } from 'vitest';
import { sortItems, shelvesOf, visibleSeries, formsWithItems, isSelectable, stateLabel } from '../../src/lib/candle/order.ts';
import { FORMS, FORMS_WITH_PL, SERIES, ITEMS, SHUFFLED, CTX, rec, nos } from './fixtures.mjs';

describe('B 並び', () => {
  it('B-01 一覧の並び：選べる物が先→シリーズ→形→番号。選べない物は最後', () => {
    expect(nos(SHUFFLED)).not.toEqual(nos(ITEMS)); // 入力は並んだ順で渡していない
    expect(nos(sortItems(SHUFFLED, CTX))).toEqual([
      'Aka-LT-001', 'Aka-LT-002', 'Aka-MN-001', 'Yoi-LT-001', 'Yoi-LT-002', 'Yoi-MN-001', 'Hin-LT-001',
      'Aka-LT-003', 'Hin-LT-002', 'Hin-MN-001',
    ]);
  });

  it('B-02 小さい番号の物が売れても最後に回る', () => {
    const items = [rec('Aka-LT-003', 'aka', ['red'], 'available'), rec('Aka-LT-001', 'aka', ['red'], 'sold'), rec('Aka-LT-002', 'aka', ['red'], 'available')];
    expect(nos(shelvesOf(items, 'aka', CTX)[0].items)).toEqual(['Aka-LT-002', 'Aka-LT-003', 'Aka-LT-001']);
  });

  it('B-03 選べる物が全部の後ろに回らない（番号が一番大きくても先）', () => {
    const items = [
      rec('Aka-LT-001', 'aka', ['red'], 'sold'),
      rec('Aka-LT-002', 'aka', ['red'], 'sold'),
      rec('Aka-LT-003', 'aka', ['red'], 'available'),
      rec('Aka-MN-001', 'aka', ['red'], 'few'),
    ];
    expect(nos(sortItems(items, CTX))).toEqual(['Aka-LT-003', 'Aka-MN-001', 'Aka-LT-001', 'Aka-LT-002']);
  });

  it('B-04 few は選べる側に並ぶ', () => {
    const items = [rec('Aka-LT-003', 'aka', ['red'], 'sold'), rec('Yoi-MN-001', 'yoi', ['purple'], 'few')];
    expect(nos(sortItems(items, CTX))).toEqual(['Yoi-MN-001', 'Aka-LT-003']);
  });

  it('B-05 order の指定が番号より先', () => {
    const items = [rec('Aka-LT-001', 'aka', ['red'], 'available', { order: 2 }), rec('Aka-LT-002', 'aka', ['red'], 'available', { order: 1 })];
    expect(nos(sortItems(items, CTX))).toEqual(['Aka-LT-002', 'Aka-LT-001']);
  });

  it('B-06 「選べない」は sold と none だけ', () => {
    const got = ['available', 'sold', 'ok', 'few', 'none'].map(isSelectable);
    expect(got).toEqual([true, false, true, true, false]);
  });

  it('B-07 札の文言', () => {
    expect(['ok', 'few', 'none', 'sold', 'available'].map(stateLabel)).toEqual(['あり', '残りわずか', '今はなし', 'お迎え済み', '']);
    expect(() => stateLabel('???')).toThrow();
  });

  it('B-08 棚は形ごとに1本。形の並びは形の表の順（入力はミニが先でも）', () => {
    const items = [
      rec('Hin-MN-001', 'hin', ['yellow'], 'none'),
      rec('Hin-LT-002', 'hin', ['yellow'], 'sold'),
      rec('Hin-LT-001', 'hin', ['yellow'], 'available'),
      rec('Aka-LT-001', 'aka', ['red'], 'available'),
    ];
    const shelves = shelvesOf(items, 'hin', CTX);
    expect(shelves.map((s) => s.form)).toEqual(['LT', 'MN']);
    expect(nos(shelves[0].items)).toEqual(['Hin-LT-001', 'Hin-LT-002']);
    expect(nos(shelves[1].items)).toEqual(['Hin-MN-001']);
  });

  it('B-09 1点も無いシリーズは出さず、止めない', () => {
    const items = ITEMS.filter((i) => i.series !== 'yoi');
    expect(visibleSeries(items, SERIES).map((s) => s.id)).toEqual(['aka', 'hin']);
    expect(visibleSeries([], SERIES)).toEqual([]);
  });

  it('B-10 1点以上ある形だけ説明を出す', () => {
    const items = ITEMS.filter((i) => i.form === 'LT');
    expect(formsWithItems(items, FORMS_WITH_PL).map((f) => f.code)).toEqual(['LT']);
    expect(formsWithItems(ITEMS, FORMS_WITH_PL).map((f) => f.code)).toEqual(['LT', 'MN']);
  });

  it('B-11 入力の配列を書き換えず、2回呼んで同じ', () => {
    const input = [...SHUFFLED];
    const before = nos(input);
    const a = nos(sortItems(input, CTX));
    const b = nos(sortItems(input, CTX));
    expect(a).toEqual(b);
    expect(nos(input)).toEqual(before);
    const seriesIn = [...SERIES];
    visibleSeries(ITEMS, seriesIn);
    expect(seriesIn.map((s) => s.id)).toEqual(SERIES.map((s) => s.id));
  });

  it('B-12 シリーズの並びは order の昇順', () => {
    const series = [
      { id: 'a', name: 'A', head: 'Aaa', order: 2 },
      { id: 'b', name: 'B', head: 'Bbb', order: 1 },
      { id: 'c', name: 'C', head: 'Ccc', order: 3 },
    ];
    const items = [rec('Aaa-LT-001', 'a', ['red'], 'available'), rec('Bbb-LT-001', 'b', ['red'], 'available'), rec('Ccc-LT-001', 'c', ['red'], 'available')];
    expect(visibleSeries(items, series).map((s) => s.id)).toEqual(['b', 'a', 'c']);
    // 一覧でもシリーズの塊が order の順
    expect(nos(sortItems(items, { series, forms: FORMS }))).toEqual(['Bbb-LT-001', 'Aaa-LT-001', 'Ccc-LT-001']);
  });

  it('B-13 代表作を先頭に。選べる物が0点でも写真は出す', () => {
    const series = [
      { id: 'a', name: 'A', head: 'Aaa', order: 1 },
      { id: 'b', name: 'B', head: 'Bbb', order: 2, rep: true, cover: 'b-cover.jpg' },
    ];
    const items = [rec('Aaa-LT-001', 'a', ['red'], 'available'), rec('Bbb-LT-001', 'b', ['red'], 'sold')];
    const out = visibleSeries(items, series);
    expect(out.map((s) => s.id)).toEqual(['b', 'a']);
    expect(out[0].cover).toBe('b-cover.jpg');
  });

  it('B-14 order が一部の物にだけあるとき：ある物が先、無い物は後ろで番号順。選べない物が最後', () => {
    const series = [{ id: 'tst', name: '試験', head: 'Tst', order: 1, rep: true }];
    const items = [
      rec('Tst-LT-004', 'tst', ['red'], 'available', { order: 2 }),
      rec('Tst-LT-001', 'tst', ['red'], 'available'),
      rec('Tst-LT-003', 'tst', ['red'], 'available', { order: 1 }),
      rec('Tst-LT-002', 'tst', ['red'], 'available'),
      rec('Tst-LT-005', 'tst', ['red'], 'sold', { order: 1 }),
    ];
    const expected = ['Tst-LT-003', 'Tst-LT-004', 'Tst-LT-001', 'Tst-LT-002', 'Tst-LT-005'];
    expect(nos(sortItems(items, { series, forms: FORMS }))).toEqual(expected);
    expect(nos(shelvesOf(items, 'tst', { series, forms: FORMS })[0].items)).toEqual(expected);
  });
});
