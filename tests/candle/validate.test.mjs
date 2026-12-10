// A 番号と検査・ビルドを止める9つ（速い層）。期待は手で書く（テストのあらすじ 2章 A）。
import { describe, it, expect } from 'vitest';
import { validateCandles, assertCandles, findDuplicateNumbers, checkNumberFormat } from '../../src/lib/candle/validate.ts';
import { FORMS, FORMS_WITH_PL, PRICES, SERIES, ITEMS, LEDGER, rec, inputWith } from './fixtures.mjs';

const errorsOf = (over) => validateCandles(inputWith(over)).errors;
const one = (r) => [r];

describe('A-1 番号の形と照合', () => {
  it('A-01 正しい番号は通る（見本10点で誤り0件）', () => {
    expect(validateCandles(inputWith({})).errors).toEqual([]);
    expect(errorsOf({ items: one(ITEMS[0]) })).toEqual([]);
  });

  it('A-02 略号は形の表にある物だけ通る', () => {
    const r = rec('Aka-LT-001', 'aka', ['red'], 'available');
    const item = { ...r, no: 'Aka-PL-001', folder: 'Aka-PL-001', form: 'PL', size: '大' };
    const prices = [...PRICES, { form: 'PL', size: '大', yen: 3000, status: 'available' }];
    const before = validateCandles(inputWith({ items: [item], prices }));
    expect(before.errors.length).toBeGreaterThan(0);
    expect(before.errors.join('\n')).toContain('PL');
    const after = validateCandles(inputWith({ items: [item], prices, forms: FORMS_WITH_PL }));
    expect(after.errors).toEqual([]);
  });

  // A-03〜A-11 は「止まる」番号。フォルダ名・no を同じ値にして、番号の形だけを違えて見る
  const badNos = [
    ['A-03', '通し番号が1けた', 'Aka-LT-1'],
    ['A-04', 'シリーズ頭が小文字', 'aka-LT-001'],
    ['A-05', '略号が表外', 'Aka-XX-001'],
    ['A-06', '通し番号が4けた', 'Aka-LT-0001'],
    ['A-07', '頭3文字がすべて大文字', 'AKA-LT-001'],
    ['A-08', '頭が2文字', 'Ak-LT-001'],
    ['A-08', '頭が4文字', 'Akaa-LT-001'],
    ['A-09', '略号が小文字', 'Aka-lt-001'],
    ['A-10', '末尾に改行', 'Aka-LT-001\n'],
    ['A-10', '末尾に空白', 'Aka-LT-001 '],
    ['A-11', '通し番号が数字でない', 'Aka-LT-00A'],
  ];
  for (const [id, name, no] of badNos) {
    it(`${id} ${name}は止まる（${JSON.stringify(no)}）`, () => {
      const bad = { ...rec('Aka-LT-001', 'aka', ['red'], 'available'), no, folder: no };
      const errs = errorsOf({ items: [bad] });
      expect(errs.length).toBeGreaterThan(0);
      // 番号の誤りの文は、見た目の番号（改行は文字にして1行）を含む
      expect(errs.some((e) => e.includes(no.replace(/\n/g, '\\n')))).toBe(true);
    });
  }

  it('A-03 メッセージに Aka-LT-1 を含む', () => {
    const bad = { ...rec('Aka-LT-001', 'aka', ['red'], 'available'), no: 'Aka-LT-1', folder: 'Aka-LT-1' };
    expect(errorsOf({ items: [bad] }).join('\n')).toContain('Aka-LT-1');
  });

  it('A-12 通し番号 000 は形としては通る', () => {
    expect(checkNumberFormat('Aka-LT-000', FORMS)).toBeNull();
    expect(errorsOf({ items: one(rec('Aka-LT-000', 'aka', ['red'], 'available')) })).toEqual([]);
  });

  it('A-13 頭3文字がシリーズと違うと止まる', () => {
    const bad = rec('Hin-LT-001', 'aka', ['red'], 'available');
    const errs = errorsOf({ items: [bad] });
    expect(errs.length).toBe(1);
    expect(errs[0]).toContain('Hin-LT-001');
  });

  it('A-14 略号が form の欄と違うと止まる', () => {
    const bad = { ...rec('Aka-MN-001', 'aka', ['red'], 'ok'), form: 'LT', size: '大', kind: 'single', state: 'available' };
    const errs = errorsOf({ items: [bad] });
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.join('\n')).toContain('Aka-MN-001');
  });

  it('A-15 フォルダ名が no と違うと止まる', () => {
    const bad = { ...rec('Aka-LT-002', 'aka', ['red'], 'available'), folder: 'Aka-LT-001' };
    const errs = errorsOf({ items: [bad], ledger: [{ no: 'Aka-LT-001' }] });
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.join('\n')).toContain('Aka-LT-002');
  });

  it('A-16 同じ番号の重複は止まる', () => {
    const a = rec('Aka-LT-001', 'aka', ['red'], 'available');
    const b = { ...a, folder: 'Aka-LT-001-copy' };
    const errs = errorsOf({ items: [a, b], ledger: [{ no: 'Aka-LT-001' }, { no: 'Aka-LT-001-copy' }] });
    expect(errs.some((e) => e.includes('Aka-LT-001') && e.includes('重複'))).toBe(true);
  });

  it('A-17 大文字小文字違いも重複とみなす（重複を数える関数に直接渡す）', () => {
    expect(findDuplicateNumbers(['Aka-LT-001', 'AKA-LT-001'])).toHaveLength(1);
    expect(findDuplicateNumbers(['Aka-LT-001', 'Aka-LT-002', 'Yoi-LT-001'])).toEqual([]);
  });

  it('A-18 フォルダがあるのに台帳に無いと止まる', () => {
    const ledger = LEDGER.filter((r) => r.no !== 'Aka-LT-001');
    const errs = errorsOf({ ledger });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('Aka-LT-001');
  });

  it('A-18 相方：フォルダ Aka-LT-004 だけあって台帳に無い', () => {
    const extra = rec('Aka-LT-004', 'aka', ['red'], 'available');
    const errs = errorsOf({ items: [...ITEMS, extra], ledger: LEDGER });
    expect(errs.join('\n')).toContain('Aka-LT-004');
  });

  it('A-19 台帳にあるのにフォルダが無いと止まる', () => {
    const errs = errorsOf({ ledger: [...LEDGER, { no: 'Aka-LT-005' }] });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('Aka-LT-005');
  });

  it('A-20 退役の印のある行はフォルダが無くても通る', () => {
    expect(errorsOf({ ledger: [...LEDGER, { no: 'Aka-LT-006', retired: true }] })).toEqual([]);
  });

  it('A-21 台帳とフォルダが完全に一致なら通る', () => {
    expect(LEDGER).toHaveLength(10);
    expect(errorsOf({})).toEqual([]);
  });

  it('A-22 退役の番号のフォルダが残っていたら止まる', () => {
    const extra = rec('Aka-LT-006', 'aka', ['red'], 'available');
    const errs = errorsOf({ items: [...ITEMS, extra], ledger: [...LEDGER, { no: 'Aka-LT-006', retired: true }] });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain('Aka-LT-006');
    expect(errs[0]).toContain('退役');
  });
});

