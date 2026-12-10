// F-601：直す前（ContactForm.tsx を1文字も触る前）の「送る通信の中身」を17件保存する。
// 通常の実行では走らない（CANDLE_CAPTURE_BEFORE=1 のときだけ）。保存済みのファイルを上書きしない（無ければ作る）。
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SCENARIOS } from './scenarios.mjs';
import { mount, fillAndSubmit, sentBody } from './harness.mjs';

const OUT = path.resolve(import.meta.dirname, 'fixtures', 'contact_before.jsonl');

describe.skipIf(!process.env.CANDLE_CAPTURE_BEFORE)('F-601 直す前の送る内容を採る', () => {
  it('17件を contact_before.jsonl に保存する', async () => {
    expect(fs.existsSync(OUT)).toBe(false); // 上書きしない
    const rows = [];
    for (const sc of SCENARIOS) {
      const m = await mount(sc.search);
      await fillAndSubmit(m, sc);
      rows.push({
        id: sc.id,
        group: sc.group,
        search: sc.search,
        calls: m.fetchMock.mock.calls.length,
        method: m.fetchMock.mock.calls[0]?.[1].method ?? null,
        mode: m.fetchMock.mock.calls[0]?.[1].mode ?? null,
        body: sentBody(m.fetchMock),
      });
      m.view.unmount();
    }
    expect(rows.length).toBe(17);
    fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  });
});
