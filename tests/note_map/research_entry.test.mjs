// 知識の木 段8：入口の改修（あらすじ §13 H1〜H9）。研究ページ・英語の研究ページ・メニュー・llms.txt。
// ページは本物の .astro を丸ごと描いて確かめる（部品だけを描くと、ページへのつなぎ忘れが見えない）。
// 期待は名簿の見本・園主が了承した確認ページ・あらすじから手で書く。実装の出力から写さない。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { closeAstro, renderPageWithIslands } from '../shipment_forecast_page/helpers/astro_container.mjs';
import { NAV } from '../../src/config/nav.ts';
import { base } from './helpers/roster.mjs';
import { hex12, mkNewArticle, validated, withEmptyStructure, withWorksKeys, WORKS_KEYS_BY_UNIT } from './helpers/tree_rosters.mjs';
import { attr, hasAttr, readHtml, select, selectOne, text, walk } from './helpers/html_read.mjs';
import { cleanupTmp, mkTmp } from './helpers/tmp.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const JA = '/src/pages/products/research.astro';
const EN = '/src/pages/en/products/research.astro';
const TREE = '/products/research/knowledge-tree/';
const squash = (n) => text(n).replace(/\s+/g, ' ').trim();

let TMP;
let seq = 0;
// 名簿のあり・なしは、本番と同じ入口（環境変数の名簿の位置）で切り替える
async function renderWith(page, roster) {
  const file = path.join(TMP, `r${seq++}.json`);
  if (roster !== null) await fs.writeFile(file, typeof roster === 'string' ? roster : JSON.stringify(roster));
  const prev = process.env.NOTE_MAP_DATA_FILE;
  process.env.NOTE_MAP_DATA_FILE = file; // null のときは無いファイルを指す
  try {
    const url = page === EN ? 'https://farmeolica.com/en/products/research/' : 'https://farmeolica.com/products/research/';
    const html = await renderPageWithIslands(page, url);
    return { html, doc: readHtml(html) };
  } finally {
    if (prev === undefined) delete process.env.NOTE_MAP_DATA_FILE;
    else process.env.NOTE_MAP_DATA_FILE = prev;
  }
}
const sectionOf = (r, h2) => select(r.doc, 'section').find((s) => select(s, 'h2').some((h) => squash(h) === h2)) ?? null;
const agriRow = (r, title) =>
  select(sectionOf(r, '営農の仕組み'), 'details').find((d) => squash(selectOne(d, 'summary')).startsWith(title)) ?? null;
const linkOf = (row) => {
  const as = select(row, '.ir-body a');
  expect(as.length).toBeLessThanOrEqual(1);
  const a = as[0];
  return a ? { label: squash(a), href: attr(a, 'href'), target: attr(a, 'target'), rel: attr(a, 'rel') } : null;
};

let on; // 35本の名簿（取り組みと仕組みの対応は正本 structure.json と同じ表）
let off; // 名簿なし
let enOn;
let enOff;
let ledger;
beforeAll(async () => {
  TMP = await mkTmp('entry');
  on = await renderWith(JA, withWorksKeys(base()));
  off = await renderWith(JA, null);
  enOn = await renderWith(EN, withWorksKeys(base()));
  enOff = await renderWith(EN, null);
  ledger = JSON.parse(await fs.readFile(path.join(ROOT, 'src/data/works-ledger-status.json'), 'utf8')).items;
}, 120000);
afterAll(async () => {
  await closeAstro();
  await cleanupTmp();
});

