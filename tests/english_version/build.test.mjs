// 英語版 段1：本物の組み立てを1回回して、日本語ページを確かめる（T-4・T-2 日本語側・T-5 日本語側）。遅い・重い層。
//   流し方: npm run test:build（vitest の en-build 層）
// ・写し（段0）はリポジトリの外：D:\GitHub\_hp_en_baseline\ja_before（HP_EN_BASELINE で差し替え可）
//   写しと同じフォルダ（このリポジトリ）で組み立てる。部品のつなぎ番号が組み立てた場所で変わるため（あらすじ §9）
// ・出荷予報は写しと同じ固定のデータ（forecast_fixed.json）で、FORECAST_PREVIEW=true の形に固定する
// ・写しが無い・空のときは飛ばさず赤（あらすじ §3 空振り防止）
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareJa, listFiles } from './helpers/ja_compare.mjs';
import {
  PAIRS,
  SITE,
  SWITCHERS,
  OG_LOCALE_ALT_EN,
  LAYOUT_CID,
  BASELINE_PAGE_COUNT,
  BASELINE_PRODUCT_DETAIL_COUNT,
  V2_JA_PAGE_COUNT,
  V2_PRODUCT_DETAIL_LIKE_COUNT,
  allowedIncrementsFor,
  englishTargetOf,
  frameOf,
  isProductDetail,
  pathOf,
  EN_PAGES,
  EN_MUST_NOT_EXIST,
  SWITCHERS_EN,
  JAPANESE_MARK,
  DOMESTIC_ONLY,
  DOMESTIC_ONLY_PAGES,
  OVERSEAS_PROMISE,
  EN_MIN_LETTERS_IN_MAIN,
  japaneseOfEn,
  sitemapEnEntries,
} from './helpers/expected.mjs';
import { JA_ALLOWED_WORDS, JA_ALLOWED_MAX } from './helpers/ja_allowlist.mjs';
import { jaAreas, enAreas, plain, countProducts, textOfProduct, stripTags } from './helpers/products_compare.mjs';
import { japaneseFindings, readableText, mainText, anchorsOf, internalPathOf, resolveInDist } from './helpers/en_checks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ASTRO = path.join(ROOT, 'node_modules', 'astro', 'astro.js');
const BASE_ROOT = process.env.HP_EN_BASELINE_ROOT || path.resolve(ROOT, '..', '_hp_en_baseline');
const BASE_DIR = process.env.HP_EN_BASELINE || path.join(BASE_ROOT, 'ja_before');
const FORECAST_FIXED = path.join(BASE_ROOT, 'forecast_fixed.json');

let work;
let out;
let buildResult;
beforeAll(() => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-en-build-'));
  out = path.join(work, 'dist');
  const env = { ...process.env, FORECAST_PREVIEW: 'true', FORECAST_DATA_FILE: FORECAST_FIXED };
  delete env.MEMBERSHIP_PUBLISHED;
  // vitest が足す設定（NODE_ENV=test など）を引き継ぐと、JS の部品が本番と違う形で組み立てられる。写しを取ったときと同じ素の環境にする
  delete env.NODE_ENV;
  for (const k of Object.keys(env)) if (k.startsWith('VITEST') || k === 'TEST' || k === 'MODE' || k === 'PROD' || k === 'DEV' || k === 'SSR' || k === 'BASE_URL') delete env[k];
  const r = spawnSync(process.execPath, [ASTRO, 'build', '--outDir', out], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  buildResult = { status: r.status, output: `${r.stdout ?? ''}\n${r.stderr ?? ''}` };
});
afterAll(() => {
  if (work) fs.rmSync(work, { recursive: true, force: true });
});

const htmlPages = (dir) => listFiles(dir, { skipEn: true }).filter((r) => r.endsWith('index.html'));
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const countOf = (s, t) => s.split(t).length - 1;
const relOf = (p) => (p === '/' ? 'index.html' : `${p.slice(1)}index.html`);

