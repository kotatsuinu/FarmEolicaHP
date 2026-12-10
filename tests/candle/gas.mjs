// 受け口 contact_form.gs の実物をファイルから読み、node:vm で評価する（既存 english_version/contact.test.mjs と同じ道具）。
// 試しごとに作り直す（自動返信の6時間1通・1時間10通の上限を持ち越さない）。受け口のファイルは読むだけ。
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { gasPath } from './contact_fixtures.mjs';

export function loadGas() {
  const code = fs.readFileSync(gasPath(), 'utf8');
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

/** 送った通信の文字列（URLSearchParams）を解読し直して受け口の parameter にする（キーの順を保つ） */
export function paramsFromBody(body) {
  return Object.fromEntries(new URLSearchParams(body));
}