describe('H1 開発の記録：名簿あり', () => {
  const sec = () => sectionOf(on, '開発の記録');
  const mini = () => selectOne(sec(), `a.ktree-mini[href="${TREE}"]`);
  const svg = () => selectOne(mini(), 'svg');
  const uses = (id) => select(svg(), `use[href="#${id}"]`);

  test('H1 小さな木：花は木の上の32輪（うちこの2週間の新着7輪）・根っこの芋3つ＝35本', () => {
    expect(uses('fl').length).toBe(25);
    expect(uses('fln').length).toBe(7);
    expect(select(svg(), 'ellipse').length).toBe(3);
    expect(squash(mini())).toBe('知識の木 ・ 35本');
  });
  test('H1 小さな木は飾り：読み上げず、中に文字・押す所・動く葉が無い（リンクの中に押す所を入れない）', () => {
    expect(svg()).not.toBeNull();
    expect(attr(svg(), 'aria-hidden')).toBe('true');
    for (const n of walk(svg())) {
      expect(['text', 'title', 'a', 'button', 'script', 'style']).not.toContain(n.tagName);
      expect(hasAttr(n, 'tabindex') || hasAttr(n, 'role')).toBe(false);
      expect((attr(n, 'class') ?? '').split(' ')).not.toContain('wind');
    }
  });
  test('H1 花の絵の部品と色の部品がページに1つずつあり、木からの参照がすべて届く。id の重複が無い', () => {
    const ids = [...walk(on.doc)].map((n) => attr(n, 'id')).filter(Boolean);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
    for (const id of ['fl', 'fln', 'pt']) expect(ids).toContain(id);
    const refs = [...walk(svg())].flatMap((n) => (n.attrs ?? []).flatMap((a) => (a.name === 'href' ? [a.value.replace(/^#/, '')] : [...a.value.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]))));
    expect(refs.length).toBeGreaterThan(32);
    for (const r of refs) expect(ids).toContain(r);
  });
  test('H1 新しく咲いた記事は公開の新しい順に3本（同じ日は識別の順）。題・日付・印つきで note へ', () => {
    const cards = select(sec(), 'ul.fresh > li > a.ac');
    expect(cards.map((a) => attr(a, 'href'))).toEqual([
      'https://note.com/farm_eolica/n/n9b94d881407f',
      'https://note.com/farm_eolica/n/neae4a039c065',
      'https://note.com/farm_eolica/n/n7967814d9d2a',
    ]);
    expect(cards.map((a) => squash(selectOne(a, '.am')))).toEqual(['測る①2026.12.16新着', '②写真の蔵2026.12.16新着有料', '2026.12.15新着']);
    expect(squash(selectOne(cards[2], '.ti'))).toBe('GeminiからClaudeへ、毎日のAIの仕事を付け替えた');
    expect(squash(sec())).toContain('新しく咲いた記事');
  });
  test('H1 「知識の木を見る →」は木のページへ、同じ画面で移る（小さな木も同じ）', () => {
    const toTree = select(sec(), `a[href="${TREE}"]`);
    expect(toTree.map(squash)).toEqual(['知識の木 ・ 35本', '知識の木を見る →']);
    for (const a of toTree) expect(hasAttr(a, 'target')).toBe(false);
  });
  test('H1 マガジン2行が無い・案内文は確認ページの文・この欄にスクリプトが無い', () => {
    expect(select(sec(), '.nrow').length).toBe(0);
    expect(select(sec(), 'a[href^="https://note.com/farm_eolica/m/"]').length).toBe(0);
    expect(squash(selectOne(sec(), 'p.lead'))).toBe('開発の裏話や技術的な詳細は note に書いています。読みたい話題を、知識の木から探せます。');
    expect(select(sec(), 'script').length).toBe(0);
  });
  test('H1 置き場所が付く前の記事：新着の先頭に印なしで出て、木の本数は35のまま', async () => {
    const r = base();
    r.articles.push(mkNewArticle(hex12(0xb001), '2026-12-17', { title: '置き場所を待つ記事' }));
    const s = sectionOf(await renderWith(JA, validated(r)), '開発の記録');
    const first = selectOne(s, 'ul.fresh > li > a.ac');
    expect(squash(selectOne(first, '.ti'))).toBe('置き場所を待つ記事');
    expect(squash(selectOne(first, '.am'))).toBe('2026.12.17新着');
    expect(select(s, 'ul.fresh > li').length).toBe(3);
    expect(squash(selectOne(s, 'a.ktree-mini'))).toBe('知識の木 ・ 35本');
  });
  test('H1 金額・原稿の番号・埋め込みの名簿が研究ページに出ない', () => {
    expect(on.html).toContain('ktree-mini'); // 出る側（空の欄で緑にしない）
    expect(selectOne(on.doc, '#ktree-data')).toBeNull();
    expect(on.html).not.toMatch(/"price"|articleId/);
  });
});

describe('H2 開発の記録：名簿なし（直す前と1文字も同じ）', () => {
  // 直す前のコード（6c35775）の組み立て結果から写した欄。部品のつなぎ番号（8文字）は組み立てる場所で変わるので C とだけ書く
  const BEFORE =
    '<section class="sec inner" C> <h2 C>開発の記録</h2> <p class="lead" C>開発の裏話や技術的な詳細は note で連載しています。</p> <div class="notes" C> ' +
    '<a class="nrow" href="https://note.com/farm_eolica/m/mbcb8d61660c8" target="_blank" rel="noopener noreferrer" C> <span C><b C>農業DX実践シリーズ</b><small C>IoT・データ活用で農業を進化させる取り組みの記録。</small></span> <i aria-hidden="true" C>→</i> </a>' +
    '<a class="nrow" href="https://note.com/farm_eolica/m/m55c7e4d169fb" target="_blank" rel="noopener noreferrer" C> <span C><b C>農家通信（風の花だより）</b><small C>農園の日々や季節の話題をお届けする農家通信です。</small></span> <i aria-hidden="true" C>→</i> </a>' +
    ' </div> </section>';
  // 開発用の描き方だけが足す印（部品の場所）を外し、つなぎ番号を C に置き換える。外すのはこの2つだけ
  const sectionHtml = (html) => {
    const i = html.indexOf('>開発の記録</h2>');
    const raw = html.slice(html.lastIndexOf('<section', i), html.indexOf('</section>', i) + '</section>'.length);
    const cids = new Set(raw.match(/data-astro-cid-[a-z0-9]{8}/g));
    expect(cids.size).toBe(1);
    return raw.replace(/ data-astro-source-(?:file|loc)="[^"]*"/g, '').replace(/data-astro-cid-[a-z0-9]{8}/g, 'C');
  };
  test('H2 欄の HTML が直す前と同じ', () => {
    expect(sectionHtml(off.html)).toBe(BEFORE);
  });
  test('H2 木の部品・木の見た目の指定が1つも混ざらない（名簿ありでは混ざる）', () => {
    expect(on.html).toContain('ktree-mini');
    expect(off.html).not.toContain('ktree');
    expect(off.html).not.toContain('知識の木で読む');
  });
  test('H2 壊れた名簿は「名簿なし」扱いにせず、組み立てを落とす', async () => {
    await expect(renderWith(JA, '{"schemaVersion":1')).rejects.toThrow(/note_map/);
  });
});

describe('H3・H4 営農の仕組みのリンク', () => {
  const MAPPED = [
    ['ハウス環境制御システム（Eolica System）', 'eolica-system'],
    ['栽培管理アプリ（Cultivation Manager）', 'cms-app'],
    ['音声入力→栽培記録 自動登録', 'hitorigoto'],
  ];
  test.each(MAPPED)('H3 %s → 知識の木の #unit-%s（同じ画面）。その場所が木のページに在る名前', (title, unit) => {
    expect(linkOf(agriRow(on, title))).toEqual({ label: '知識の木で読む →', href: `${TREE}#unit-${unit}`, target: null, rel: null });
    expect(base().units.map((u) => u.id)).toContain(unit);
  });
  test('H3 木へ向くのは対応のある3行だけ', () => {
    const rows = select(sectionOf(on, '営農の仕組み'), 'details');
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.filter((d) => text(d).includes('知識の木で読む')).length).toBe(3);
  });
  test('H3 対応の無い行（灌水）は今までどおり note の記事へ別の画面で', () => {
    const href = ledger['agri-irrigation'].noteUrls[0];
    expect(href).toMatch(/^https:\/\/note\.com\/farm_eolica\/n\//);
    expect(linkOf(agriRow(on, '灌水自動制御システム'))).toEqual({ label: 'noteで読む →', href, target: '_blank', rel: 'noopener noreferrer' });
  });
  test('H3 名簿が無いときは全行が今のまま（記事のある行は最初の記事へ・無い行はリンクなし）', () => {
    const rows = {
      'agri-eolica-system': 'ハウス環境制御システム（Eolica System）',
      'agri-cultivation-manager': '栽培管理アプリ（Cultivation Manager）',
      'agri-voice-record': '音声入力→栽培記録 自動登録',
      'agri-irrigation': '灌水自動制御システム',
      'agri-soil-fertilizer': '土壌分析・施肥設計エンジン',
    };
    for (const [key, title] of Object.entries(rows)) {
      const href = ledger[key].noteUrls[0];
      expect(linkOf(agriRow(off, title)), key).toEqual(href ? { label: 'noteで読む →', href, target: '_blank', rel: 'noopener noreferrer' } : null);
    }
  });
  test('H3 記事0件の取り組みへは向けない（木に無い場所へのリンクを作らない）', async () => {
    const r = withWorksKeys(withEmptyStructure(), { ...WORKS_KEYS_BY_UNIT, 'empty-unit': ['agri-irrigation'] });
    expect(linkOf(agriRow(await renderWith(JA, r), '灌水自動制御システム')).label).toBe('noteで読む →');
  });
  test('H3 実績データに記事が無い行でも、木に取り組みがあれば木へ向く', async () => {
    expect(ledger['agri-soil-fertilizer'].noteUrls).toEqual([]);
    const r = withWorksKeys(base(), { minutes: ['agri-soil-fertilizer'] });
    expect(linkOf(agriRow(await renderWith(JA, r), '土壌分析・施肥設計エンジン'))?.href).toBe(`${TREE}#unit-minutes`);
  });
});

describe('H6・H7 メニュー', () => {
  test('H6 PRODUCTS の下の並び：「農園の仕組みづくり」の直後（いちばん下）に「知識の木」', () => {
    expect(NAV.products.children.map((c) => c.label.ja)).toEqual([
      '商品紹介', '花束・テーブルフラワー', '市場出荷品', '規格外', 'ロスフラワー', 'ドライフラワー', '農園の仕組みづくり', '知識の木',
    ]);
    expect(NAV.products.children.at(-1)).toEqual({
      href: { ja: '/products/research/knowledge-tree', en: '/products/research/knowledge-tree' },
      label: { ja: '知識の木', en: 'Knowledge Tree (Japanese)' },
    });
  });
  test('H6 一段目は6つのまま', () => {
    expect(Object.values(NAV).filter((v) => 'label' in v).map((v) => v.label)).toEqual(['SHIPMENT', 'PRODUCTS', 'ABOUT', 'KASHINFU', 'FAQ', 'CONTACT']);
  });
  test('H6・H7 パソコンとスマホのメニューに1つずつ出る。名簿のあり・なし、日本語・英語のどれでも', () => {
    for (const [r, label] of [[on, '知識の木'], [off, '知識の木'], [enOn, 'Knowledge Tree (Japanese)'], [enOff, 'Knowledge Tree (Japanese)']]) {
      expect(select(r.doc, 'a[href="/products/research/knowledge-tree"]').map(squash)).toEqual([label, label]);
    }
  });
});

describe('H8 英語の研究ページ', () => {
  test('H8 名簿のあり・なしで1文字も変わらず、木の部品が無い', () => {
    expect(enOn.html.length).toBeGreaterThan(10000);
    expect(enOn.html).toBe(enOff.html);
    expect(enOn.html).not.toContain('ktree');
  });
});

describe('H9 llms.txt', () => {
  test('H9 「主要ページ」に知識の木の1行', async () => {
    const lines = (await fs.readFile(path.join(ROOT, 'public/llms.txt'), 'utf8')).split(/\r?\n/);
    const hit = lines.filter((l) => l.includes('knowledge-tree'));
    expect(hit.length).toBe(1);
    expect(hit[0]).toMatch(/^- \[知識の木\]\(https:\/\/farmeolica\.com\/products\/research\/knowledge-tree\/\): .+/);
    const i = lines.indexOf(hit[0]);
    expect(lines.slice(0, i).filter((l) => l.startsWith('## ')).at(-1)).toBe('## 主要ページ');
  });
});

describe('E-見た目 小さな木の色は知識の木のページと同じ・押す所の高さ', () => {
  // 研究ページの欄の見た目は、欄と一緒に出る <style> に入っている（名簿が無いときは出ない）
  const entryCss = () => select(sectionOf(on, '開発の記録'), 'style').map(text).join('\n');
  const pick = (css, scope, cls) => {
    const out = {};
    postcss.parse(css).walkRules((r) => {
      if (r.selectors.includes(`${scope} ${cls}`)) r.walkDecls(/^(fill|stroke|opacity)$/, (d) => (out[d.prop] = d.value.trim().toLowerCase().replace(/^0\./, '.')));
    });
    return out;
  };
  test('E-見た目 幹・根・茎・葉・草の塗りと線の色が、木のページの CSS と同じ', async () => {
    const page = await fs.readFile(path.join(ROOT, 'src/styles/knowledge-tree.css'), 'utf8');
    const vars = Object.fromEntries([...page.matchAll(/--([a-z0-9]+)\s*:\s*(#[0-9a-fA-F]{3,6})/g)].map((m) => [m[1], m[2].toLowerCase()]));
    const solve = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/var\(--([a-z0-9]+)\)/, (_, n) => vars[n])]));
    for (const cls of ['.trunk', '.bgh', '.rootp', '.stm', '.ped', '.lf.a', '.lf.b', '.tuft']) {
      const want = solve(pick(page, '.ktree', cls));
      expect(Object.keys(want).length, cls).toBeGreaterThan(0);
      expect(pick(entryCss(), '.ktree-entry', cls), cls).toEqual(want);
    }
  });
  test('E-見た目 ボタンと記事の札は高さ44px以上', () => {
    const minH = {};
    postcss.parse(entryCss()).walkDecls('min-height', (d) => (minH[d.parent.selector] = parseFloat(d.value)));
    expect(minH['.ktree-entry .go']).toBeGreaterThanOrEqual(44);
    expect(minH['.ktree-entry .ac']).toBeGreaterThanOrEqual(44);
  });
});
