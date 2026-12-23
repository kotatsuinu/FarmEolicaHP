// 知識の木 段10：毎朝の自動実行の「形の確かめ」A1〜A11（書き方を読むだけ。実際に通すのは workflow_run.test.mjs）
import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkPermissionsAndCheckout } from '../shipment_forecast/helpers/workflow_shape.mjs';
import {
  FORECAST_WORKFLOW_PATH,
  checkConcurrency,
  checkFailureNotSwallowed,
  checkKey,
  checkNoGitWrite,
  checkStart,
  checkSteps,
  checkTimeout,
  readWorkflowText,
} from './helpers/workflow_shape.mjs';

// 約束を文字にした見本（本物の写しではない）
const GOOD = `name: Note Map Sync
on:
  schedule:
    - cron: '0 21 * * *'
  workflow_dispatch:
    inputs:
      remove_ids:
        required: false
        type: string
permissions:
  contents: write
concurrency:
  group: note-map-sync
  cancel-in-progress: false
jobs:
  sync:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Checkout repository
        uses: actions/checkout@v7
        with:
          ref: main
      - name: Setup Node.js
        uses: actions/setup-node@v7
        with:
          node-version: 24
      - name: Set git identity
        run: |
          git config user.name 'bot'
          git config user.email 'bot@example.invalid'
      - name: Build
        env:
          DOCS_READ_TOKEN: \${{ secrets.DOCS_READ_TOKEN }}
          NOTE_MAP_REMOVE_IDS: \${{ inputs.remove_ids }}
        run: node scripts/note_map_sync.mjs
`;
const CHECKS = {
  A1: checkStart,
  'A2・A5': checkPermissionsAndCheckout,
  A3: checkConcurrency,
  A4: checkTimeout,
  'A6・A9': checkNoGitWrite,
  A7: checkFailureNotSwallowed,
  A8: checkKey,
  A10: checkSteps,
};
const ENTRY = '        run: node scripts/note_map_sync.mjs\n';
const IDENT = "          git config user.name 'bot'\n";
const KEY_LINE = '          DOCS_READ_TOKEN: ${{ secrets.DOCS_READ_TOKEN }}\n';
const swap = (from, to) => (s) => {
  expect(s.split(from).length, `見本に「${from}」がちょうど1つ無い（テストの書き間違い）`).toBe(2);
  return s.replace(from, () => to);
};
const step = (run) => `      - name: extra\n        run: ${run}\n`;
const after = (extra) => (s) => s + extra;
const identityAt = (s) => [s.indexOf('      - name: Set git identity'), s.indexOf('      - name: Build')];