describe('前提：写しと組み立て', () => {
  test('B-0 写し（段0）があり、空でない：ページ60枚・商品1つずつ24件・出荷予報は固定データの中身あり', () => {
    expect(fs.existsSync(BASE_DIR), `写しが無い: ${BASE_DIR}`).toBe(true);
    expect(fs.existsSync(FORECAST_FIXED), `固定の出荷予報データが無い: ${FORECAST_FIXED}`).toBe(true);
    const pages = htmlPages(BASE_DIR);
    expect(pages.length).toBe(BASELINE_PAGE_COUNT);
    expect(pages.map(pathOf).filter(isProductDetail).length).toBe(BASELINE_PRODUCT_DETAIL_COUNT);
    expect(read(BASE_DIR, 'cultivation/index.html')).toContain('name="forecast-generated-at"');
  });

  test('B-1 いまのコードで組み立てが成功する', () => {
    expect(buildResult.status, buildResult.output.slice(-3000)).toBe(0);
  });
});

// 段3から（2026-12-01）：基準は段2の完了後の写し ja_v2（develop bbdd9ac＝abdb277 に GENIAC の紹介ページが足された形を本体のフォルダで同じ素の環境で組み立てたもの）。
//   段1・段2の増分（切り替え・hreflang・og:locale:alternate）は ja_v2 に含まれる。段2の完了時点（3897018）で ja_before と突き合わせて緑、
//   その後に入ったのは英語版と無関係の3ファイル（出荷予報の公開の印・llms.txt の1行・実績の数字）だけ（git diff 3897018..abdb277 で確認）。
//   段3は日本語ページを1文字も変えない＝増分の許しは無し。英語版と無関係の変更が develop に入ったら、同じ確かめをしてから ja_v2 を取り直す
const BASE_V2_DIR = process.env.HP_EN_BASELINE_V2 || path.join(BASE_ROOT, 'ja_v2');
// 名指しで突き合わせから外すページ：別の会話（GENIAC 応募）が12/1に新設し、いまも直している日本語だけのページ。
//   英語版の作業はこのページも、このページが使う部品・データ（src/pages/products/research/geniac-prize-2026.astro・src/data/geniac-prize-2026.ts）も触らない
const OTHER_SESSION_PAGES = new Set(['products/research/geniac-prize-2026/index.html']);

describe('T-4 日本語ページの出力が直す前と同じ（許す差だけ）', () => {
  test('T-4 基準の写し ja_v2 があり、日本語60枚・商品1つずつ24件・英語12枚', () => {
    expect(fs.existsSync(BASE_V2_DIR), `写しが無い: ${BASE_V2_DIR}`).toBe(true);
    const ja = htmlPages(BASE_V2_DIR);
    expect(ja.length).toBe(V2_JA_PAGE_COUNT);
    expect(ja.map(pathOf).filter(isProductDetail).length).toBe(V2_PRODUCT_DETAIL_LIKE_COUNT);
    const en = listFiles(BASE_V2_DIR).filter((r) => r.startsWith('en/') && r.endsWith('index.html'));
    expect(en.length).toBe(EN_PAGES.length);
  });

  test('T-4 全ファイルを ja_v2 と突き合わせ、許す差の外の差が0件（段3は日本語ページの増分なし）', () => {
    const { problems, stats } = compareJa({
      baseDir: BASE_V2_DIR,
      curDir: out,
      layoutCid: LAYOUT_CID,
      allowedFor: () => [],
      allowedForFile: () => [],
      skipFiles: OTHER_SESSION_PAGES,
    });
    expect(stats.htmlCompared).toBe(V2_JA_PAGE_COUNT - OTHER_SESSION_PAGES.size); // 比べたページが0件・欠けで緑にしない
    expect(problems, problems.slice(0, 15).join('\n')).toEqual([]);
  });
});

describe('T-2 hreflang（日本語側）', () => {
  test.each(PAIRS)('T-2 ペアあり %s：ja／en／x-default の3本ちょうど・絶対URL・末尾 / あり', (ja, en) => {
    const html = read(out, relOf(ja));
    const head = html.slice(0, html.indexOf('</head>'));
    const links = head.match(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g) ?? [];
    expect(links).toEqual([
      `<link rel="alternate" hreflang="ja" href="${SITE}${ja}">`,
      `<link rel="alternate" hreflang="en" href="${SITE}${en}">`,
      `<link rel="alternate" hreflang="x-default" href="${SITE}${ja}">`,
    ]);
    expect(countOf(head, OG_LOCALE_ALT_EN)).toBe(1);
  });

  test('T-2 ペア無しの日本語ページ（商品1つずつ・Works・出荷予報ほか）には hreflang も og:locale:alternate も出ない', () => {
    const pairJa = new Set(PAIRS.map(([ja]) => ja));
    const others = htmlPages(out).map(pathOf).filter((p) => p && !pairJa.has(p));
    expect(others.length).toBe(V2_JA_PAGE_COUNT - PAIRS.length);
    const bad = others.filter((p) => {
      const html = read(out, relOf(p));
      return /hreflang="(ja|en|x-default)"[^>]*href=/.test(html.slice(0, html.indexOf('</head>'))) || html.includes('og:locale:alternate');
    });
    expect(bad).toEqual([]);
  });
});

