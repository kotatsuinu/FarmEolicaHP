// T-7 お問い合わせ（[EN]・種類・文言）の単体テスト。組み立てはしない（速い層）。
// 受け口は実物の contact_form.gs をファイルから読み、node:vm で評価する（手で取り出した複製では確かめない）。
// 期待値はすべてこのファイルに手で書く。実装側の辞書・定数は期待値に使わない（部品は「呼んで結果を見る」だけ）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { japaneseFindings } from './helpers/en_checks.mjs';
import { EN_INQUIRY_TYPES, EN_TEXT, buildEnContactPayload } from '../../src/lib/contact/en.ts';

const GAS_FILE =
  process.env.HP_GAS_FILE ||
  path.resolve(process.cwd(), '../farm-eolica-docs/03_system/official_website/apps_script/contact_form.gs');

// ---- 手書きの期待値 ----
const EN_TYPES = ['visit', 'media-research', 'purchase-domestic', 'other'];
const JA_TYPES = ['purchase', 'cultivation-request', 'visit-lecture', 'estimate', 'other'];
const JA_REPLY_SUBJECT = '【Farm Eolica】お問い合わせを受け付けました';

/** Apps Script の道具の記録係。実物の .gs を新しい箱の中で評価して、外から関数を呼べる形で返す */
function loadGas() {
  const code = fs.readFileSync(GAS_FILE, 'utf8'); // 無ければここで落ちる＝赤（飛ばさない）
  const sent = [];
  const rows = [];
  const props = new Map();
  const cache = new Map();
  const sandbox = {
    console: { error() {}, log() {} },
    GmailApp: { sendEmail: (...args) => sent.push({ to: args[0], subject: args[1], body: args[2], opts: args[3] }) },
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: () => ({ appendRow: (r) => rows.push(r) }) }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => props.set(k, v),
        getKeys: () => [...props.keys()],
        deleteProperty: (k) => props.delete(k),
      }),
    },
    CacheService: {
      getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }),
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (s) => ({
        content: s,
        setMimeType() {
          return this;
        },
      }),
    },
    Utilities: {
      formatDate: (d, tz, fmt) => `${fmt}@${tz}:${d.toISOString()}`,
      DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (alg, s) => [...crypto.createHash(alg).update(String(s)).digest()],
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64url'),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'contact_form.gs' });
  return {
    sent,
    rows,
    validateInput: (d) => vm.runInContext('validateInput', sandbox)(d),
    post: (parameter) => vm.runInContext('doPost', sandbox)({ parameter }),
  };
}

const person = { name: 'Jane Doe', email: 'jane@example.com', message: 'Hello' };

describe('T-7 ① 英語の4つの種類を受け口が受け付ける', () => {
  it.each(EN_TYPES)('受け口の validateInput が %s を弾かない', (t) => {
    const gas = loadGas();
    expect(gas.validateInput({ ...person, inquiryType: t })).toBeNull();
  });
});

describe('T-7 ② 英語の問い合わせの件名に [EN] が付く', () => {
  it('lang=en / visit → 通知の件名が [EN] [Farm Eolica] 農園の見学 - Jane Doe様', () => {
    const gas = loadGas();
    gas.post({ lang: 'en', inquiryType: 'visit', ...person });
    expect(gas.sent.length).toBeGreaterThan(0);
    expect(gas.sent[0].to).toBe('farmeolica@gmail.com');
    expect(gas.sent[0].subject).toBe('[EN] [Farm Eolica] 農園の見学 - Jane Doe様');
  });
});

describe('T-7 ②b lang は追加情報の欄として通知に出ない', () => {
  it('lang=en で送った通知の本文に lang の行が無い（詳細情報の見出しも出ない）', () => {
    const gas = loadGas();
    gas.post({ lang: 'en', inquiryType: 'other', ...person });
    expect(gas.sent.length).toBeGreaterThan(0);
    const body = gas.sent[0].body;
    expect(body).toContain('Jane Doe'); // 通知の本文を見ている確かめ
    expect(body.split(String.fromCharCode(10)).some((l) => /^lang\s*:/i.test(l))).toBe(false);
    expect(body).not.toContain('--- 詳細情報 ---');
  });
});

