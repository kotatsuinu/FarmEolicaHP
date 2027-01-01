// 出荷予報 段3：問い合わせの引き継ぎ（あらすじ7章の Q-1〜Q-11。〔ブ〕の Q-9b はリポジトリの外の道具で見る）。
// 出荷予報の画面に出たリンクを、そのまま問い合わせフォームの側で読む（作る側と読む側を別々に確かめない）
import fs from 'node:fs';
import { describe, test, expect, afterAll } from 'vitest';
import { applyContactPrefill, forecastContactUrl, readContactPrefill } from '../../src/lib/contact/prefill.ts';
import { loadGas } from '../helpers/contact_gas.mjs';
import { closeAstro, renderComponent } from './helpers/astro_container.mjs';
import { f0, dec, r, item, NAMES } from './helpers/calendar_inputs.mjs';
import { view } from './helpers/product_inputs.mjs';

afterAll(closeAstro);

const EMPTY = { name: '', email: '', inquiryType: '', message: '', productInfo: '', desiredDate: '', _honeypot: '' };
/** アドレスを開いたときの、フォームの欄 */
const open = (url, fields = EMPTY) => {
  const prefill = readContactPrefill(new URL(url, 'https://farmeolica.com').search);
  return prefill === null ? fields : applyContactPrefill(fields, prefill);
};
const forecastUrl = (params) => `/contact/?${new URLSearchParams({ from: 'forecast', ...params })}`;

const unescape = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
/** 描いた画面の「○月の花を問い合わせる」のリンク。{ 月: アドレス } */
async function monthLinks(v) {
  const html = await renderComponent('/src/components/forecast/ForecastCalendar.astro', { view: v });
  return Object.fromEntries([...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>\s*(\d+)月の花を問い合わせる/g)].map((m) => [m[2], unescape(m[1])]));
}

describe('Q-1〜Q-3 出荷予報のリンクを、フォームが読むと元に戻る', () => {
  test('Q-1・Q-2 F0 の5つの月：月と花の名前（続いて出る花も）が入る', async () => {
    const links = await monthLinks(view(f0()));
    const got = Object.fromEntries(Object.entries(links).map(([m, url]) => [m, open(url)]));
    const filled = (message) => ({ ...EMPTY, inquiryType: 'purchase', message });
    expect(got).toEqual({
      12: filled('【出荷予報から】2026年12月の花について（ストック ハイカルテット）\n'),
      1: filled('【出荷予報から】2027年1月の花について（ストック アーリーアイアン）\n'),
      2: filled('【出荷予報から】2027年2月の花について（ストック アーリーアイアン）\n'),
      3: filled('【出荷予報から】2027年3月の花について（ストック カルテット、キンギョソウ レジェ）\n'),
      4: filled('【出荷予報から】2027年4月の花について（キンギョソウ レジェ）\n'),
    });
  }, 120000);

  test('Q-2b その月に始まる花と続く花の両方。同じ名前は1回、品種名の無い花は花の名前だけ', async () => {
    const f = dec([
      item('ストック', [r('ベータ赤', '2026-12', '2027-01'), r('アルファ赤', '2027-01', '2027-01'), r('アルファ白', '2027-01', '2027-02', 'bud'), r('ベータ白', '2027-01', '2027-01')]),
      item('ヒマワリ', [r(null, '2027-01', '2027-01')]),
    ]);
    const message = open((await monthLinks(view(f, { names: NAMES })))['1']).message;
    const inside = message.match(/（(.*)）\n$/)[1].split('、');
    expect(message.startsWith('【出荷予報から】2027年1月の花について（')).toBe(true);
    expect([...inside].sort()).toEqual(['ストック アルファ', 'ストック ベータ', 'ヒマワリ'].sort());
  });

  test('Q-3 名前に & # + % = ? 空白 引用符があっても、切れず・化けない（画面のリンクから）', async () => {
    const name = 'A&B #1+2 50%=?"q"\'s';
    const links = await monthLinks(view(dec([item('花&month=2030-01', [r(name, '2026-12', '2026-12')])])));
    expect(open(links['12']).message).toBe(`【出荷予報から】2026年12月の花について（花&month=2030-01 ${name}）\n`);
  });
});

