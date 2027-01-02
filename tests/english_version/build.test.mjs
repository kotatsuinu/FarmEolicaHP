// 英語版 段1：本物の組み立てを1回回して、日本語ページを確かめる（T-4・T-2 日本語側・T-5 日本語側）。遅い・重い層。
//   流し方: npm run test:build（vitest の en-build 層）
// ・写し（段0）はリポジトリの外：D:\GitHub\_hp_en_baseline\ja_before（HP_EN_BASELINE で差し替え可）
//   写しと同じフォルダ（このリポジトリ）で組み立てる。部品のつなぎ番号が組み立てた場所で変わるため（あらすじ §9）
// ・出荷予報は写しと同じ固定のデータ（forecast_fixed.json）で、FORECAST_PREVIEW=true の形に固定する
// ・写しが無い・空のときは飛ばさず赤（あらすじ §3 空振り防止）
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNode } from '../helpers/run_node.mjs';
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
// 時計と通信を固定する（組み立てた日・その朝の note の最新記事で、日本語ページが変わらないように。写しも同じ固定で取った）
const STILL_WORLD = new URL('../helpers/still_world.mjs', import.meta.url).href;

let work;
let out;
let buildResult;
beforeAll(async () => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-en-build-'));
  out = path.join(work, 'dist');
  const env = { ...process.env, FORECAST_PREVIEW: 'true', FORECAST_DATA_FILE: FORECAST_FIXED };
  delete env.MEMBERSHIP_PUBLISHED;
  env.NODE_OPTIONS = `--import=${STILL_WORLD}`;
  env.NOTE_MAP_DATA_FILE = path.join(work, 'no_such_note_map.json'); // 写しは知識の木の名簿なしで取った
  // vitest が足す設定（NODE_ENV=test など）を引き継ぐと、JS の部品が本番と違う形で組み立てられる。写しを取ったときと同じ素の環境にする
  delete env.NODE_ENV;
  for (const k of Object.keys(env)) if (k.startsWith('VITEST') || k === 'TEST' || k === 'MODE' || k === 'PROD' || k === 'DEV' || k === 'SSR' || k === 'BASE_URL') delete env[k];
  buildResult = await runNode([ASTRO, 'build', '--outDir', out], { cwd: ROOT, env });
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

// 2027-01-02 取り直し（develop 03b2028・出荷予報のページの作り替え）：下の 12/30 の写しとの差が出荷予報のページ・問い合わせフォームの部品・共通の見た目ファイルだけであることを確かめて取った。前の写し＝ja_v2_old_ce88419
// 2026-12-30 取り直し（develop ce88419・デジタル名刺のページの作り替え）：下の 12/25 の写しとの差が名刺ページと共通の見た目ファイルだけであることを確かめて取った。前の写し＝ja_v2_old_10d1070
// 2026-12-25 取り直し（develop 10d1070・仕組みづくりのページに3年間の動画の欄）：下の 12/24 の写しとの差が英語版と無関係の変更だけであることを確かめて取った。前の写し＝ja_v2_old_5a7da56
// 2026-12-24 取り直し（develop 5a7da56・知識の木 段9）：下の 12/1 の写しから後の差が英語版と無関係の変更だけであることを確かめて取った。
//   中身と確かめ方は D:\GitHub\_hp_en_baseline\base_commit_v2.txt。次に取り直すときも、名簿なし・時計と通信の固定（still_world.mjs）で組み立て、llms.txt は日本語の部分だけにする
// 段3から（2026-12-01）：基準は段2の完了後の写し ja_v2（develop bbdd9ac＝abdb277 に GENIAC の紹介ページが足された形を本体のフォルダで同じ素の環境で組み立てたもの）。
//   段1・段2の増分（切り替え・hreflang・og:locale:alternate）は ja_v2 に含まれる。段2の完了時点（3897018）で ja_before と突き合わせて緑、
//   その後に入ったのは英語版と無関係の3ファイル（出荷予報の公開の印・llms.txt の1行・実績の数字）だけ（git diff 3897018..abdb277 で確認）。
//   段3は日本語ページを1文字も変えない＝増分の許しは無し。英語版と無関係の変更が develop に入ったら、同じ確かめをしてから ja_v2 を取り直す
const BASE_V2_DIR = process.env.HP_EN_BASELINE_V2 || path.join(BASE_ROOT, 'ja_v2');
// 名指しで突き合わせから外すページ：別の会話（GENIAC 応募）が12/1に新設し、いまも直している日本語だけのページ。
//   英語版の作業はこのページも、このページが使う部品・データ（src/pages/products/research/geniac-prize-2026.astro・src/data/geniac-prize-2026.ts）も触らない
const OTHER_SESSION_PAGES = new Set(['products/research/geniac-prize-2026/index.html']);
// 段3-C から名指しで外すファイル：サイトマップ（hreflang の行が足される）と llms.txt（英語の節が足される）。
//   この2つは下の「段3-C」の describe（T-9）が、日本語の部分と足された部分の両方を確かめる
const SEARCH_OUTPUT_FILES = ['sitemap-0.xml', 'llms.txt'];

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
      skipFiles: new Set([...OTHER_SESSION_PAGES, ...SEARCH_OUTPUT_FILES]),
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
  test('T-13 日本語の写しから商品を取り出せる：区画の合計26件（棚＋これから＋これまで）・これから3件（花束）・販売中2件（スプレーストックの規格外と市場出荷）', () => {
    const all = CATEGORIES.map((c) => jaAreas(jaProductsPage(c)));
    expect(all.reduce((n, a) => n + countProducts(a), 0)).toBe(26); // 空振りで緑にしない
    expect(all.reduce((n, a) => n + a.shelf.size, 0)).toBe(2);
    expect(all.reduce((n, a) => n + a.later.size, 0)).toBe(3);
    expect(all.reduce((n, a) => n + a.past.size, 0)).toBe(21);
  });

  test.each(CATEGORIES)('T-13 /en/products/%s/ の棚・これから・これまで・値段の一覧が日本語と同じ商品・同じ値段', (c) => {
    expect(plain(enAreas(enProductsPage(c)))).toEqual(plain(jaAreas(jaProductsPage(c))));
  });

  // 切り替え（日本語版へ）の href="/products/<種類>/" は商品ページではないので数えない。商品ページ＝/products/<種類>/<商品>
  // メニューの「Knowledge Tree (Japanese)」は形が同じだが商品ではない。このアドレスちょうどだけを名指しで外す
  const NOT_PRODUCT = 'href="/products/research/knowledge-tree';
  test.each(CATEGORIES)('T-13 /en/products/%s/ に商品ページへのリンク（href="/products/<種類>/<商品>）が0件', (c) => {
    const links = enProductsPage(c).match(/href="\/products\/[^"\/]+\/[^"\/]+/g) ?? [];
    expect(links.filter((l) => l !== NOT_PRODUCT)).toEqual([]);
    expect(links.length).toBe(2); // 知識の木はパソコンとスマホのメニューに1つずつ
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

  // 日本語は同じ花の規格外と市場出荷を1枚の札にまとめ（.pg-link が2本）、英語は1商品ずつ並べる。並ぶ商品が同じかを、欄の中のリンクで比べる
  const jaShelfSlugs = (html) => {
    const h = html.indexOf('>いま買える花</h2>');
    if (h < 0) return [];
    const sec = html.slice(html.lastIndexOf('<section', h), html.indexOf('</section>', h));
    return [...new Set([...sec.matchAll(/href="\/products\/([^"/]+\/[^"/]+)\/?"/g)].map((m) => m[1]))].sort();
  };
  test('T-13 トップ（/en/）と商品一覧（/en/products/）：「いま買える花」に並ぶ商品が日本語と同じ（スプレーストックの規格外と市場出荷の2件）', () => {
    for (const [jaRel, enRel] of [['index.html', 'en/index.html'], ['products/index.html', 'en/products/index.html']]) {
      const ja = jaShelfSlugs(read(BASE_V2_DIR, jaRel));
      expect(ja, jaRel).toEqual(['imperfect/08_202701-spray-stock', 'market/07_202701-spray-stock']); // 写しを手で読んだ
      expect([...enAreas(read(out, enRel)).shelf.keys()].sort(), enRel).toEqual(ja);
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

// ───────────── 段3-C：検索向けの出力（T-9）と仕組みづくりページ（組み立て側） ─────────────
//   サイトマップと llms.txt の日本語の部分の正本は、基準 ja_v2 の同じファイル（11/30 の出荷予報の1行も入っている）
const ldObjects = (html) => {
  const out = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    const j = JSON.parse(m[1]);
    for (const o of Array.isArray(j) ? j : j['@graph'] ?? [j]) out.push(o);
  }
  return out;
};

// サイトマップの <url> を1行ずつ { loc, links:[{hreflang, href}] } にする
const sitemapRows = (xml) =>
  [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
    loc: /<loc>([^<]*)<\/loc>/.exec(m[1])?.[1],
    links: [...m[1].matchAll(/<xhtml:link\s+rel="alternate"\s+hreflang="([^"]*)"\s+href="([^"]*)"\s*\/>/g)].map((l) => ({ hreflang: l[1], href: l[2] })),
  }));
const byLang = (a, b) => a.hreflang.localeCompare(b.hreflang);

describe('段3-C T-9 サイトマップ', () => {
  const rows = () => sitemapRows(read(out, 'sitemap-0.xml'));
  const baseLocs = () =>
    sitemapRows(read(BASE_V2_DIR, 'sitemap-0.xml'))
      .map((r) => r.loc)
      .filter((l) => !l.startsWith(`${SITE}/en/`));

  test('T-9 <loc> の集合が、基準の日本語の行＋英語12本とちょうど同じ（欠けも余りも重なりも無い）', () => {
    const got = rows().map((r) => r.loc);
    const want = [...baseLocs(), ...EN_PAGES.map((en) => `${SITE}${en}`)];
    expect(baseLocs().length).toBeGreaterThan(40); // 基準を読めないまま緑にしない
    expect(new Set(got).size).toBe(got.length);
    expect([...got].sort()).toEqual([...want].sort());
  });

  test.each(PAIRS)('T-9 ペアあり %s ↔ %s：日本語の行・英語の行の両方に hreflang の ja→日本語・en→英語の2本ちょうど', (ja, en) => {
    const want = [
      { hreflang: 'ja', href: `${SITE}${ja}` },
      { hreflang: 'en', href: `${SITE}${en}` },
    ];
    for (const p of [ja, en]) {
      const hit = rows().filter((r) => r.loc === `${SITE}${p}`);
      expect(hit.length, p).toBe(1);
      expect(hit[0].links.slice().sort(byLang), p).toEqual(want.slice().sort(byLang));
    }
  });

  test('T-9 ペア無しの日本語の行（商品1つずつ・Works・出荷予報ほか）に hreflang="en" が無い', () => {
    const pairJa = new Set(PAIRS.map(([ja]) => `${SITE}${ja}`));
    const others = rows().filter((r) => !r.loc.startsWith(`${SITE}/en/`) && !pairJa.has(r.loc));
    expect(others.length).toBe(baseLocs().length - PAIRS.length);
    expect(others.length).toBeGreaterThan(30);
    expect(others.filter((r) => r.links.some((l) => l.hreflang === 'en')).map((r) => r.loc)).toEqual([]);
  });

  test('T-9 陽性の確かめ：読み取り道具は、hreflang のある行・無い行を見分ける', () => {
    const xml =
      '<urlset><url><loc>https://x/a/</loc><xhtml:link rel="alternate" hreflang="ja" href="https://x/a/"/><xhtml:link rel="alternate" hreflang="en" href="https://x/en/a/"/></url>' +
      '<url><loc>https://x/b/</loc></url></urlset>';
    const r = sitemapRows(xml);
    expect(r.map((x) => x.loc)).toEqual(['https://x/a/', 'https://x/b/']);
    expect(r[0].links).toEqual([
      { hreflang: 'ja', href: 'https://x/a/' },
      { hreflang: 'en', href: 'https://x/en/a/' },
    ]);
    expect(r[1].links).toEqual([]);
  });
});

describe('段3-C T-9 llms.txt', () => {
  const cur = () => read(out, 'llms.txt');
  const ja = () => read(BASE_V2_DIR, 'llms.txt').trimEnd();

  test('T-9 日本語の部分は基準の llms.txt と1文字も変わらず先頭にある', () => {
    expect(ja().length).toBeGreaterThan(1000);
    expect(cur().slice(0, ja().length)).toBe(ja());
  });

  test('T-9 その後ろに「## English pages」の節がちょうど1つあり、英語12本の絶対URLが1回ずつ（全体でも1回）', () => {
    const text = cur();
    expect(countOf(text, '## English pages')).toBe(1);
    expect(text.indexOf('## English pages')).toBeGreaterThanOrEqual(ja().length);
    const section = text.slice(text.indexOf('## English pages'));
    const items = section.split('\n').filter((l) => l.startsWith('- ['));
    expect(items.length).toBe(EN_PAGES.length);
    for (const en of EN_PAGES) {
      expect(countOf(text, `](${SITE}${en}):`), en).toBe(1);
      expect(items.filter((l) => l.includes(`](${SITE}${en}): `)).length, en).toBe(1);
    }
    // 英語の節に日本語の文字が無い
    expect(section.match(/[぀-ヿ一-鿿！-｠。、]/g) ?? []).toEqual([]);
  });
});

describe('段3-C T-9 構造化データ', () => {
  const PERSON_ID = 'https://farmeolica.com/about/#person-takuma';

  test('T-9 /en/about/ の Person の @id は日本語と同じ1人（https://farmeolica.com/about/#person-takuma）', () => {
    const people = ldObjects(enHtml('/en/about/')).filter((o) => o['@type'] === 'Person');
    expect(people.length).toBe(1);
    expect(people[0]['@id']).toBe(PERSON_ID);
    expect(people[0].url).toBe('https://farmeolica.com/en/about/'); // url は英語のページのまま
    const jaPeople = ldObjects(read(out, 'about/index.html')).filter((o) => o['@type'] === 'Person');
    expect(jaPeople.map((o) => o['@id'])).toEqual([PERSON_ID]);
  });

  test('T-9 /en/loss-flower/ の Article の著者の @id が同じ1人', () => {
    const articles = ldObjects(enHtml('/en/loss-flower/')).filter((o) => o['@type'] === 'Article');
    expect(articles.length).toBe(1);
    expect(articles[0].author).toEqual({ '@id': PERSON_ID });
  });

  test('T-9 /en/ の LocalBusiness の連絡先（contactPoint）の availableLanguage は ["Japanese","English"]', () => {
    const biz = ldObjects(enHtml('/en/')).filter((o) => [].concat(o['@type']).includes('LocalBusiness'));
    expect(biz.length).toBeGreaterThan(0);
    expect(biz[0].contactPoint.availableLanguage).toEqual(['Japanese', 'English']);
  });
});

describe('段3-C 仕組みづくりページ（/en/products/research/）', () => {
  const MONTH = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dec' };
  const SYSTEM_KEYS = [
    'agri-eolica-system',
    'agri-cultivation-manager',
    'agri-soil-fertilizer',
    'agri-new-crop-selection',
    'agri-planting-timeline',
    'agri-analysis-dashboard',
    'agri-polyculture-board',
    'agri-voice-record',
    'agri-irrigation',
  ];
  const jaPage = () => read(out, 'products/research/index.html');
  const enPage = () => enHtml('/en/products/research/');
  const numbers = (html) => [...html.matchAll(/<dd[^>]*>(\d+)<\/dd>/g)].map((m) => Number(m[1]));
  const attrs = (html, name) => [...html.matchAll(new RegExp(`${name}="([^"]*)"`, 'g'))].map((m) => m[1]);
  const statuses = (html) => [...html.matchAll(/<em class="st[^"]*"[^>]*>([^<]+)<\/em>/g)].map((m) => m[1]);
  const GENIAC_HREF = 'href="/products/research/geniac-prize-2026/"';

  test('3つの数字が日本語の同じ組み立ての3つと一致（0件・空で緑にしない）', () => {
    const ja = numbers(jaPage());
    expect(ja.length).toBe(3);
    expect(ja[0]).toBeGreaterThan(0);
    expect(numbers(enPage())).toEqual(ja);
  });

  test('「○年○月時点」：実績の名簿の lastUpdated から、手書きの月名の表で作った英語の文になる', () => {
    const last = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/works-ledger-status.json'), 'utf8')).lastUpdated;
    const [y, m] = last.split('-');
    expect(MONTH[m], last).toBeTruthy();
    expect(stripTags(enPage())).toContain(`Counted automatically from our system register (as of ${MONTH[m]} ${y}).`);
  });

  test('デモのボタン：data-demo-url の並びが日本語と同じ3件、題は英語、文言は Try the demo', () => {
    const ja = attrs(jaPage(), 'data-demo-url');
    expect(ja.length).toBe(3);
    const html = enPage();
    expect(attrs(html, 'data-demo-url')).toEqual(ja);
    expect(attrs(html, 'data-demo-title')).toEqual(['Growing management system', 'Polyculture board', 'Farm analytics dashboard']);
    expect(countOf(html, 'data-demo-trigger')).toBe(3);
    expect(countOf(html, '>Try the demo</button>')).toBe(3);
  });

  test('デモの窓は英語の部品（DemoModalEn）で、日本語ページは日本語の部品のまま', () => {
    const islands = (html) => [...html.matchAll(/<astro-island[^>]*component-url="([^"]*)"/g)].map((m) => m[1]);
    expect(islands(enPage()).filter((u) => /DemoModalEn\./.test(u)).length).toBe(1);
    expect(islands(enPage()).filter((u) => /DemoModal\./.test(u)).length).toBe(0);
    expect(islands(jaPage()).filter((u) => /DemoModal\./.test(u)).length).toBe(1);
    expect(islands(jaPage()).filter((u) => /DemoModalEn/.test(u)).length).toBe(0);
  });

  test('「営農の仕組み」：data-system の並びが手書きの9件、運用中／開発中の並びが日本語と対応', () => {
    const html = enPage();
    expect(attrs(html, 'data-system')).toEqual(SYSTEM_KEYS);
    const ja = statuses(jaPage());
    expect(ja.length).toBe(9);
    expect(statuses(html)).toEqual(ja.map((s) => ({ 運用中: 'Running', 開発中: 'In development' })[s]));
    // note への案内の数が日本語と同じ（日本語は「noteで読む →」）
    expect(countOf(jaPage(), 'noteで読む →')).toBeGreaterThan(0);
    expect(countOf(html, 'Read on note (Japanese) →')).toBe(countOf(jaPage(), 'noteで読む →'));
  });

  test('組み立ての出力に「英語が無い仕組み」の警告が0件', () => {
    expect(buildResult.output).not.toContain('[en] 英語が無い仕組み');
  });

  test('GENIAC の案内の札：日本語と同じ位置（3つの数字の前）・行き先は日本語のページ・リンクの文字に (Japanese)', () => {
    const html = enPage();
    const a = html.indexOf(GENIAC_HREF);
    expect(a).toBeGreaterThan(0);
    expect(countOf(html, GENIAC_HREF)).toBe(1);
    expect(a).toBeLessThan(html.indexOf('<dl class="stats"'));
    const card = html.slice(a, html.indexOf('</a>', a));
    expect(card).toContain('(Japanese)');
    expect(card).toContain('GENIAC-PRIZE 2026');
    const ja = jaPage();
    expect(ja.indexOf(GENIAC_HREF)).toBeGreaterThan(0);
    expect(ja.indexOf(GENIAC_HREF)).toBeLessThan(ja.indexOf('<dl class="stats"'));
  });
});