describe('T-7 ③ 日本語側は今のまま', () => {
  const ja = { inquiryType: 'purchase', name: '山田花子', email: 'hanako@example.com', message: 'こんにちは' };

  it('lang なし → 通知の件名に [EN] なし・自動返信は日本語の件名で1通', () => {
    const gas = loadGas();
    gas.post(ja);
    expect(gas.sent.length).toBe(2);
    expect(gas.sent[0].subject).toBe('[Farm Eolica] 商品購入について - 山田花子様');
    expect(gas.sent[1].to).toBe('hanako@example.com');
    expect(gas.sent[1].subject).toBe(JA_REPLY_SUBJECT);
  });

  it.each(['ja', 'fr'])('lang=%s でも件名は同じ（[EN] なし）・自動返信は日本語', (lang) => {
    const gas = loadGas();
    gas.post({ ...ja, lang });
    expect(gas.sent.length).toBe(2);
    expect(gas.sent[0].subject).toBe('[Farm Eolica] 商品購入について - 山田花子様');
    expect(gas.sent[1].subject).toBe(JA_REPLY_SUBJECT);
  });

  it.each(JA_TYPES)('日本語の種類 %s は今どおり弾かれない', (t) => {
    const gas = loadGas();
    expect(
      gas.validateInput({ name: '山田花子', email: 'hanako@example.com', message: 'こんにちは', inquiryType: t }),
    ).toBeNull();
  });

  it('inquiryType foo は今どおり弾かれる', () => {
    const gas = loadGas();
    expect(
      gas.validateInput({ name: '山田花子', email: 'hanako@example.com', message: 'x', inquiryType: 'foo' }),
    ).toBe('invalid inquiryType');
  });
});

describe('T-7 ④ 英語の送る中身', () => {
  it('キーがちょうど name,email,inquiryType,message,_honeypot,lang で lang が en', () => {
    // 見積もり・希望商品・希望日などが入力に紛れていても、送る中身には出ない
    const payload = buildEnContactPayload({
      name: 'Jane Doe',
      email: 'jane@example.com',
      inquiryType: 'visit',
      message: 'Hello',
      honeypot: '',
      productInfo: 'x',
      desiredDate: '2027-01-01',
    });
    expect(Object.keys(payload).sort()).toEqual(['_honeypot', 'email', 'inquiryType', 'lang', 'message', 'name']);
    expect(payload.lang).toBe('en');
    expect(payload.name).toBe('Jane Doe');
    expect(payload.inquiryType).toBe('visit');
    expect(payload._honeypot).toBe('');
  });
});

/** 値の中の文字列を全部集める */
function strings(v) {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings);
  return [];
}

describe('T-7 ⑤ 英語の文言に日本語が0件', () => {
  it('英語フォームの文言一覧が空でなく、日本語が0件', () => {
    const all = strings(EN_TEXT);
    expect(all.length).toBeGreaterThan(10); // 空の一覧で素通りしない
    expect(japaneseFindings(all.join('\n'))).toEqual([]);
  });

  it('種類4つのラベルが4つそろい、日本語が0件', () => {
    expect(EN_INQUIRY_TYPES.map((t) => t.value)).toEqual(EN_TYPES);
    for (const t of EN_INQUIRY_TYPES) expect(t.label.trim().length).toBeGreaterThan(0);
    expect(japaneseFindings(EN_INQUIRY_TYPES.map((t) => t.label).join('\n'))).toEqual([]);
  });

  it('受け口の英語の自動返信（件名と本文）に日本語が0件', () => {
    const gas = loadGas();
    gas.post({ lang: 'en', inquiryType: 'other', ...person });
    const reply = gas.sent.find((m) => m.to === 'jane@example.com');
    expect(reply, '送った人宛の自動返信が出ている').toBeTruthy();
    expect(reply.subject.trim().length).toBeGreaterThan(0);
    expect(reply.body.trim().length).toBeGreaterThan(20);
    expect(japaneseFindings(`${reply.subject}\n${reply.body}`)).toEqual([]);
  });

  it('陽性の確かめ：文言のコピーに日本語を1語混ぜると見つかる', () => {
    expect(japaneseFindings(['Hello', 'Send 送信'].join('\n')).length).toBe(1);
    expect(japaneseFindings(['Thank you', '受付'].join('\n')).length).toBe(1);
  });
});

describe('T-7 ⑥ 英語の自動返信は1通だけ', () => {
  it.each(EN_TYPES)('lang=en / %s → sendEmail がちょうど2回（通知・英語の自動返信）', (t) => {
    const gas = loadGas();
    gas.post({ lang: 'en', inquiryType: t, ...person });
    expect(gas.sent.length).toBe(2);
    expect(gas.sent[0].to).toBe('farmeolica@gmail.com');
    expect(gas.sent[1].to).toBe('jane@example.com');
  });

  it('日本語の自動返信の件名は出ない', () => {
    const gas = loadGas();
    gas.post({ lang: 'en', inquiryType: 'other', ...person });
    expect(gas.sent.map((m) => m.subject)).not.toContain(JA_REPLY_SUBJECT);
  });
});