// [検査, 何を破ったか, 壊し方]
const BROKEN = [
  ['A1', '時刻が出荷予報と同じ', swap('0 21 * * *', '30 19 * * *')],
  ['A1', '時刻が日本時間のつもりの 6:00', swap('0 21 * * *', '0 6 * * *')],
  ['A1', '手動実行が無い', swap('  workflow_dispatch:\n    inputs:\n      remove_ids:\n        required: false\n        type: string\n', '')],
  ['A1', 'push でも起動する', swap('permissions:\n', '  push:\npermissions:\n')],
  ['A2・A5', 'ref が無い', swap('        with:\n          ref: main\n', '')],
  ['A2・A5', 'ref が develop', swap('ref: main', 'ref: develop')],
  ['A2・A5', '権限の足しすぎ', swap('  contents: write\n', '  contents: write\n  actions: write\n')],
  ['A3', 'concurrency が無い', swap('concurrency:\n  group: note-map-sync\n  cancel-in-progress: false\n', '')],
  ['A3', '途中で止める', swap('cancel-in-progress: false', 'cancel-in-progress: true')],
  ['A4', '打ち切りが無い', swap('    timeout-minutes: 10\n', '')],
  ['A4', '打ち切りが11分', swap('timeout-minutes: 10', 'timeout-minutes: 11')],
  ...['git add -A', 'git add .', 'git add -u', 'git push origin main', 'git push --force origin main', "git commit -am 'x'", 'git -c a=b push', 'git pull --rebase origin main'].map((c) => ['A6・A9', `ワークフローの側で ${c}`, after(step(c))]),
  ['A7', '|| true', swap(ENTRY, '        run: node scripts/note_map_sync.mjs || true\n')],
  ['A7', '|| echo', swap(ENTRY, '        run: node scripts/note_map_sync.mjs || echo failed\n')],
  ['A7', '; true', swap(ENTRY, '        run: node scripts/note_map_sync.mjs; true\n')],
  ['A7', '裏で走らせる', swap(ENTRY, '        run: node scripts/note_map_sync.mjs &\n')],
  ['A7', 'continue-on-error', swap(ENTRY, `        continue-on-error: true\n${ENTRY}`)],
  ['A7', 'set +e', swap(IDENT, `          set +e\n${IDENT}`)],
  ['A7', '入口を飛ばせる条件', swap('      - name: Build\n', '      - name: Build\n        if: false\n')],
  ['A7', 'shell の指定', swap(ENTRY, `        shell: bash {0}\n${ENTRY}`)],
  ['A8', '鍵をワークフロー全体に置く', (s) => swap('jobs:\n', 'env:\n  DOCS_READ_TOKEN: ${{ secrets.DOCS_READ_TOKEN }}\njobs:\n')(swap(KEY_LINE, '')(s))],
  ['A8', '鍵の行が無い', swap(KEY_LINE, '')],
  ['A8', '鍵の名前のつづり違い', swap('secrets.DOCS_READ_TOKEN', 'secrets.DOCS_READ_TOKE')],
  ['A8', '別の鍵も渡す', swap(ENTRY, `          OTHER: \${{ secrets.OTHER }}\n${ENTRY}`)],
  ['A8', '鍵を表示する', swap(IDENT, `          echo "$DOCS_READ_TOKEN"\n${IDENT}`)],
  ['A8', 'set -x', swap(IDENT, `          set -x\n${IDENT}`)],
  ['A8', '手動の入力を命令の中へ差し込む', swap(ENTRY, '        run: node scripts/note_map_sync.mjs ${{ inputs.remove_ids }}\n')],
  ['A10', '3日見張りの手順が入口（push）より前', swap('      - name: Build\n', `${step('node scripts/note_map/check_unplaced.mjs')}      - name: Build\n`)],
  ['A10', '入口が2回', after(step('node scripts/note_map_sync.mjs'))],
  ['A10', '名前の設定が入口より後ろ', (s) => { const [i, j] = identityAt(s); return s.slice(0, i) + s.slice(j) + s.slice(i, j); }],
  ['A10', '名前の設定が無い（コミットできない）', (s) => { const [i, j] = identityAt(s); return s.slice(0, i) + s.slice(j); }],
  ['A10', 'ジョブがもう1つ', after('  other:\n    runs-on: ubuntu-latest\n')],
];

describe('A11 検査の道具が効く（陽性コントロール）', () => {
  test('見本はすべての検査を通る', () => {
    for (const [name, check] of Object.entries(CHECKS)) expect(check(GOOD), name).toEqual([]);
  });
  test.each(BROKEN)('%s を破ると赤：%s', (name, _what, breakIt) => {
    const bad = breakIt(GOOD);
    expect(bad).not.toBe(GOOD);
    expect(CHECKS[name](bad)).not.toEqual([]);
  });
  test('どの検査にも、破った見本が1つ以上ある', () => {
    expect([...new Set(BROKEN.map((b) => b[0]))].sort()).toEqual(Object.keys(CHECKS).sort());
  });
});

describe('実物のワークフロー（ファイルが無ければ赤）', () => {
  test.each(Object.keys(CHECKS))('%s', (name) => {
    expect(CHECKS[name](readWorkflowText())).toEqual([]);
  });
  test('A1 出荷予報（実物）の時刻とずれている', () => {
    const cron = fs.readFileSync(FORECAST_WORKFLOW_PATH, 'utf8').match(/cron\s*:\s*'([^']+)'/)?.[1];
    expect(cron).toBe('30 19 * * *');
    expect(checkStart(readWorkflowText(), { forbiddenCron: cron })).toEqual([]);
  });
});
