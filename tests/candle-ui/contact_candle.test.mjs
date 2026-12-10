// F-2xx 箱と送る内容／F-3xx 売れた・存在しない番号／F-4xx（画面）長さ／F-5xx 地域／F-606／F-7xx 表記（画面の層）。
// 期待値は付録 A・B・C とあらすじの表から手で書いた。実装の出力から写さない。
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, act } from '@testing-library/react';
import { mount, change, flush, sentBody } from './harness.mjs';
import { CAND, B1, B2, B2_WITH_DATE } from '../candle/contact_fixtures.mjs';
import { buildCandidates } from '../../src/lib/contact/candle.ts';
import { ITEMS, SERIES, FORMS, PRICES } from '../candle/fixtures.mjs';

const WISH_KEY = 'eolicaCandleWish';
const NOTICE =
  'このお問い合わせは、購入のお申し込みではありません。在庫があるか、送料を含めたお見積もりの金額、そのほか必要なことを確かめたうえで、メールでやり取りをさせていただきます。送信後に farmeolica@gmail.com からメールが届きますので、受け取れるよう設定をご確認ください。';
const U2 = '?type=purchase&candle=Aka-LT-001,Yoi-MN-001';

const items = (m) => [...m.container.querySelectorAll('[data-candle-item]')];
const itemNos = (m) => items(m).map((e) => e.getAttribute('data-candle-item'));
const click = async (el) => {
  await act(async () => {
    fireEvent.click(el);
  });
  await flush();
};
const submit = async (m) => {
  await act(async () => {
    fireEvent.submit(m.$('form'));
  });
  await flush();
};
const params = (m, n = 0) => new URLSearchParams(sentBody(m.fetchMock, n));
const err = (m, key) => m.$(`[data-error="${key}"]`);

/** 必須の欄を埋める。type が空のときは選ぶ。既定は付録 B-1・B-2 と同じ入力 */
async function fill(m, over = {}) {
  const v = { type: null, purpose: 'ギフト用', prefecture: '福島県', date: '', request: 'お祝いの品として', ...over };
  if (v.type) change(m.$('#contact-type'), v.type);
  change(m.$('#contact-name'), '山田花子');
  change(m.$('#contact-email'), 'hanako@example.com');
  if (v.purpose && m.$('#contact-purpose')) change(m.$('#contact-purpose'), v.purpose);
  if (v.prefecture && m.$('#contact-prefecture')) change(m.$('#contact-prefecture'), v.prefecture);
  if (v.date && m.$('#desiredDate')) change(m.$('#desiredDate'), v.date);
  if (v.request !== null && m.$('#contact-message')) change(m.$('#contact-message'), v.request);
  await flush();
}
const open = (search, extra = {}) => mount(search, { candles: CAND, ...extra });

