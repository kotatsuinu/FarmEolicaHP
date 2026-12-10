// F-1xx 本文の組み立て／F-4xx 長さ／F-214・F-215 住所と「気になる」の保持（純関数・速い層）。
// 期待値は付録 B・C から手で書いた（contact_fixtures.mjs）。実装の出力から写さない。
import { describe, it, expect } from 'vitest';
import {
  buildCandleMessage,
  summarizeProductInfo,
  isMessageTooLong,
  MESSAGE_MAX,
  PRODUCT_INFO_MAX,
  buildCandleContactUrl,
  parseCandleParam,
  makeWish,
  buildCandidates,
} from '../../src/lib/contact/candle.ts';
import { loadGas, paramsFromBody } from './gas.mjs';
import { CAND, byNo, B1, B2, B3, SEVEN } from './contact_fixtures.mjs';

const base = (over = {}) => ({
  items: byNo('Aka-LT-001'),
  purpose: 'ギフト用',
  prefecture: '福島県',
  desiredDate: '',
  request: 'お祝いの品として',
  ...over,
});

describe('F-1xx 本文の組み立て', () => {
  it('F-101 1点の本文が付録 B-1 の完成形と1文字違わず一致', () => {
    expect(buildCandleMessage(base())).toBe(B1);
  });
  it('F-102 2点の本文（合計が足される）', () => {
    const exp = [
      '【気になる物】2点',
      '・茜空｜ランタン　Aka-LT-001　2,200円',
      '・宵凪｜ミニキャンドル　Yoi-MN-001　1,100円',
      '合計（税込・送料別）：3,300円',
      '【ご用途】ギフト用',
      '【お住まいの地域】福島県',
      '【届けてほしい日】指定なし',
      '【ご要望】お祝いの品として',
    ].join('\n');
    expect(buildCandleMessage(base({ items: byNo('Aka-LT-001', 'Yoi-MN-001') }))).toBe(exp);
  });
  it('F-103 選べる全点（7点）で1点も抜けない。付録 B-3 と一致・合計 13,200円', () => {
    const msg = buildCandleMessage(
      base({ items: byNo(...SEVEN), purpose: 'ご自宅用', prefecture: '北海道', desiredDate: '2026-12-24', request: 'よろしくお願いします' }),
    );
    expect(msg).toBe(B3);
    expect(msg).toContain('合計（税込・送料別）：13,200円');
    for (const no of SEVEN) expect(msg).toContain(no);
  });
  it('F-104 各行に番号・題・値段の3つが揃う（全角空白区切り）', () => {
    const msg = buildCandleMessage(base({ items: byNo(...SEVEN) }));
    const lines = msg.split('\n').filter((l) => l.startsWith('・'));
    expect(lines.length).toBe(7);
    for (const l of lines) {
      const parts = l.slice(1).split('　');
      expect(parts.length).toBe(3);
      expect(parts[0]).toMatch(/^(茜空|宵凪|日向)｜(ランタン|ミニキャンドル)$/);
      expect(parts[1]).toMatch(/^[A-Z][a-z]{2}-(LT|MN)-[0-9]{3}$/);
      expect(parts[2]).toMatch(/^[0-9,]+円$/);
    }
  });
  it.each([
    ['無し', undefined],
    ['0', 0],
    ['NaN', NaN],
    ['文字', '2200'],
  ])('F-105 値段が不明（%s）なら組み立てを止める。円抜きで送らない', (_n, yen) => {
    const items = [{ ...CAND[0], yen }];
    expect(() => buildCandleMessage(base({ items }))).toThrow(/Aka-LT-001/);
  });
  it('F-105 相方：値段のある1点なら止まらない', () => {
    expect(() => buildCandleMessage(base())).not.toThrow();
  });
  it.each(['ギフト用', 'ご自宅用', '業務用'])('F-106 ご用途 %s が本文に入る', (p) => {
    expect(buildCandleMessage(base({ purpose: p }))).toContain(`【ご用途】${p}`);
  });
  it('F-106 ご用途が3択以外・空なら止める（黙って別の値にしない）', () => {
    expect(() => buildCandleMessage(base({ purpose: '' }))).toThrow(/用途/);
    expect(() => buildCandleMessage(base({ purpose: '贈答' }))).toThrow(/用途/);
  });
  it('F-107 届けてほしい日：無ければ指定なし、あれば値のまま', () => {
    expect(buildCandleMessage(base())).toContain('【届けてほしい日】指定なし');
    expect(buildCandleMessage(base({ desiredDate: '2026-12-24' }))).toContain('【届けてほしい日】2026-12-24');
  });
  it('F-108 ご要望が本文の最後の行。末尾に余計な改行・空白が無い', () => {
    const msg = buildCandleMessage(base());
    expect(msg.endsWith('【ご要望】お祝いの品として')).toBe(true);
    expect(msg).toBe(msg.trimEnd());
  });
  it('F-108 ご要望の前後の空白は落とす', () => {
    expect(buildCandleMessage(base({ request: '  お祝いの品として \n' })).endsWith('【ご要望】お祝いの品として')).toBe(true);
  });
  it('F-109 地域が【お住まいの地域】の行に入る', () => {
    expect(buildCandleMessage(base())).toContain('【お住まいの地域】福島県');
  });
  it('F-110 ご要望が空のときは【ご要望】なし', () => {
    expect(buildCandleMessage(base({ request: '' })).endsWith('【ご要望】なし')).toBe(true);
    expect(buildCandleMessage(base({ request: '   ' })).endsWith('【ご要望】なし')).toBe(true);
  });
  it('地域が空のときは指定なし（地域を聞かない種別でも箱の本文は組み立てられる）', () => {
    expect(buildCandleMessage(base({ prefecture: '' }))).toContain('【お住まいの地域】指定なし');
  });
  it('箱が空なら止める（空の一覧を送らない）', () => {
    expect(() => buildCandleMessage(base({ items: [] }))).toThrow();
  });
});

