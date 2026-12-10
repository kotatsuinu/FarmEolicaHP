// D-11 キャンドルが花の商品に混ざらない見張り（速い層の形）。
// 「後者：見本10点が入ったビルドの出力」は本物のビルド（段4の A-B1）で見る。
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SRC = join(ROOT, 'src');

function walk(dir, visit) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const isDir = statSync(p).isDirectory();
    visit(p, name, isDir);
    if (isDir) walk(p, visit);
  }
}

const NO_FOLDER = /^[A-Z][a-z]{2}-(LT|PL|MN|BL)-[0-9]{3}$/;

describe('D-11 getCollection(products) を使う全ページがキャンドルを含まない', () => {
  it("D-11(a) src の中の getCollection('products') の使用箇所は15か所（数を固定して見張る）", () => {
    let count = 0;
    walk(SRC, (p, _n, isDir) => {
      if (isDir || !['.astro', '.ts', '.tsx', '.mjs'].includes(extname(p))) return;
      const text = readFileSync(p, 'utf8');
      count += (text.match(/getCollection\(\s*['"]products['"]/g) ?? []).length;
    });
    expect(count).toBe(15);
  });

  it('D-11(b) products の中にキャンドルの番号・candle の名のフォルダが0件（相方：商品フォルダは数えられる）', () => {
    const productsDir = join(SRC, 'content', 'products');
    let dirs = 0;
    let withIndex = 0;
    let candleLike = 0;
    walk(productsDir, (p, name, isDir) => {
      if (!isDir) return;
      dirs += 1;
      if (existsSync(join(p, 'index.md'))) withIndex += 1;
      if (NO_FOLDER.test(name) || name.toLowerCase().includes('candle')) candleLike += 1;
    });
    expect(dirs).toBeGreaterThan(0);
    expect(withIndex).toBeGreaterThan(0); // 同じ数え方で既存の商品が数えられる
    expect(candleLike).toBe(0);
  });

  it('D-11(c) config.ts で candles は products とは別のコレクションとして定義されている', () => {
    const text = readFileSync(join(SRC, 'content', 'config.ts'), 'utf8');
    const exported = text.slice(text.indexOf('export const collections'));
    expect(exported).toMatch(/products\s*:/);
    expect(exported).toMatch(/candles\s*:/);
    expect(exported).toMatch(/'candle-series'\s*:/);
    expect(text).toMatch(/const candlesCollection\s*=\s*defineCollection/);
    expect(text).toMatch(/const candleSeriesCollection\s*=\s*defineCollection/);
    const productsDef = text.slice(text.indexOf('const productsCollection'), text.indexOf('const candlesCollection'));
    expect(productsDef.toLowerCase()).not.toContain("'candle'");
  });
});