describe('T-5 切り替えの行き先（日本語側）', () => {
  const cases = [
    ['/about/', '/en/about/'],
    ['/products/bouquet/', '/en/products/bouquet/'],
    ['/', '/en/'],
    ['/works/', '/en/'],
    ['/cultivation/', '/en/'],
    ['/privacy/', '/en/'],
    ['/products/bouquet/01_table-flower/', '/en/products/'],
    ['/products/imperfect/07_202607-spray-mum/', '/en/products/'],
  ];
  test.each(cases)('T-5 %s の「English」は %s へ（パソコン・スマホとも）', (p, target) => {
    expect(englishTargetOf(p)).toBe(target); // 手書きの規則と表が食い違っていないか
    const html = read(out, relOf(p));
    const kinds = frameOf(p) === 'works' ? ['works-desktop', 'works-mobile'] : ['desktop', 'mobile'];
    for (const k of kinds) expect(countOf(html, SWITCHERS[k](target)), k).toBe(1);
    // 押せない「日本語」と、英語の印の付いたリンク
    expect(html).toContain('<span aria-current="true">日本語</span>');
    expect(html).toContain(`<a href="${target}" hreflang="en" lang="en"`);
  });

  test('T-5 パソコンの切り替えはヘッダーの中、スマホの切り替えはスマホのメニューの中にある', () => {
    const html = read(out, 'about/index.html');
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    expect(header).toContain('data-lang-switch="desktop"');
    const mobile = html.slice(html.indexOf('id="mobile-menu"'), html.indexOf('<main'));
    expect(mobile).toContain('data-lang-switch="mobile"');
  });

  test('T-5 Works の見本サイト（mock）には切り替えを出さない', () => {
    const mocks = htmlPages(out).filter((r) => r.startsWith('works/mock/'));
    expect(mocks.length).toBeGreaterThan(0);
    expect(mocks.filter((r) => read(out, r).includes('data-lang-switch'))).toEqual([]);
  });
});

// ───────────── 段2：英語ページ12枚（あらすじ T-1・T-2 英語側・T-3・T-5 英語側・T-11） ─────────────

const enHtml = (p) => read(out, relOf(p));

describe('T-1 英語ページ12枚が組み立てられる（段2）', () => {
  test('T-1 dist/en/ のページは仕様書 §2 の12枚ちょうど（欠けも余りも無い）', () => {
    const got = listFiles(out)
      .filter((r) => r.startsWith('en/') && r.endsWith('index.html'))
      .map(pathOf)
      .sort();
    expect(got).toEqual([...EN_PAGES].sort());
  });

  test('T-1 商品1つずつの英語ページは作られない（仕様書 §9 ①）', () => {
    for (const p of EN_MUST_NOT_EXIST) expect(fs.existsSync(path.join(out, relOf(p))), p).toBe(false);
  });

  test.each(EN_PAGES)('T-1 %s：<html lang="en">・h1 がちょうど1つ・本文に英字が一定数', (p) => {
    const html = enHtml(p);
    expect(html).toMatch(/<html lang="en"[\s>]/);
    expect(countOf(html, '<h1')).toBe(1);
    const letters = (mainText(html).match(/[A-Za-z]/g) ?? []).length;
    expect(letters).toBeGreaterThanOrEqual(EN_MIN_LETTERS_IN_MAIN);
  });
});

describe('T-2 hreflang（英語側・段2）', () => {
  test.each(PAIRS.map(([ja, en]) => [en, ja]))('T-2 %s：ja／en／x-default の3本ちょうど・canonical は自分・og:locale は en_US', (en, ja) => {
    const html = enHtml(en);
    const head = html.slice(0, html.indexOf('</head>'));
    const links = head.match(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g) ?? [];
    expect(links).toEqual([
      `<link rel="alternate" hreflang="ja" href="${SITE}${ja}">`,
      `<link rel="alternate" hreflang="en" href="${SITE}${en}">`,
      `<link rel="alternate" hreflang="x-default" href="${SITE}${ja}">`,
    ]);
    expect(head).toContain(`<link rel="canonical" href="${SITE}${en}">`);
    expect(countOf(head, '<meta property="og:locale" content="en_US">')).toBe(1);
    expect(countOf(head, '<meta property="og:locale" content="ja_JP">')).toBe(0);
    expect(countOf(head, '<meta property="og:locale:alternate" content="ja_JP">')).toBe(1);
  });
});