describe('F-4xx 長さ', () => {
  // 付録 C：要望を「あ」×k にして合計5,000字。L＝要望の中身を除いた手書きの形の長さ
  const head = B1.slice(0, B1.indexOf('【ご要望】') + '【ご要望】'.length); // 手書きの B-1 のご要望の見出しまで
  const L = head.length;
  const withK = (k) => base({ request: 'あ'.repeat(k) });

  it('F-401 手書きの形から k=5000−L 字の要望で、ちょうど5000字。上限判定は「超えない」', () => {
    const msg = buildCandleMessage(withK(5000 - L));
    expect(msg.length).toBe(5000);
    expect(isMessageTooLong(msg)).toBe(false);
  });
  it('F-402 5,001字は超え', () => {
    const msg = buildCandleMessage(withK(5000 - L + 1));
    expect(msg.length).toBe(5001);
    expect(isMessageTooLong(msg)).toBe(true);
  });
  it('F-403 数え方は受け口と同じ（絵文字は2と数える）：k−1 の「あ」＋絵文字で5,001', () => {
    const k = 5000 - L;
    const msg = buildCandleMessage(base({ request: 'あ'.repeat(k - 1) + '😀' }));
    expect([...msg].length).toBe(5000); // 文字の数では5,000
    expect(msg.length).toBe(5001); // JS の長さでは5,001
    expect(isMessageTooLong(msg)).toBe(true);
  });
  it('F-404 HP の上限が受け口の実物と一致する（5,000は通り5,001は拒否）', () => {
    const gas = loadGas();
    const p = { name: '山田花子', email: 'hanako@example.com', inquiryType: 'purchase' };
    const ok = buildCandleMessage(withK(5000 - L));
    const ng = buildCandleMessage(withK(5000 - L + 1));
    expect(gas.validateInput({ ...p, message: ok })).toBeNull();
    expect(gas.validateInput({ ...p, message: ng })).toBe('invalid message');
    expect(isMessageTooLong(ok)).toBe(false);
    expect(isMessageTooLong(ng)).toBe(true);
    expect(MESSAGE_MAX).toBe(5000);
  });
  const nos = (n) => Array.from({ length: n }, (_, i) => `Tst-LT-${String(i + 1).padStart(3, '0')}`);
  it('F-405 45件は494字で全部入り・「ほか」なし', () => {
    const s = summarizeProductInfo(nos(45));
    expect(s.length).toBe(494); // 11n−1（付録 C）
    expect(s).toBe(nos(45).join('、'));
    expect(s.endsWith('ほか')).toBe(false);
  });
  it('F-405 46件は500字以内・最初の番号を含む・末尾が「ほか」・途中で切れた番号が無い', () => {
    const s = summarizeProductInfo(nos(46));
    expect(s.length).toBeLessThanOrEqual(500);
    expect(s.startsWith('Tst-LT-001')).toBe(true);
    expect(s.endsWith('ほか')).toBe(true);
    const pieces = s.slice(0, -2).split('、');
    for (const p of pieces) expect(p).toMatch(/^Tst-LT-[0-9]{3}$/); // 10字未満の断片が無い
    expect(pieces.length).toBeGreaterThan(40);
  });
  it('F-405 相方：0件・1件', () => {
    expect(summarizeProductInfo([])).toBe('');
    expect(summarizeProductInfo(['Aka-LT-001'])).toBe('Aka-LT-001');
    expect(PRODUCT_INFO_MAX).toBe(500);
  });
  it('F-406 切り詰めても全文は本文に残る（46件すべての番号が本文に入る）', () => {
    const items = nos(46).map((no) => ({ no, title: '試験｜ランタン', yen: 2200, selectable: true }));
    const msg = buildCandleMessage(base({ items }));
    for (const no of nos(46)) expect(msg).toContain(no);
    expect(msg).toContain('合計（税込・送料別）：101,200円'); // 2,200×46
  });
  it('F-407 要約が受け口の500字で切られない（通知メールの「ご希望商品」が送った要約と一致）', () => {
    const s = summarizeProductInfo(nos(46));
    const gas = loadGas();
    gas.post({ name: '山田花子', email: 'hanako@example.com', inquiryType: 'purchase', message: 'x', productInfo: s });
    const body = gas.sent[0].body;
    const line = body.split('\n').find((l) => l.startsWith('ご希望商品: '));
    expect(line).toBe('ご希望商品: ' + s);
  });
});