describe('F-2xx 箱と送る内容', () => {
  it('F-201 ?candle= の番号が箱に出る（題・番号・値段）。見出しに「2点」', async () => {
    const m = await open(U2);
    expect(itemNos(m)).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    const [a, b] = items(m);
    for (const s of ['茜空｜ランタン', 'Aka-LT-001', '2,200円']) expect(a.textContent).toContain(s);
    for (const s of ['宵凪｜ミニキャンドル', 'Yoi-MN-001', '1,100円']) expect(b.textContent).toContain(s);
    expect(m.$('[data-candle-box-heading]').textContent).toContain('2点');
  });

  it('F-202 外したあと、箱の件数＝本文の件数＝送る直前の件数。外した番号はどこにも無い', async () => {
    const m = await open(U2);
    await click(m.$('[data-candle-remove="Yoi-MN-001"]'));
    expect(itemNos(m)).toEqual(['Aka-LT-001']);
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    const p = params(m);
    expect(p.get('message')).toBe(B1);
    expect(p.get('productInfo')).toBe('Aka-LT-001');
    expect(sentBody(m.fetchMock)).not.toContain('Yoi-MN-001');
    expect(decodeURIComponent(sentBody(m.fetchMock).replace(/\+/g, ' '))).not.toContain('Yoi-MN-001');
  });

  it('F-203 足した番号が箱にも本文にも入る（箱3件・合計5,500円）', async () => {
    window.localStorage.setItem(WISH_KEY, JSON.stringify(['Aka-LT-001', 'Hin-LT-001']));
    const m = await open(U2);
    expect(m.$('[data-candle-add="Hin-LT-001"]')).not.toBeNull();
    expect(m.$('[data-candle-add="Aka-LT-001"]')).toBeNull(); // 箱にある物は足す側に出ない
    await click(m.$('[data-candle-add="Hin-LT-001"]'));
    expect(itemNos(m)).toEqual(['Aka-LT-001', 'Yoi-MN-001', 'Hin-LT-001']);
    await fill(m);
    await submit(m);
    const msg = params(m).get('message');
    expect(msg).toContain('【気になる物】3点');
    expect(msg).toContain('・日向｜ランタン　Hin-LT-001　2,200円');
    expect(msg).toContain('合計（税込・送料別）：5,500円');
  });

  it('F-204 同じ番号を2回書いても1点（二重に数えない）', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-001,Aka-LT-001');
    expect(itemNos(m)).toEqual(['Aka-LT-001']);
    await fill(m);
    await submit(m);
    expect(params(m).get('message')).toBe(B1);
  });

  it('F-205 空の要素を無視し、candle= が空なら箱もご用途も日付も出ない通常画面', async () => {
    const a = await open('?type=purchase&candle=Aka-LT-001,,Yoi-MN-001');
    expect(itemNos(a)).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    a.view.unmount();
    const b = await open('?type=purchase&candle=');
    expect(b.$('[data-candle-box]')).toBeNull();
    expect(b.$('#contact-purpose')).toBeNull();
    expect(b.$('#desiredDate')).toBeNull();
  });

  it('F-206 箱があるとき、ご用途が必須（選ばないと送られない／選ぶと送られる）', async () => {
    const m = await open(U2);
    await fill(m, { purpose: '' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'purpose')).not.toBeNull();
    change(m.$('#contact-purpose'), 'ギフト用');
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
  });

  it('F-207 箱が無い花の問い合わせには、ご用途・届けてほしい日・箱が出ない。地域の欄だけ新しく出る', async () => {
    const m = await mount('');
    change(m.$('#contact-type'), 'purchase');
    await flush();
    expect(m.$('[data-candle-box]')).toBeNull();
    expect(m.$('#contact-purpose')).toBeNull();
    expect(m.$('#desiredDate')).toBeNull();
    expect(m.$('#contact-prefecture')).not.toBeNull();
  });

  it('F-208 localStorage が使えなくても、住所の番号から箱が出る', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      const m = await open(U2);
      expect(itemNos(m)).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    } finally {
      spy.mockRestore();
    }
  });

  it('F-209 購入で箱があるとき、ご希望商品・到着希望日・地域・本文が送る内容に入る', async () => {
    const m = await open(U2);
    await fill(m, { date: '2026-12-24' });
    await submit(m);
    const p = params(m);
    expect(p.get('inquiryType')).toBe('purchase');
    expect(p.get('productInfo')).toBe('Aka-LT-001、Yoi-MN-001');
    expect(p.get('desiredDate')).toBe('2026-12-24');
    expect(p.get('prefecture')).toBe('福島県');
    expect(p.get('message')).toBe(B2_WITH_DATE);
  });

  it('F-210 箱を全部外すと、箱・ご用途・日の欄が消え、メッセージ必須の通常画面に戻る', async () => {
    const m = await open(U2);
    await click(m.$('[data-candle-remove="Aka-LT-001"]'));
    await click(m.$('[data-candle-remove="Yoi-MN-001"]'));
    expect(m.$('[data-candle-box]')).toBeNull();
    expect(m.$('#contact-purpose')).toBeNull();
    expect(m.$('#desiredDate')).toBeNull();
    await fill(m, { request: '' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(m.container.textContent).toContain('メッセージを入力してください');
  });

  it('F-210 相方：箱があるときは、ご要望が空でも送れる（見出しが必ず入る）', async () => {
    const m = await open(U2);
    await fill(m, { request: '' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).get('message').endsWith('【ご要望】なし')).toBe(true);
  });

  it('F-211 箱があるとき、種別に「商品購入について」が選ばれている', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-001');
    expect(m.$('#contact-type').value).toBe('purchase');
  });

  it('F-212(a) 送れたら「気になる」が空になる', async () => {
    window.localStorage.setItem(WISH_KEY, JSON.stringify(['Aka-LT-001', 'Yoi-MN-001']));
    const m = await open(U2);
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(JSON.parse(window.localStorage.getItem(WISH_KEY) ?? '[]')).toEqual([]);
  });

  it('F-212(b) 送れなかったとき（地域が空）は残る', async () => {
    window.localStorage.setItem(WISH_KEY, JSON.stringify(['Aka-LT-001', 'Yoi-MN-001']));
    const m = await open(U2);
    await fill(m, { prefecture: '' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'prefecture')).not.toBeNull(); // 送れなかった理由が地域であること（別の理由での空の緑を防ぐ）
    expect(JSON.parse(window.localStorage.getItem(WISH_KEY))).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
  });

  it.each([
    ['purchase', true],
    ['estimate', true],
    ['cultivation-request', false],
    ['visit-lecture', false],
    ['other', false],
  ])('F-213 箱があるときは種別が %s でも本文に一覧が入る（地域が要る種別＝%s）', async (type, needsPref) => {
    const m = await open(U2);
    await fill(m, { type });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    const p = params(m);
    expect(p.get('inquiryType')).toBe(type);
    const msg = p.get('message');
    expect(msg).toContain('【気になる物】2点');
    expect(msg).toContain('・茜空｜ランタン　Aka-LT-001　2,200円');
    expect(msg).toContain('・宵凪｜ミニキャンドル　Yoi-MN-001　1,100円');
    expect(msg).toContain('合計（税込・送料別）：3,300円');
    expect(p.has('prefecture')).toBe(needsPref);
  });

  it('F-216 送る通信が失敗したとき、失敗が見えて入力と「気になる」は残る', async () => {
    window.localStorage.setItem(WISH_KEY, JSON.stringify(['Aka-LT-001', 'Yoi-MN-001']));
    const m = await open(U2, { __fetch: async () => { throw new TypeError('network'); } });
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(m.container.textContent).toContain('送信に失敗しました');
    expect(m.container.textContent).not.toContain('お問い合わせを受け付けました');
    expect(itemNos(m)).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    expect(JSON.parse(window.localStorage.getItem(WISH_KEY))).toEqual(['Aka-LT-001', 'Yoi-MN-001']);
    expect(m.$('#contact-name').value).toBe('山田花子');
    expect(m.$('#contact-message').value).toBe('お祝いの品として');
  });

  it('F-217 送れたあと保持を消す所で例外が出ても、成功の表示は出る', async () => {
    window.localStorage.setItem(WISH_KEY, JSON.stringify(['Aka-LT-001']));
    const spies = ['removeItem', 'setItem'].map((k) =>
      vi.spyOn(Storage.prototype, k).mockImplementation(() => {
        throw new Error('blocked');
      }),
    );
    try {
      const m = await open('?type=purchase&candle=Aka-LT-001');
      await fill(m);
      await submit(m);
      expect(m.fetchMock.mock.calls.length).toBe(1);
      expect(m.container.textContent).toContain('お問い合わせを受け付けました');
      expect(m.container.textContent).not.toContain('送信に失敗しました');
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});

describe('F-3xx 売れた・存在しない番号', () => {
  const UNAVAILABLE = 'この物は現在選べません';

  it('F-301 売れた番号は箱に「この物は現在選べません」と出て送れない', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-003');
    const it0 = items(m)[0];
    expect(it0.textContent).toContain('Aka-LT-003');
    expect(it0.textContent).toContain(UNAVAILABLE);
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'candle')).not.toBeNull();
  });

  it('F-302 存在しない番号も同じ（題は出せないので番号を出す）', async () => {
    const m = await open('?type=purchase&candle=Zzz-LT-999');
    const it0 = items(m)[0];
    expect(it0.textContent).toContain('Zzz-LT-999');
    expect(it0.textContent).toContain(UNAVAILABLE);
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'candle')).not.toBeNull();
  });

  it('F-303 選べる物と混ざると、外すまで送れず、外した後は選べる物だけ送られる', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-001,Aka-LT-003');
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    await click(m.$('[data-candle-remove="Aka-LT-003"]'));
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).get('message')).toBe(B1);
    expect(sentBody(m.fetchMock)).not.toContain('Aka-LT-003');
  });

  it('F-304 今はなし（none）も選べない', async () => {
    const m = await open('?type=purchase&candle=Hin-MN-001');
    expect(items(m)[0].textContent).toContain(UNAVAILABLE);
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
  });

  it('F-305 残りわずか（few）は選べて送れる（候補は記録の状態から作る。画面だけでなく選べる判定の通り道を通す）', async () => {
    const m = await open('?type=purchase&candle=Yoi-MN-001', { candles: buildCandidates(ITEMS, SERIES, FORMS, PRICES) });
    expect(items(m)[0].textContent).not.toContain(UNAVAILABLE);
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).get('message')).toContain('Yoi-MN-001');
  });

  it('F-306 番号が1件も解決できなければ、送らず理由を出す。箱には2件が残る', async () => {
    const m = await open('?type=purchase&candle=Zzz-LT-999,Qqq-MN-001');
    await fill(m);
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'candle')).not.toBeNull();
    expect(itemNos(m)).toEqual(['Zzz-LT-999', 'Qqq-MN-001']);
  });

  it('F-307 解決できない番号も箱の件数に数えて見せる（黙って落とさない）', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-001,Zzz-LT-999');
    expect(itemNos(m)).toEqual(['Aka-LT-001', 'Zzz-LT-999']);
    expect(items(m)[0].textContent).not.toContain(UNAVAILABLE);
    expect(items(m)[1].textContent).toContain(UNAVAILABLE);
  });
});