describe('Q-4〜Q-7 変な値', () => {
  test.each(['2027-13', '2027-00', '2027-3', 'abc', '', '12027-03', '2027-031', '2027-03\n'])('Q-4 月が「%s」なら、月は書かず花だけ', (month) => {
    expect(open(forecastUrl({ month, items: 'ストック ベータ' })).message).toBe('【出荷予報から】花について（ストック ベータ）\n');
  });
  test('Q-4 月が無ければ花だけ。1月と12月は書く。月も花も無ければ、種別だけ選んで本文は空', () => {
    expect(open(forecastUrl({ items: 'ストック ベータ' })).message).toBe('【出荷予報から】花について（ストック ベータ）\n');
    expect(open(forecastUrl({ month: '2027-01' })).message).toBe('【出荷予報から】2027年1月の花について\n');
    expect(open(forecastUrl({ month: '2027-12', items: 'x' })).message).toBe('【出荷予報から】2027年12月の花について（x）\n');
    expect(open(forecastUrl({ month: '2027-12', items: '  ' })).message).toBe('【出荷予報から】2027年12月の花について\n');
    expect(open(forecastUrl({}))).toEqual({ ...EMPTY, inquiryType: 'purchase' });
  });
  test('Q-5 花の名前は200字まで。201字なら使わず、月だけ', () => {
    const ok = '花'.repeat(200);
    expect(open(forecastUrl({ month: '2027-03', items: ok })).message).toBe(`【出荷予報から】2027年3月の花について（${ok}）\n`);
    expect(open(forecastUrl({ month: '2027-03', items: `${ok}花` })).message).toBe('【出荷予報から】2027年3月の花について\n');
  });
  test('Q-6 <script> などは、文字のまま入るだけ', () => {
    const bad = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    expect(open(forecastUrl({ month: '2027-03', items: bad })).message).toBe(`【出荷予報から】2027年3月の花について（${bad}）\n`);
  });
  test.each(['', 'from=zzz&', 'from=Forecast&', 'from=&'])('Q-7 出荷予報から来たとき以外は、何も入れない（%s）', (from) => {
    expect(open(`/contact/?${from}month=2027-03&items=ストック`)).toEqual(EMPTY);
    expect(open('/contact/?from=forecast&month=2027-03&items=ストック').message).not.toBe(''); // 入る例
  });
});

describe('Q-8・Q-9 お客さんの文と、種別', () => {
  const url = forecastUrl({ month: '2027-03', items: 'ストック ベータ' });
  test('Q-8 先に書いた文・選んだ種別・名前は、そのまま。空白だけなら入る', () => {
    const mine = { ...EMPTY, name: '山田', email: 'a@example.com', inquiryType: 'other', message: 'こんにちは' };
    expect(open(url, mine)).toEqual(mine);
    expect(open(url, { ...mine, message: ' \n' }).message).toBe('【出荷予報から】2027年3月の花について（ストック ベータ）\n');
    expect(open(url, { ...mine, inquiryType: '' }).inquiryType).toBe('purchase');
  });
  test('Q-9 来季のリクエストは「栽培リクエスト」。先に選んだ種別は変えない。知らない種別は選ばない', () => {
    expect(open('/contact/?type=cultivation-request')).toEqual({ ...EMPTY, inquiryType: 'cultivation-request' });
    expect(open('/contact/?type=cultivation-request', { ...EMPTY, inquiryType: 'other' }).inquiryType).toBe('other');
    for (const t of ['zzz', '', 'toString']) expect(open(`/contact/?type=${t}`), t).toEqual(EMPTY);
  });
});

describe('Q-10 見積もりからの引き継ぎは、直す前とまったく同じ', () => {
  // 直す前の ContactForm.tsx（92ae4f4）の受け取りをそのまま動かして保存したもの。書き換えない
  const cases = JSON.parse(fs.readFileSync(new URL('./fixtures/before_contact_prefill.json', import.meta.url), 'utf8'));
  test('見本は11件で、全項目の見積もりを含む', () => {
    expect(cases.length).toBe(11);
    expect(Math.max(...cases.map((c) => Object.keys(c.estimateInfo ?? {}).length))).toBe(10);
  });
  test.each(cases.map((c) => [decodeURIComponent(c.search).slice(0, 60) || '（何も無し）', c]))('%s', (_, c) => {
    expect(open(`/contact${c.search}`)).toEqual(c.form);
    expect(JSON.parse(JSON.stringify(readContactPrefill(c.search)?.estimateInfo ?? null))).toEqual(c.estimateInfo);
  });
  test('見積もりの種別は、先に何が選ばれていても「見積もり」にする（今までどおり）。本文は残す', () => {
    const got = open('/contact?type=estimate&product=ストック', { ...EMPTY, inquiryType: 'other', productInfo: 'x', message: 'こんにちは' });
    expect(got).toEqual({ ...EMPTY, inquiryType: 'estimate', productInfo: 'ストック', message: 'こんにちは' });
  });
});

describe('Q-11 送信の受け口', () => {
  test('この文と「商品購入について」を受け付け、園主への通知に全文が入る', () => {
    const message = '【出荷予報から】2027年3月の花について（ストック カルテット、キンギョソウ レジェ）\n50本ほしいです';
    const gas = loadGas();
    gas.post({ name: '山田花子', email: 'hanako@example.com', inquiryType: 'purchase', message });
    expect(gas.rows.length).toBe(1);
    expect(gas.sent[0].subject).toBe('[Farm Eolica] 商品購入について - 山田花子様');
    expect(gas.sent[0].body).toContain(message);
  });
});

test('リンクの形：/contact/ に、出荷予報・月・花', () => {
  const u = new URL(forecastContactUrl({ ym: '2027-03', flowers: ['ストック カルテット', 'キンギョソウ レジェ'] }), 'https://x.test');
  expect(u.pathname).toBe('/contact/');
  expect([...u.searchParams]).toEqual([['from', 'forecast'], ['month', '2027-03'], ['items', 'ストック カルテット、キンギョソウ レジェ']]);
});