describe('F-214 住所の組み立て', () => {
  it('番号の並びから問い合わせの住所を作る。0件なら返さない', () => {
    expect(buildCandleContactUrl(['Aka-LT-001', 'Yoi-MN-001'])).toBe('/contact?type=purchase&candle=Aka-LT-001,Yoi-MN-001');
    expect(buildCandleContactUrl([])).toBeNull();
  });
  it('F-204/205 住所の番号：空要素を捨て、同じ番号は1つ（先に書いた順）', () => {
    expect(parseCandleParam('?type=purchase&candle=Aka-LT-001,,Yoi-MN-001,Aka-LT-001')).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    expect(parseCandleParam('?candle=')).toEqual([]);
    expect(parseCandleParam('')).toEqual([]);
  });
});

describe('F-215 「気になる」の保持', () => {
  const memStorage = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
  };
  it('足す→足す→同じ物をもう一度足す→外す で件数 2→2→1・中身は Aka-LT-001 だけ', () => {
    const st = memStorage();
    const w = makeWish(st);
    w.add('Aka-LT-001');
    w.add('Yoi-MN-001');
    expect(w.count()).toBe(2);
    w.add('Yoi-MN-001');
    expect(w.count()).toBe(2);
    w.remove('Yoi-MN-001');
    expect(w.count()).toBe(1);
    expect(w.list()).toEqual(['Aka-LT-001']);
    expect(JSON.parse(st.getItem('eolicaCandleWish'))).toEqual(['Aka-LT-001']);
  });
  it('保存が使えなくても、そのページの間は動く', () => {
    const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
    const w = makeWish(broken);
    w.add('Aka-LT-001');
    w.add('Yoi-MN-001');
    expect(w.list()).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    expect(() => w.clear()).not.toThrow();
    expect(w.count()).toBe(0);
  });
  it('壊れた保存の中身でも落ちない', () => {
    const st = memStorage();
    st.setItem('eolicaCandleWish', '{not json');
    expect(makeWish(st).list()).toEqual([]);
  });
});

describe('候補一覧（contact.astro が画面に渡す）', () => {
  it('付録 A の見本から、番号・題・値段・選べるかが付録どおりに作られる', async () => {
    const { ITEMS, SERIES, FORMS, PRICES } = await import('./fixtures.mjs');
    const got = buildCandidates(ITEMS, SERIES, FORMS, PRICES);
    const byN = Object.fromEntries(got.map((c) => [c.no, c]));
    expect(got.length).toBe(10);
    for (const c of CAND) expect(byN[c.no]).toEqual(c);
  });
});
