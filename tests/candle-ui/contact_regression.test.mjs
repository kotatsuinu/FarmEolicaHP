// F-602〜F-605・F-607 変わってはいけない物。直す前に採った17件（fixtures/contact_before.jsonl）と、今の送る内容を全件突き合わせる。
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SCENARIOS } from './scenarios.mjs';
import { mount, fillAndSubmit, sentBody } from './harness.mjs';

const BEFORE = fs
  .readFileSync(path.resolve(import.meta.dirname, 'fixtures', 'contact_before.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const before = (id) => BEFORE.find((r) => r.id === id);
let compared = 0; // F-604：突き合わせた件数（0件で合格にしない）

async function run(sc, opts) {
  const m = await mount(sc.search);
  await fillAndSubmit(m, sc, opts);
  return m;
}

describe('F-601 保存した「直す前」', () => {
  it('17行・入力の組と1対1・送った通信は全部 POST／no-cors（ホニーポットだけ0回）', () => {
    expect(BEFORE.length).toBe(17);
    expect(BEFORE.map((r) => r.id)).toEqual(SCENARIOS.map((s) => s.id));
    for (const r of BEFORE) {
      if (r.id === 'honeypot') {
        expect(r.calls).toBe(0);
        continue;
      }
      expect(r.calls).toBe(1);
      expect(r.method).toBe('POST');
      expect(r.mode).toBe('no-cors');
      expect(r.body.length).toBeGreaterThan(0);
    }
  });
});

describe('F-602 地域が増えない7件は1文字も変わらない（キーの順まで）', () => {
  const same = SCENARIOS.filter((s) => s.group === 'same');
  it('対象は7件', () => expect(same.length).toBe(7));
  it.each(same.map((s) => [s.id, s]))('%s', async (_id, sc) => {
    const m = await run(sc);
    expect(m.fetchMock.mock.calls.length).toBe(1);
    expect(sentBody(m.fetchMock)).toBe(before(sc.id).body);
    compared += 1;
  });
});

describe('F-603 地域が新しく必須になる9件は prefecture が1つ増えるだけ', () => {
  const plus = SCENARIOS.filter((s) => s.group === 'plus');
  it('対象は9件', () => expect(plus.length).toBe(9));
  it.each(plus.map((s) => [s.id, s]))('%s：prefecture を除くと保存した文字列と一致', async (_id, sc) => {
    const m = await run(sc, { prefecture: '福島県' });
    expect(m.fetchMock.mock.calls.length).toBe(1);
    const p = new URLSearchParams(sentBody(m.fetchMock));
    p.delete('prefecture');
    expect(p.toString()).toBe(before(sc.id).body);
    compared += 1;
  });
  it.each(plus.map((s) => [s.id, s]))('%s：prefecture=福島県 がちょうど1つ増える', async (_id, sc) => {
    const m = await run(sc, { prefecture: '福島県' });
    const p = new URLSearchParams(sentBody(m.fetchMock));
    expect(p.getAll('prefecture')).toEqual(['福島県']);
    // message に地域は入らない（AI の決め1）
    expect(p.get('message')).toBe(new URLSearchParams(before(sc.id).body).get('message'));
  });
});

describe('F-605 ホニーポットが埋まっていれば送らず成功表示', () => {
  it('fetch 0回・受け付けた表示', async () => {
    const sc = SCENARIOS.find((s) => s.id === 'honeypot');
    const m = await run(sc);
    expect(m.fetchMock.mock.calls.length).toBe(0);
    expect(m.container.textContent).toContain('お問い合わせを受け付けました');
    expect(before('honeypot').calls).toBe(0);
    compared += 1;
  });
  it('相方：ホニーポットが空なら送られる', async () => {
    const sc = { ...SCENARIOS.find((s) => s.id === 'honeypot'), honeypot: '' };
    const m = await mount('');
    await fillAndSubmit(m, sc);
    expect(m.fetchMock.mock.calls.length).toBe(1);
  });
});

describe('F-604 件数が合う', () => {
  it('保存17・突き合わせ（7＋9＋ホニーポット1）＝17', () => {
    expect(BEFORE.length).toBe(17);
    expect(compared).toBe(17);
  });
});

describe('F-607 返信についてのご案内が変わらない', () => {
  // 実 ContactForm.tsx 477〜487行の2つの段落（JSX は行をまたぐ文を空白1つでつなぐ）
  const P1 = '送信後、自動返信メールをお届けします。その後3日以内に farmeolica@gmail.com よりご返信いたします。';
  const P2 =
    '3日を過ぎてもご返信が届かない場合は、システム不具合や迷惑メールへの振り分けの可能性がございます。 迷惑メールフォルダをご確認いただくか、InstagramなどSNSのDMよりご連絡いただけると助かります。';
  it.each(SCENARIOS.map((s) => [s.id, s.search]))('%s の入口で2つの段落が1文字違わず出る', async (_id, search) => {
    const m = await mount(search);
    const texts = [...m.container.querySelectorAll('p')].map((p) => p.textContent);
    expect(texts.filter((t) => t === P1).length).toBe(1);
    expect(texts.filter((t) => t === P2).length).toBe(1);
  });
});