describe('F-4xx 長さ（画面）', () => {
  // 付録 C：手書きの B-1 の【ご要望】の見出しまでの長さ L。要望を k 字にして合計5,000字
  const L = B1.slice(0, B1.indexOf('【ご要望】') + '【ご要望】'.length).length;
  const k = 5000 - L;

  it('F-401 本文がちょうど5,000字なら送る', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-001');
    await fill(m, { request: 'あ'.repeat(k) });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).get('message').length).toBe(5000);
  });

  it('F-402 5,001字なら送らず理由を出し、入力は残る', async () => {
    const m = await open('?type=purchase&candle=Aka-LT-001');
    await fill(m, { request: 'あ'.repeat(k + 1) });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'message')).not.toBeNull();
    expect(m.$('#contact-message').value.length).toBe(k + 1);
  });

  it('F-402 箱が無い通常の問い合わせでも、5,001字なら送らない（5,000字は送る）', async () => {
    const a = await mount('');
    await fill(a, { type: 'other', request: 'あ'.repeat(5001) });
    await submit(a);
    expect(a.fetchMock.mock.calls.length).toBe(0);
    expect(err(a, 'message')).not.toBeNull();
    a.view.unmount();
    const b = await mount('');
    await fill(b, { type: 'other', request: 'あ'.repeat(5000) });
    await submit(b);
    expect(b.fetchMock.mock.calls.length).toBe(1);
  });
});