describe('T-3 英語ページに日本語が混じらない（段2）', () => {
  test('T-3 許可リストは手書き・1語ずつ理由と場所つき・上限の目安以内（超えたら園主に見せる）', () => {
    expect(JA_ALLOWED_WORDS.length).toBeLessThanOrEqual(JA_ALLOWED_MAX);
    for (const a of JA_ALLOWED_WORDS) {
      expect(a.why?.length ?? 0, a.word).toBeGreaterThan(0);
      expect(['page', 'ld+json']).toContain(a.where);
      expect(a.word).toMatch(/[ぁ-ヿ一-鿿]/);
      expect(a.word).not.toBe('日本語'); // 切り替えのラベルは、切り替えの要素の中だけ道具の側で許す
    }
  });

  test.each(EN_PAGES)('T-3 %s：許可した固有名詞のほかに日本語の文字が0件', (p) => {
    const found = japaneseFindings(enHtml(p), JA_ALLOWED_WORDS);
    expect(found.map((f) => `[${f.where}]「${f.text}」…${f.context}…`)).toEqual([]);
  });

  describe('T-3 陽性の確かめ：英語ページの写しに日本語を混ぜると、混ぜた語がその場所で見つかる（検査の空振り防止）', () => {
    let html;
    beforeAll(() => {
      html = enHtml('/en/about/');
    });
    const found = (h) => japaneseFindings(h, JA_ALLOWED_WORDS);
    const W = '農園';
    // [名前, 混ぜ方, 見つかるはずの語, 場所]
    const hits = [
      ['本文', (h) => h.replace('</main>', `<p>${W}</p></main>`), W, 'page'],
      ['画像の alt', (h) => h.replace('</main>', `<img alt="${W}" src="/x.jpg"></main>`), W, 'page'],
      ['ボタンの読み上げ文（aria-label）', (h) => h.replace('</main>', `<button aria-label="${W}"></button></main>`), W, 'page'],
      ['入力欄の placeholder', (h) => h.replace('</main>', `<input placeholder="${W}"></main>`), W, 'page'],
      ['<title>', (h) => h.replace('<title>', `<title>${W} `), W, 'page'],
      ['検索結果の説明（meta description）', (h) => h.replace('<meta name="description" content="', `<meta name="description" content="${W} `), W, 'page'],
      ['構造化データ', (h) => h.replace('</head>', `<script type="application/ld+json">{"name":"${W}"}</script></head>`), W, 'ld+json'],
      ['切り替えの外の「日本語」', (h) => h.replace('</main>', '<p>日本語</p></main>'), '日本語', 'page'],
      ['長音だけ', (h) => h.replace('</main>', '<p>Flower ー</p></main>'), 'ー', 'page'],
      ['全角の句点', (h) => h.replace('</main>', '<p>Thanks。</p></main>'), '。', 'page'],
      ['全角の円記号', (h) => h.replace('</main>', '<p>￥1,300</p></main>'), '￥', 'page'],
      ['米印', (h) => h.replace('</main>', '<p>※ Note</p></main>'), '※', 'page'],
      ['許可した屋号を許可の場所の外（本文）に出す', (h) => h.replace('</main>', '<p>ファームエオリカ</p></main>'), 'ファームエオリカ', 'page'],
    ];
    test.each(hits)('T-3 %s に混ぜると見つかる', (_, inject, word, where) => {
      const before = found(html).filter((f) => f.text === word && f.where === where).length;
      const after = found(inject(html)).filter((f) => f.text === word && f.where === where).length;
      expect(after).toBe(before + 1);
    });
    // 見ない範囲（§4.2：HTML コメントと JS の本体）と、数えない文字（¥ U+00A5・英語の記号）
    const misses = [
      ['HTML コメント', (h) => h.replace('</main>', `<!-- ${W} --></main>`)],
      ['構造化データ以外の <script>', (h) => h.replace('</main>', `<script>const a = "${W}";</script></main>`)],
      ['値段の ¥（U+00A5）と英語の記号', (h) => h.replace('</main>', '<p>¥1,300 — “Loss Flower” … © →</p></main>')],
    ];
    test.each(misses)('T-3 %s は数えない', (_, inject) => {
      expect(found(inject(html)).length).toBe(found(html).length);
    });
  });
});

