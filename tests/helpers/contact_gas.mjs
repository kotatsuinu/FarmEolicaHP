// 問い合わせの受け口（実物の contact_form.gs）を、外へ送らずに動かす道具。日本語版・英語版の両方のテストで使う
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const GAS_FILE =
  process.env.HP_GAS_FILE ||
  path.resolve(process.cwd(), '../farm-eolica-docs/03_system/official_website/apps_script/contact_form.gs');

/** Apps Script の道具の記録係。実物の .gs を新しい箱の中で評価して、外から関数を呼べる形で返す */
export function loadGas() {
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