describe('F-5xx 地域', () => {
  const plain = async (type, search = '') => {
    const m = await mount(search, { candles: CAND });
    return m;
  };

  it('F-501 商品購入で、地域が空だと送れない（箱が無い花の問い合わせでも）', async () => {
    const m = await plain('');
    await fill(m, { type: 'purchase', prefecture: '', request: '購入についての質問です' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'prefecture')).not.toBeNull();
    change(m.$('#contact-prefecture'), '福島県');
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
  });

  it('F-502 商品購入で箱があるとき、地域が空だと送れない', async () => {
    const m = await open(U2);
    await fill(m, { prefecture: '' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'prefecture')).not.toBeNull();
  });

  it('F-503 見積もり・大容量で、地域が空だと送れない', async () => {
    const m = await plain('');
    await fill(m, { type: 'estimate', prefecture: '', request: '見積もりをお願いします' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'prefecture')).not.toBeNull();
  });

  const N5 =
    '?type=estimate&product=' + encodeURIComponent('カンパニュラのドライフラワー') + '&boxSize=' + encodeURIComponent('Mサイズ') +
    '&productSubtotal=3000&prefecture=' + encodeURIComponent('東京都') + '&coolOption=' + encodeURIComponent('希望なし') +
    '&shippingFee=1500&totalEstimate=4500';
  it('F-504 見積もり計算機から来たとき、地域は表示のみで再入力不要。そのまま送られる', async () => {
    const m = await plain('', N5);
    expect(m.$('#contact-prefecture').value).toBe('東京都');
    await fill(m, { prefecture: '', request: '通常便で' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).get('prefecture')).toBe('東京都');
  });

  it.each(['cultivation-request', 'visit-lecture', 'other'])('F-505 %s では地域の欄が出ず、空でも送れる', async (type) => {
    const m = await plain('');
    await fill(m, { type, request: '相談です' });
    expect(m.$('#contact-prefecture')).toBeNull();
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).has('prefecture')).toBe(false);
  });

  it('F-506 購入→その他に切り替えると、地域の欄が消え、前に選んだ地域は送る内容に入らない', async () => {
    const m = await plain('');
    change(m.$('#contact-type'), 'purchase');
    await flush();
    change(m.$('#contact-prefecture'), '福島県');
    await fill(m, { type: 'other', request: '相談です' });
    expect(m.$('#contact-prefecture')).toBeNull();
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(params(m).has('prefecture')).toBe(false);
  });

  it('F-507 地域の選択肢は47都道府県（北海道〜沖縄県・福島県を含む）', async () => {
    const m = await plain('');
    change(m.$('#contact-type'), 'purchase');
    await flush();
    const opts = [...m.$('#contact-prefecture').options].map((o) => o.value).filter((v) => v !== '');
    expect(opts.length).toBe(47);
    expect(opts[0]).toBe('北海道');
    expect(opts[46]).toBe('沖縄県');
    expect(opts).toContain('福島県');
    expect(new Set(opts).size).toBe(47);
  });

  it('F-508 計算機がクリックポスト（地域を渡さない）で来たとき、見積もりでは地域が必須', async () => {
    const m = await plain(
      '',
      '?type=estimate&product=' + encodeURIComponent('ドライフラワー') + '&shippingMode=' + encodeURIComponent('クリックポスト（全国一律）') +
        '&shippingFee=185&totalEstimate=3185',
    );
    expect(m.$('#contact-prefecture')).not.toBeNull();
    await fill(m, { prefecture: '', request: 'クリックポストで' });
    await submit(m);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(err(m, 'prefecture')).not.toBeNull();
  });

  it('F-509 箱ありの購入では、地域が本文と追加欄の両方に同じ値で入る', async () => {
    const m = await open(U2);
    await fill(m);
    await submit(m);
    const p = params(m);
    expect(p.get('message')).toContain('【お住まいの地域】福島県');
    expect(p.get('prefecture')).toBe('福島県');
  });
});