// 英語ページの中のリンクの問題（/en/ の下でも「(Japanese)」付きでもない日本語のページへのリンク・行き先が無いリンク）
function linkProblems(html, pagePath) {
  const bad = [];
  let internal = 0;
  for (const a of anchorsOf(html)) {
    const p = internalPathOf(a.href, pagePath);
    if (p == null) continue;
    internal++;
    const hit = resolveInDist(out, p);
    if (!hit) {
      bad.push(`行き先が無い: ${a.href}（${a.text}）`);
      continue;
    }
    const underEn = p === '/en' || p.startsWith('/en/');
    if (hit.kind === 'page' && !underEn && !a.text.includes(JAPANESE_MARK)) bad.push(`日本語のページへ印なし: ${a.href}（${a.text}）`);
  }
  return { bad, internal };
}

describe('T-5 英語ページの切り替えとリンク（段2）', () => {
  test.each(EN_PAGES)('T-5 %s の「日本語」は日本語の相手へ（パソコン・スマホとも）。「English」は押せない', (en) => {
    const html = enHtml(en);
    const ja = japaneseOfEn(en);
    for (const k of ['desktop', 'mobile']) expect(countOf(html, SWITCHERS_EN[k](ja)), k).toBe(1);
    expect(countOf(html, 'data-lang-switch=')).toBe(2);
    expect(resolveInDist(out, ja)?.kind).toBe('page');
  });

  test.each(EN_PAGES)('T-5 %s の中のリンクは /en/ の下か「(Japanese)」付きで、行き先が組み立て結果に在る', (en) => {
    const { bad, internal } = linkProblems(enHtml(en), en);
    expect(internal).toBeGreaterThan(0); // リンクを1本も拾えないまま緑にしない
    expect(bad).toEqual([]);
  });

  test('T-5 陽性の確かめ：印なしの日本語ページへのリンク・無い行き先を拾い、印つき・/en/ の下・外のサイトは拾わない', () => {
    const html = enHtml('/en/about/');
    const base = linkProblems(html, '/en/about/').bad.length;
    const add = (s) => linkProblems(html.replace('</main>', `${s}</main>`), '/en/about/').bad;
    expect(add('<a href="/about/">About the farm</a>').length).toBe(base + 1);
    expect(add('<a href="/about/">About the farm</a>').at(-1)).toContain('日本語のページへ印なし: /about/');
    expect(add('<a href="https://farmeolica.com/privacy/">Privacy</a>').at(-1)).toContain('日本語のページへ印なし');
    expect(add('<a href="/en/no-such-page/">x</a>').at(-1)).toContain('行き先が無い: /en/no-such-page/');
    expect(add(`<a href="/privacy/">Privacy Policy ${JAPANESE_MARK}</a>`).length).toBe(base);
    expect(add('<a href="/en/faq/">FAQ</a>').length).toBe(base);
    expect(add('<a href="https://www.instagram.com/farm_eolica/">Instagram</a>').length).toBe(base);
  });
});

describe('T-11 「お届けは日本国内のみ」（段2）', () => {
  test.each(DOMESTIC_ONLY_PAGES)('T-11 %s に国内のみの文がある', (p) => {
    expect(readableText(enHtml(p)).body).toContain(DOMESTIC_ONLY);
  });

  test.each(EN_PAGES)('T-11 %s に海外発送を約束するように読める語が無い', (p) => {
    const { body, attrs, ld } = readableText(enHtml(p));
    const re = new RegExp(OVERSEAS_PROMISE.source, 'gi');
    const hits = [body, ...attrs, ...ld].flatMap((t) => [...t.matchAll(re)].map((m) => m[0]));
    expect(hits).toEqual([]);
  });

  test('T-11 陽性の確かめ：海外発送の語を拾い、国内のみの文は拾わない', () => {
    for (const s of ['We ship worldwide.', 'International shipping is available.', 'We can ship overseas.', 'Orders from abroad are welcome.', 'We deliver globally.']) {
      expect(OVERSEAS_PROMISE.test(s), s).toBe(true);
    }
    expect(OVERSEAS_PROMISE.test(DOMESTIC_ONLY)).toBe(false);
  });
});