describe('A-2 ビルドを止める9つ', () => {
  it('A-S1 写真は3枚ちょうど（2・4・0枚は止まる）', () => {
    const photosOf = (n) => Array.from({ length: n }, (_, i) => `./0${i + 1}.jpg`);
    for (const n of [2, 4, 0]) {
      const errs = errorsOf({ items: [rec('Aka-LT-001', 'aka', ['red'], 'available', { photos: photosOf(n) })] });
      expect(errs.length, `${n}枚`).toBeGreaterThan(0);
      expect(errs.join('\n')).toContain('Aka-LT-001');
      expect(errs.join('\n')).toContain('写真');
    }
    expect(errorsOf({ items: [rec('Aka-LT-001', 'aka', ['red'], 'available', { photos: photosOf(3) })] })).toEqual([]);
  });

  it('A-S2 番号の誤りは日本語の1行で止まり、番号を含む。入口は全部まとめて投げる', () => {
    const bads = ['Aka-LT-1', 'aka-LT-001', 'Aka-XX-001', 'Aka-LT-0001', 'AKA-LT-001', 'Ak-LT-001', 'Aka-lt-001', 'Aka-LT-001\n', 'Aka-LT-00A'];
    for (const no of bads) {
      const bad = { ...rec('Aka-LT-001', 'aka', ['red'], 'available'), no, folder: no };
      const errs = errorsOf({ items: [bad] });
      expect(errs.length, no).toBeGreaterThan(0);
      for (const e of errs) expect(e, no).not.toMatch(/[\r\n]/);
      expect(errs[0]).toContain(no.trim().replace(/\n/g, '\\n'));
    }
    const twoBad = [
      { ...rec('Aka-LT-001', 'aka', ['red'], 'available'), no: 'Aka-LT-1', folder: 'Aka-LT-1' },
      { ...rec('Aka-LT-002', 'aka', ['red'], 'available'), no: 'Aka-XX-002', folder: 'Aka-XX-002' },
    ];
    let msg = '';
    try {
      assertCandles(inputWith({ items: twoBad }));
    } catch (e) {
      msg = String(e.message);
    }
    expect(msg).toContain('Aka-LT-1');
    expect(msg).toContain('Aka-XX-002');
    // 誤りが無いときは投げずに結果を返す
    expect(assertCandles(inputWith({})).errors).toEqual([]);
  });

  it('A-S3 シリーズ・形・色が表に無いと止まる（相方：red は通る）', () => {
    const base = rec('Aka-LT-001', 'aka', ['red'], 'available');
    expect(errorsOf({ items: [base] })).toEqual([]);
    expect(errorsOf({ items: [{ ...base, series: 'zzz' }] }).length).toBeGreaterThan(0);
    const pl = { ...base, no: 'Aka-PL-001', folder: 'Aka-PL-001', form: 'PL' };
    expect(errorsOf({ items: [pl] }).length).toBeGreaterThan(0);
    expect(errorsOf({ items: [{ ...base, colors: ['teal'] }] }).length).toBeGreaterThan(0);
    expect(errorsOf({ items: [{ ...base, colors: [] }] }).length).toBeGreaterThan(0);
  });

  it('A-S4 値段の表に「形×大きさ」の行が無いと止まる', () => {
    const ok = rec('Aka-LT-001', 'aka', ['red'], 'available');
    expect(errorsOf({ items: [ok] })).toEqual([]);
    const small = errorsOf({ items: [{ ...ok, size: '小' }] });
    expect(small.length).toBeGreaterThan(0);
    expect(small.join('\n')).toContain('カタログに');
    const noSize = { ...ok };
    delete noSize.size;
    expect(errorsOf({ items: [noSize] }).length).toBeGreaterThan(0);
    const mnBig = rec('Aka-MN-001', 'aka', ['red'], 'ok', { size: '大' });
    expect(errorsOf({ items: [mnBig] }).length).toBeGreaterThan(0);
    // 相方：大きさの無いミニ（size 欄が無い）は通る
    expect(errorsOf({ items: [rec('Aka-MN-001', 'aka', ['red'], 'ok')] })).toEqual([]);
  });

  it('A-S5 kind と state の組み合わせ（10例）', () => {
    const cases = [
      ['single', 'available', true],
      ['single', 'sold', true],
      ['single', 'ok', false],
      ['single', 'few', false],
      ['single', 'none', false],
      ['batch', 'ok', true],
      ['batch', 'few', true],
      ['batch', 'none', true],
      ['batch', 'available', false],
      ['batch', 'sold', false],
    ];
    for (const [kind, state, pass] of cases) {
      const item = rec('Aka-LT-001', 'aka', ['red'], state, { kind });
      const errs = errorsOf({ items: [item] });
      expect(errs.length === 0, `${kind}+${state}`).toBe(pass);
    }
  });

  it('A-S7 代表作は、物があるシリーズの中でちょうど1つ', () => {
    const withRep = (reps) => SERIES.map((s, i) => ({ ...s, rep: reps.includes(i) }));
    expect(errorsOf({ series: withRep([0]) })).toEqual([]);
    expect(errorsOf({ series: withRep([]) }).length).toBeGreaterThan(0);
    expect(errorsOf({ series: withRep([0, 1]) }).length).toBeGreaterThan(0);
    // 物の無いシリーズの rep は数えない：宵凪(rep)に物が無く、茜空にだけ物がある場合は通る
    const akaOnly = ITEMS.filter((i) => i.series === 'aka');
    expect(errorsOf({ items: akaOnly, series: withRep([0, 1]) })).toEqual([]);
    // 物があるシリーズが0（記録0件）のときは検査しない
    expect(errorsOf({ items: [], series: withRep([]), ledger: [] })).toEqual([]);
  });

  it('A-S8 値段の表で販売中でない形の物が棚にあると止まる', () => {
    const disc = PRICES.map((p) => (p.form === 'LT' ? { ...p, status: 'discontinued' } : p));
    expect(errorsOf({ prices: PRICES })).toEqual([]);
    const errs = errorsOf({ prices: disc });
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.join('\n')).toContain('Aka-LT-001');
    // その形の物が棚に無ければ止まらない
    const mnOnly = ITEMS.filter((i) => i.form === 'MN');
    expect(errorsOf({ items: mnOnly, prices: disc })).toEqual([]);
  });

  it('A-S9 選べる物が0点でも止めず、警告1行', () => {
    const allOff = ITEMS.map((it) => ({ ...it, state: it.kind === 'single' ? 'sold' : 'none' }));
    const r = validateCandles(inputWith({ items: allOff }));
    expect(r.errors).toEqual([]);
    expect(r.noSelectable).toBe(true);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).not.toMatch(/\n/);
    const one1 = allOff.map((it, i) => (i === 0 ? { ...it, state: 'available' } : it));
    const r2 = validateCandles(inputWith({ items: one1 }));
    expect(r2.noSelectable).toBe(false);
    expect(r2.warnings).toEqual([]);
  });

  it('A-S10 記録が0件でも止めず、警告1行。代表作の検査は走らない', () => {
    const r = validateCandles(inputWith({ items: [], ledger: [], series: SERIES.map((s) => ({ ...s, rep: false })) }));
    expect(r.errors).toEqual([]);
    expect(r.noSelectable).toBe(true);
    expect(r.warnings).toHaveLength(1);
  });
});