describe('F-606 ?type=purchase だけ（candle= 無し）', () => {
  it('「商品購入について」が選ばれ、地域の欄が出る。箱・ご用途・届けてほしい日は出ない', async () => {
    const m = await mount('?type=purchase', { candles: CAND });
    expect(m.$('#contact-type').value).toBe('purchase');
    expect(m.$('#contact-prefecture')).not.toBeNull();
    expect(m.$('[data-candle-box]')).toBeNull();
    expect(m.$('#contact-purpose')).toBeNull();
    expect(m.$('#desiredDate')).toBeNull();
  });
});

describe('F-7xx 「購入の申し込みではない」の表記', () => {
  const count = (m) => (m.container.textContent.split(NOTICE).length - 1);

  it.each([
    ['purchase', 1],
    ['estimate', 1],
    ['cultivation-request', 0],
    ['visit-lecture', 0],
    ['other', 0],
    ['', 0],
  ])('F-701 種別 %j のとき、文が %i 回出る', async (type, n) => {
    const m = await mount('', { candles: CAND });
    if (type) change(m.$('#contact-type'), type);
    await flush();
    expect(count(m)).toBe(n);
  });

  it('F-702 送る内容に入らない（箱ありの購入・見積もり計算機から）', async () => {
    const a = await open(U2);
    await fill(a);
    await submit(a);
    for (const [, v] of params(a)) expect(v).not.toContain('購入のお申し込みではありません');
    const b = await mount(
      '?type=estimate&product=' + encodeURIComponent('ドライフラワー') + '&prefecture=' + encodeURIComponent('東京都') + '&shippingFee=1500&totalEstimate=4500',
      { candles: CAND },
    );
    await fill(b, { prefecture: '', request: '見積もり' });
    await submit(b);
    expect(b.fetchMock.mock.calls.length).toBe(1);
    for (const [, v] of params(b)) expect(v).not.toContain('購入のお申し込みではありません');
  });

  it('F-703 送るボタンの上に出る（画面の順序で、文が「送信する」ボタンより前）', async () => {
    const m = await mount('', { candles: CAND });
    change(m.$('#contact-type'), 'purchase');
    await flush();
    const notice = m.$('[data-candle-notice]');
    const btn = m.$('button[type="submit"]');
    expect(notice).not.toBeNull();
    expect(notice.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