// ───────────────────────────────────────────────────────────────
// 段3-A：商品の英語名と、英語の種類ページの商品の並び（T-6 組み立て側・T-13）
//   日本語側の期待は段0の写し（BASE_DIR）の種類ページから取る。手で読んだ値は商品ファイル・JSON を開いて読んだもの
// ───────────────────────────────────────────────────────────────
const CATEGORIES = ['bouquet', 'imperfect', 'dry-flower', 'market', 'loss-flower'];
const jaProductsPage = (c) => read(BASE_V2_DIR, `products/${c}/index.html`);
const enProductsPage = (c) => read(out, `en/products/${c}/index.html`);

describe('段3-A T-6 辞書に無い商品（組み立て側）', () => {
  test('T-6 本物のビルドの出力に「英語名が無い商品」の警告が0件（24件すべて辞書にある）', () => {
    expect(buildResult.status).toBe(0);
    expect(buildResult.output).not.toContain('[en] 英語名が無い商品');
    expect(buildResult.output).not.toContain('[en] 英語の単位が無い');
    expect(buildResult.output).not.toMatch(/\[en\] 英語の(数の目安|箱の大きさ|文が無い|年月)/);
  });
});

describe('段3-A T-13 英語の種類ページの値段・販売状態が日本語と一致', () => {
  test('T-13 日本語の写しから商品を取り出せる：区画の合計24件（棚＋これから＋これまで）・これから3件（花束）・販売中0件', () => {
    const all = CATEGORIES.map((c) => jaAreas(jaProductsPage(c)));
    expect(all.reduce((n, a) => n + countProducts(a), 0)).toBe(24); // 空振りで緑にしない
    expect(all.reduce((n, a) => n + a.shelf.size, 0)).toBe(0);
    expect(all.reduce((n, a) => n + a.later.size, 0)).toBe(3);
    expect(all.reduce((n, a) => n + a.past.size, 0)).toBe(21);
  });

  test.each(CATEGORIES)('T-13 /en/products/%s/ の棚・これから・これまで・値段の一覧が日本語と同じ商品・同じ値段', (c) => {
    expect(plain(enAreas(enProductsPage(c)))).toEqual(plain(jaAreas(jaProductsPage(c))));
  });

  // 切り替え（日本語版へ）の href="/products/<種類>/" は商品ページではないので数えない。商品ページ＝/products/<種類>/<商品>
  test.each(CATEGORIES)('T-13 /en/products/%s/ に商品ページへのリンク（href="/products/<種類>/<商品>）が0件', (c) => {
    const links = enProductsPage(c).match(/href="\/products\/[^"\/]+\/[^"\/]+/g) ?? [];
    expect(links).toEqual([]);
  });

  test('T-13 陽性の確かめ：取り出し道具は区画・値段・リンクの有無を見分ける', () => {
    const ja = jaAreas(
      '<a class="pc astro-x" href="/products/a/01"><span class="price">¥1,200 <small>／ 本</small></span></a>' +
        '<a class="row" href="/products/a/02"><span class="pr">¥2,300 <small>／ セット</small></span></a>' +
        '<a class="pp" href="/products/a/03"><span>名前</span></a>' +
        '<a class="li" href="/products/a/02"><span class="pr">¥2,300</span></a>' +
        '<a class="pc-next" href="/cultivation">x</a><a class="row" href="/about/">y</a>',
    );
    expect(plain(ja)).toEqual({
      shelf: [['a/01', 1200]],
      later: [['a/02', 2300]],
      past: [['a/03', null]],
      list: [['a/02', 2300]],
    });
    const en = enAreas(
      '<section><div class="pc" data-product="a/01"><div class="pc-img"></div><span class="price">¥1,200 <small>/ stem</small></span></div>' +
        '<div class="row" data-product="a/02"><span class="pr">¥2,301 <small>/ set</small></span></div></section>' +
        '<section><div class="pp" data-product="a/03"><span>Name</span></div></section><p>¥9,999</p>',
    );
    expect(plain(en)).toEqual({ shelf: [['a/01', 1200]], later: [['a/02', 2301]], past: [['a/03', null]], list: [] });
    expect(plain(en)).not.toEqual(plain(ja)); // 1円の違いを拾う
    const re = /href="\/products\/[^"\/]+\/[^"\/]+/g;
    expect('<a href="/products/bouquet/">日本語へ</a>'.match(re)).toBeNull(); // 切り替えのリンクは拾わない
    expect('<a href="/products/bouquet/01_table-flower">x</a>'.match(re)).toHaveLength(1); // 商品ページへのリンクは拾う
  });

  test('T-13 手で読んだ：bouquet/01_table-flower は /en/products/bouquet/ の「これから」に在り ¥2,300 / set', () => {
    const html = enProductsPage('bouquet');
    const a = enAreas(html);
    expect(a.later.get('bouquet/01_table-flower')).toBe(2300);
    expect(textOfProduct(html, 'bouquet/01_table-flower')).toContain('¥2,300 / set');
  });

  test('T-13 手で読んだ：bouquet/02_bouquet-s は同じく「これから」に在り ¥2,200 / bouquet', () => {
    const html = enProductsPage('bouquet');
    expect(enAreas(html).later.get('bouquet/02_bouquet-s')).toBe(2200);
    expect(textOfProduct(html, 'bouquet/02_bouquet-s')).toContain('¥2,200 / bouquet');
  });

  test('T-13 手で読んだ：market/06_202607-spray-mum は /en/products/market/ の「これまで」に在り、値段なし・英語名に spray chrysanthemum', () => {
    const html = enProductsPage('market');
    const a = enAreas(html);
    expect(a.past.has('market/06_202607-spray-mum')).toBe(true);
    expect(a.past.get('market/06_202607-spray-mum')).toBeNull();
    expect(textOfProduct(html, 'market/06_202607-spray-mum')).toMatch(/spray chrysanthemum/i);
  });

  test('T-13 トップ（/en/）と商品一覧（/en/products/）：日本語に「いま買える花」の棚が無い（販売中0件）なら、英語にも棚が無い', () => {
    for (const [jaRel, enRel] of [['index.html', 'en/index.html'], ['products/index.html', 'en/products/index.html']]) {
      const ja = read(BASE_V2_DIR, jaRel);
      expect(ja.length).toBeGreaterThan(1000);
      expect(jaAreas(ja).shelf.size, `${jaRel} に棚がある`).toBe(0);
      expect(enAreas(read(out, enRel)).shelf.size, `${enRel} に棚がある`).toBe(0);
    }
  });

  test('T-13 ロスフラワーの表：数の目安（About 40／80／160 blooms）と値段（¥1,300／¥2,000／¥3,200）・表頭・箱の大きさ', () => {
    const t = stripTags(enProductsPage('loss-flower'));
    for (const s of ['About 40 blooms', 'About 80 blooms', 'About 160 blooms', '¥1,300', '¥2,000', '¥3,200']) expect(t, s).toContain(s);
    for (const s of ['Size', 'Approx. quantity', 'Price (tax incl.)', 'Small box (size 60)', 'Medium box (size 80)', 'Large box (size 100)']) expect(t, s).toContain(s);
  });
});

// ───────────── 段3-B：英語のお問い合わせ（組み立て側。受け口と部品の単体は contact.test.mjs） ─────────────
describe('段3-B 英語のお問い合わせフォーム（組み立て）', () => {
  const formOf = () => {
    const html = enHtml('/en/contact/');
    const a = html.indexOf('<form');
    return a < 0 ? '' : html.slice(a, html.indexOf('</form>', a));
  };

  test('T-7 ① /en/contact/ の種類の選択肢（空の案内の行を除く）が手書きの4つと並びまで一致（この4つが受け口に弾かれないことは contact.test.mjs ①）', () => {
    const form = formOf();
    expect(form.length, '/en/contact/ にフォームが無い').toBeGreaterThan(0);
    const values = [...form.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]).filter((v) => v !== '');
    expect(values).toEqual(['visit', 'media-research', 'purchase-domestic', 'other']);
  });

  test('T-7 /en/contact/ のフォームの入力欄は 名前・メール・種類・本文（＋隠しの欄）だけで、見積もり・希望商品・希望日は無い', () => {
    const names = [...formOf().matchAll(/\bname="([^"]+)"/g)].map((m) => m[1]);
    for (const n of ['name', 'email', 'inquiryType', 'message']) expect(names, n).toContain(n);
    for (const n of ['productInfo', 'desiredDate']) expect(names, n).not.toContain(n);
  });
});
