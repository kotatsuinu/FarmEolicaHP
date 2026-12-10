// F-8xx 受け口の実物に通す。受け口 contact_form.gs は読むだけ（触らない）。画面が実際に送った中身を、
// 文字列から解読し直して受け口へ渡す（【】・改行・全角空白がそのまま届くかを見る）。受け口は試しごとに作り直す。
import { describe, it, expect } from 'vitest';
import { fireEvent, act } from '@testing-library/react';
import { mount, change, flush, sentBody } from './harness.mjs';
import { loadGas, paramsFromBody } from '../candle/gas.mjs';
import { CAND, B1, B2, B3, B2_WITH_DATE, SEVEN } from '../candle/contact_fixtures.mjs';

async function sendFromScreen(search, o = {}) {
  const m = await mount(search, { candles: CAND });
  const v = { purpose: 'ギフト用', prefecture: '福島県', date: '', request: 'お祝いの品として', ...o };
  change(m.$('#contact-name'), '山田花子');
  change(m.$('#contact-email'), 'hanako@example.com');
  if (m.$('#contact-purpose')) change(m.$('#contact-purpose'), v.purpose);
  if (m.$('#contact-prefecture')) change(m.$('#contact-prefecture'), v.prefecture);
  if (v.date) change(m.$('#desiredDate'), v.date);
  change(m.$('#contact-message'), v.request);
  await act(async () => {
    fireEvent.submit(m.$('form'));
  });
  await flush();
  expect(m.fetchMock.mock.calls.length).toBe(1);
  return sentBody(m.fetchMock);
}

const U2 = '?type=purchase&candle=Aka-LT-001,Yoi-MN-001';

describe('F-8xx 受け口の実物に通す', () => {
  it('F-801 通知メール本文に全項目が入る', async () => {
    const body = await sendFromScreen(U2, { date: '2026-12-24' });
    const gas = loadGas();
    gas.post(paramsFromBody(body));
    const mail = gas.sent[0].body;
    expect(mail).toContain('--- メッセージ ---\n' + B2_WITH_DATE);
    expect(mail).toContain('\nご希望商品: Aka-LT-001、Yoi-MN-001\n');
    expect(mail).toContain('\n到着希望日: 2026-12-24\n');
    expect(mail).toContain('\nお届け先: 福島県\n');
    expect(mail.indexOf('--- 詳細情報 ---')).toBeLessThan(mail.indexOf('--- メッセージ ---'));
  });

  it('F-802 件名・表の行が期待どおり（通知＋自動返信の2通）', async () => {
    const body = await sendFromScreen(U2, { date: '2026-12-24' });
    const gas = loadGas();
    gas.post(paramsFromBody(body));
    expect(gas.sent.length).toBe(2);
    expect(gas.sent[0].subject).toBe('[Farm Eolica] 商品購入について - 山田花子様');
    expect(gas.sent[0].to).toBe('farmeolica@gmail.com');
    expect(gas.sent[1].to).toBe('hanako@example.com');
    expect(gas.rows.length).toBe(1);
    expect(gas.rows[0]).toContain('商品購入について');
    expect(gas.rows[0]).toContain(B2_WITH_DATE);
  });

  it.each([
    ['F-101 1点', '?type=purchase&candle=Aka-LT-001', {}, B1],
    ['F-102 2点', U2, {}, B2],
    [
      'F-103 7点',
      '?type=purchase&candle=' + SEVEN.join(','),
      { purpose: 'ご自宅用', prefecture: '北海道', date: '2026-12-24', request: 'よろしくお願いします' },
      null, // 順は住所に書いた順（付録 B-3 は番号順で渡した場合）。下で比べる
    ],
  ])('F-803 受け口が受け付ける（%s）', async (_n, search, over, exp) => {
    const body = await sendFromScreen(search, over);
    const data = paramsFromBody(body);
    const gas = loadGas();
    expect(gas.validateInput(data)).toBeNull();
    const res = gas.post(data);
    expect(JSON.parse(res.content).status).toBe('success');
    expect(gas.sent.length).toBe(2);
    if (exp) expect(data.message).toBe(exp);
    else {
      expect(data.message).toContain('【気になる物】7点');
      expect(data.message).toContain('合計（税込・送料別）：13,200円');
    }
  });

  it('F-804 見積もり計算機の入口は今までどおり（詳細情報のラベル）', async () => {
    const m = await mount(
      '?type=estimate&product=' + encodeURIComponent('ドライフラワー') + '&boxSize=' + encodeURIComponent('Mサイズ') +
        '&productSubtotal=3000&prefecture=' + encodeURIComponent('東京都') + '&coolOption=' + encodeURIComponent('希望なし') +
        '&shippingFee=1500&totalEstimate=4500',
      { candles: CAND },
    );
    change(m.$('#contact-name'), '山田花子');
    change(m.$('#contact-email'), 'hanako@example.com');
    change(m.$('#contact-message'), '通常便で');
    await act(async () => {
      fireEvent.submit(m.$('form'));
    });
    await flush();
    const gas = loadGas();
    gas.post(paramsFromBody(sentBody(m.fetchMock)));
    const mail = gas.sent[0].body;
    for (const line of ['ご希望商品: ドライフラワー', '箱サイズ: Mサイズ', 'お届け先: 東京都', 'クール便: 希望なし']) {
      expect(mail).toContain('\n' + line + '\n');
    }
  });

  it('F-805 自動返信に送り手の本文・一覧を載せない', async () => {
    const body = await sendFromScreen(U2, { date: '2026-12-24' });
    const gas = loadGas();
    gas.post(paramsFromBody(body));
    expect(gas.sent[0].body).toContain('Aka-LT-001'); // 通知には載る（見ている場所が合っている確かめ）
    expect(gas.sent[1].body).not.toContain('Aka-LT-001');
    expect(gas.sent[1].body).not.toContain('お祝いの品');
  });
});
