// 知識の木 段7：ページの出力（あらすじ §12 P1〜P13・P15〜P17・P19・P20・P23・P24・P11b・P-警告・P14 の HTML 側）
// Astro の開発用サーバを立てるテストはこのファイル1つにまとめる（重いので）。
// 期待は名簿の見本（roster_first35.json）を手で数えた値と、記録 ⓪「HTML の約束」から。実装の出力から写さない。
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { closeAstro, renderComponent, renderPage } from '../shipment_forecast_page/helpers/astro_container.mjs';
import { FIXTURE_PATH, ID, base } from './helpers/roster.mjs';
import { hex12, mkArticle, mkNewArticle, validated, withEmptyStructure, withExtra } from './helpers/tree_rosters.mjs';
import { attr, attrNames, hasAttr, readHtml, select, selectOne, text, walk } from './helpers/html_read.mjs';
import { embeddedRoster, pageProblems } from './helpers/page_checks.mjs';
import { cleanupTmp, mkTmp } from './helpers/tmp.mjs';
import { tzTest } from './helpers/tz.mjs';

const COMP = '/src/components/note-map/KnowledgeTree.astro';
const PAGE = '/src/pages/products/research/knowledge-tree.astro';
const PAGE_URL = 'https://farmeolica.com/products/research/knowledge-tree/';
const NOTE_N = 'https://note.com/farm_eolica/n/';

const RAW_CHARS = new RegExp('[<>&\\u2028\\u2029]');
const clone = (r) => JSON.parse(JSON.stringify(r));
const R35 = () => validated(base());
const IDS35 = R35().articles.map((a) => a.id);
const trim = (n) => text(n).trim();
const squash = (n) => text(n).replace(/\s+/g, ' ').trim();

let PUBLIC; // 画像の置き場（一時フォルダ）
const render = async (roster, publicDir = PUBLIC) => {
  const html = await renderComponent(COMP, { roster, publicDir });
  return { html, doc: readHtml(html) };
};
const panelOf = (r) => selectOne(r.doc, '#ktree-panel');
const cardIn = (root, id) => selectOne(root, `a.ac[data-article="${id}"]`);
const cardsIn = (root) => select(root, 'a.ac');

let main; // 35本の名簿の描画（何度も使う）
beforeAll(async () => {
  PUBLIC = await mkTmp('page_public');
  await fs.mkdir(path.join(PUBLIC, 'images', 'note-map'), { recursive: true });
  await fs.writeFile(path.join(PUBLIC, 'images', 'note-map', `${ID.root1}.webp`), 'webp');
  main = await render(R35());
}, 120000);
afterAll(async () => {
  await closeAstro();
  await cleanupTmp();
});

// 手で数えた値（名簿の見本 roster_first35.json を数えた表）
const BRANCH_ORDER = ['root', 'house', 'voice', 'think', 'base', 'cms', 'photo'];
const BRANCH_COUNT = { root: 3, house: 3, voice: 9, think: 8, base: 6, cms: 4, photo: 2 };
const UNIT_COUNT = {
  'root-three': 3, 'eolica-system': 3, hitorigoto: 3, minutes: 3, temoco: 2, 'local-transcribe': 1,
  'ai-journey': 4, 'ai-stages': 2, 'farm-and-ai': 1, 'effort-measure': 1, 'ai-workers': 2, 'sns-delegate': 2,
  guard: 2, 'cms-app': 4, 'eolica-phonte': 2,
};
const PAID_IDS = [
  'n7b6c72694988', 'n9855ad9f24c9', 'nb4a41910f7fd', 'nc9d77843617b',
  'n3d49bc1f1180', 'nd405add56ac4', 'nba454fddc869', 'neae4a039c065',
];

describe('P0 描けること（以降の「出ない」確かめの「出る」側）', () => {
  test('P0 本体 .ktree#knowledge-tree[data-as-of] と木の土台 #ktree-panel が出る', () => {
    expect(selectOne(main.doc, 'div.ktree#knowledge-tree')).not.toBeNull();
    expect(attr(selectOne(main.doc, '#knowledge-tree'), 'data-as-of')).toBe('2026-12-18');
    expect(panelOf(main)).not.toBeNull();
  });
});

describe('P1 JavaScript なしで全記事の札が HTML に入る', () => {
  test('P1 木の土台の中に note の記事リンクが固有35本（新着の欄は数えない）', () => {
    const links = select(panelOf(main), `a[href^="${NOTE_N}"]`);
    expect(links.length).toBe(35);
    expect(new Set(links.map((a) => attr(a, 'href')))).toEqual(new Set(IDS35.map((id) => NOTE_N + id)));
    expect(new Set(links.map((a) => attr(a, 'data-article')))).toEqual(new Set(IDS35));
  });
  test('P1 枝の区画は根っこ→house→voice→think→base→cms→photo の7つ（id は branch-<枝id>）', () => {
    const sections = select(panelOf(main), 'section.ktree-branch');
    expect(sections.map((s) => attr(s, 'id'))).toEqual(BRANCH_ORDER.map((b) => `branch-${b}`));
  });
  test('P1 枝ごとの札の本数（根っこ3／house3／voice9／think8／base6／cms4／photo2）', () => {
    for (const b of BRANCH_ORDER) {
      const sec = selectOne(panelOf(main), `section#branch-${b}`);
      expect(cardsIn(sec).length, b).toBe(BRANCH_COUNT[b]);
    }
  });
});

describe('P2 枝・取り組みの説明が HTML に入る', () => {
  test('P2 枝（根っこ＋6）の見出し・1行説明・「根っこ／枝」の見出し語', () => {
    const r = R35();
    for (const id of BRANCH_ORDER) {
      const b = r.branches.find((x) => x.id === id);
      const sec = selectOne(panelOf(main), `section#branch-${id}`);
      expect(trim(selectOne(sec, 'header.pt h2')), id).toBe(b.name);
      expect(trim(selectOne(sec, 'header.pt p.ps')), id).toBe(b.line);
      expect(trim(selectOne(sec, 'header.pt p.ey')), id).toBe(id === 'root' ? '根っこ' : '枝');
    }
  });
  test('P2 取り組み15個の見出し（名前＋「記事 N本」）と1行説明', () => {
    const r = R35();
    const secs = select(panelOf(main), 'section.unit');
    expect(secs.length).toBe(15);
    for (const [uid, n] of Object.entries(UNIT_COUNT)) {
      const u = r.units.find((x) => x.id === uid);
      const sec = selectOne(panelOf(main), `section#unit-${uid}`);
      const h3 = squash(selectOne(sec, 'h3'));
      expect(h3.startsWith(u.name), uid).toBe(true);
      expect(h3, uid).toContain(`記事 ${n}本`);
      expect(trim(selectOne(sec, 'p.ul2')), uid).toBe(u.line);
    }
  });
});

describe('P3 続きもの・分かれ目が入れ子の ol', () => {
  const unitOf = (id) => selectOne(panelOf(main), `section#unit-${id}`);
  test('P3 エオリカシステム：入口の li の中の分かれ目「測る」の下に 測る①', () => {
    const entry = selectOne(unitOf('eolica-system'), 'ol.rail > li.nd');
    expect(attr(selectOne(entry, 'a.ac'), 'data-article')).toBe(ID.eolicaEntry);
    const br = select(entry, 'ul.fork > li.br');
    expect(br.length).toBe(1);
    expect(trim(selectOne(br[0], 'span.brn'))).toBe('測る');
    expect(attr(selectOne(br[0], 'ol.rail > li.nd > a.ac'), 'data-article')).toBe(ID.measure1);
    // 開発記（つながりの無い記事）は ul.set の中
    expect(attr(selectOne(unitOf('eolica-system'), 'ul.set > li > a.ac'), 'data-article')).toBe(ID.eolicaDev);
  });
  test('P3 エオリカシステムの続きもの名（p.ser）は「続きもの」＋入口の記事の series', () => {
    const ser = selectOne(unitOf('eolica-system'), 'p.ser');
    expect(trim(ser)).toContain('続きもの');
    expect(trim(selectOne(ser, 'b'))).toBe('エオリカシステムを全部見せる');
  });
  test('P3 栽培管理アプリ：①の分かれ目に ②③④（名前は 栽培の記録／収穫と出荷／作付けの計画・日付順）', () => {
    const head = selectOne(unitOf('cms-app'), 'ol.rail > li.nd');
    expect(attr(selectOne(head, 'a.ac'), 'data-article')).toBe('n2d6405fb21a2');
    const brs = select(head, 'ul.fork > li.br');
    expect(brs.map((b) => trim(selectOne(b, 'span.brn')))).toEqual(['栽培の記録', '収穫と出荷', '作付けの計画']);
    expect(brs.map((b) => attr(selectOne(b, 'ol.rail > li.nd > a.ac'), 'data-article'))).toEqual([
      'nd405add56ac4', 'nba454fddc869', ID.cms4,
    ]);
  });
  test('P3 議事録 ①→②→③ は1本の線（同じ ol の中に li が3つ並ぶ・入れ子の ol も分かれ目も無い）', () => {
    const u = unitOf('minutes');
    const rails = select(u, 'ol.rail');
    expect(rails.length).toBe(1);
    const direct = (rails[0].childNodes ?? []).filter((n) => n.tagName === 'li');
    expect(direct.map((li) => attr(selectOne(li, 'a.ac'), 'data-article'))).toEqual([ID.giji1, ID.giji2, ID.giji3]);
    expect(select(u, 'ul.fork').length).toBe(0);
  });
  test('P3 つながりの無い取り組み（根っこの3本）は ul.set に3本・ol.rail なし', () => {
    const u = unitOf('root-three');
    expect(select(u, 'ul.set > li > a.ac').length).toBe(3);
    expect(select(u, 'ol.rail').length).toBe(0);
  });
});

describe('P4 有料の印（金額は出ない）', () => {
  test('P4 「有料」の印は8個。有料の8本にだけ付く', () => {
    const panel = panelOf(main);
    const pd = select(panel, 'i.pd');
    expect(pd.length).toBe(8);
    expect(pd.every((i) => trim(i) === '有料')).toBe(true);
    for (const id of IDS35) {
      const has = select(cardIn(panel, id), 'i.pd').length;
      expect(has, id).toBe(PAID_IDS.includes(id) ? 1 : 0);
    }
  });
  test('P4 ページに金額・price・「無料」の文字が出ない（出る側＝有料の印8個と同じ出力）', () => {
    expect(select(panelOf(main), 'i.pd').length).toBe(8);
    expect(main.html).not.toMatch(/円/);
    expect(main.html).not.toMatch(/price/);
    expect(trim(panelOf(main))).not.toContain('無料');
  });
  test('P4 埋め込みの名簿にも price が無い（ページのソースにも金額が出ない）', () => {
    const emb = embeddedRoster(main.html);
    expect(emb).not.toBeNull();
    expect(emb.articles.length).toBe(35);
    expect(emb.articles.some((a) => 'price' in a)).toBe(false);
  });
});

describe('P5 新着の印（14日以内）', () => {
  const roster = () =>
    withExtra({
      articles: [
        mkArticle(hex12(0xc01), '2026-12-16', 'base', 'guard'), // 2日前
        mkArticle(hex12(0xc02), '2026-12-04', 'base', 'guard'), // ちょうど14日前
        mkArticle(hex12(0xc03), '2026-12-03', 'base', 'guard'), // 15日前
      ],
    });
  tzTest('P5 12-16 印あり／12-04（14日）印あり／12-03（15日）印なし。土台の印は 7＋2', async () => {
    const r = await render(roster());
    const panel = panelOf(r);
    const nw = (id) => select(cardIn(panel, id), 'i.nw');
    expect(cardIn(panel, hex12(0xc03))).not.toBeNull(); // 出る側
    expect(nw(hex12(0xc01)).length).toBe(1);
    expect(nw(hex12(0xc02)).length).toBe(1);
    expect(nw(hex12(0xc03)).length).toBe(0);
    expect(trim(nw(hex12(0xc01))[0])).toBe('新着');
    // 名簿の見本のうち 12-04 以後は7本（手で数えた）＋追加の2本
    expect(select(panel, 'i.nw').length).toBe(9);
  });
});

describe('P6 画像なしの札', () => {
  test('P6 thumb が全部 null：img 無し・写真なしの札が35・題と日付と有料の印は出る', () => {
    const panel = panelOf(main);
    const ph = select(panel, 'span.at.ph');
    expect(ph.length).toBe(35);
    expect(ph.every((s) => attr(s, 'aria-hidden') === 'true')).toBe(true);
    expect(select(panel, 'img').length).toBe(0);
    const c = cardIn(panel, ID.eolicaEntry);
    expect(trim(selectOne(c, 'span.ti'))).toBe(R35().articles.find((a) => a.id === ID.eolicaEntry).title);
    expect(trim(selectOne(c, 'time'))).toBe('2026.10.20');
    expect(select(cardIn(panel, ID.giji3), 'i.pd').length).toBe(1);
  });
});

describe('P7 画像の実在（有る／無い）', () => {
  const withThumbs = () => {
    const r = base();
    r.articles.find((a) => a.id === ID.root1).thumb = `/images/note-map/${ID.root1}.webp`; // ファイルあり
    r.articles.find((a) => a.id === ID.eolicaEntry).thumb = `/images/note-map/${ID.eolicaEntry}.webp`; // ファイル無し
    return validated(r);
  };
  test('P7 有る＝img に width=480・height=251・loading=lazy・decoding=async・alt=""。無い＝img を出さず写真なし', async () => {
    const r = await render(withThumbs());
    const panel = panelOf(r);
    const imgs = select(panel, 'span.at > img');
    expect(imgs.length).toBe(1);
    const img = imgs[0];
    expect(attr(img, 'src')).toBe(`/images/note-map/${ID.root1}.webp`);
    expect(attr(img, 'width')).toBe('480');
    expect(attr(img, 'height')).toBe('251');
    expect(attr(img, 'loading')).toBe('lazy');
    expect(attr(img, 'decoding')).toBe('async');
    expect(attr(img, 'alt')).toBe('');
    expect(select(cardIn(panel, ID.root1), 'span.ph').length).toBe(0);
    // ファイルの無い記事は写真なし
    expect(select(cardIn(panel, ID.eolicaEntry), 'img').length).toBe(0);
    expect(select(cardIn(panel, ID.eolicaEntry), 'span.at.ph').length).toBe(1);
    expect(select(panel, 'span.at.ph').length).toBe(34);
  });
});

describe('P8 キーボードと読み上げ', () => {
  test('P8 枝を選ぶボタンは根っこ＋6本：button[type=button][aria-expanded=false][aria-controls]・data-branch・本数', () => {
    const nav = selectOne(main.doc, 'nav.ktree-branch-nav[aria-label="枝を選ぶ"]');
    expect(nav).not.toBeNull();
    const btns = select(nav, 'button.ktree-branch-btn');
    expect(btns.map((b) => attr(b, 'data-branch'))).toEqual(BRANCH_ORDER);
    for (const b of btns) {
      const id = attr(b, 'data-branch');
      expect(attr(b, 'type'), id).toBe('button');
      expect(attr(b, 'aria-expanded'), id).toBe('false');
      expect(attr(b, 'aria-controls'), id).toBe(`branch-${id}`);
      expect(selectOne(main.doc, `section#branch-${id}`), id).not.toBeNull(); // 指す先が在る
      expect(trim(b), id).toContain(`${BRANCH_COUNT[id]}本`);
      const ti = attr(b, 'tabindex');
      expect(ti === null || Number(ti) >= 0, id).toBe(true);
    }
  });
  test('P8 木の全体に戻る／前の枝／次の枝の button が3つ（type=button・tabindex が負でない）', () => {
    const btns = select(main.doc, 'div.ktree-controls button');
    expect(btns.length).toBe(3);
    for (const b of btns) {
      expect(attr(b, 'type')).toBe('button');
      const ti = attr(b, 'tabindex');
      expect(ti === null || Number(ti) >= 0).toBe(true);
    }
  });
});

describe('P9 題などは文字として出る（HTML として解釈されない）', () => {
  const A = '<b>x</b>';
  const B = '<script>alert(1)</script>';
  const C = '"><img src=x onerror=1>';
  const evil = () => {
    const r = base();
    const house = r.branches.find((b) => b.id === 'house');
    house.name = `${A}ハウス`;
    house.line = `${B}線`;
    const unit = r.units.find((u) => u.id === 'eolica-system');
    unit.name = `${C}名`;
    unit.line = `${A}行`;
    const entry = r.articles.find((a) => a.id === ID.eolicaEntry);
    entry.title = `${B}題`;
    entry.label = `${C}回`;
    entry.series = `${A}続き`;
    r.articles.find((a) => a.id === ID.measure1).fork = `${B}分`;
    return { r, house, unit, entry };
  };
  test('P9 <script>・<img onerror>・<b> が要素として出ない（埋め込みの名簿も壊れない）', async () => {
    const { r } = evil();
    const out = await render(r);
    expect(panelOf(out)).not.toBeNull();
    expect(pageProblems(out.html)).toEqual([]);
  });
  test('P9 表示される文字は元のまま（出る側）', async () => {
    const { r, house, unit, entry } = evil();
    const out = await render(r);
    const panel = panelOf(out);
    expect(trim(selectOne(panel, 'section#branch-house header.pt h2'))).toBe(house.name);
    expect(trim(selectOne(panel, 'section#branch-house header.pt p.ps'))).toBe(house.line);
    const u = selectOne(panel, 'section#unit-eolica-system');
    expect(squash(selectOne(u, 'h3')).startsWith(unit.name)).toBe(true);
    expect(trim(selectOne(u, 'p.ul2'))).toBe(unit.line);
    const c = cardIn(panel, ID.eolicaEntry);
    expect(trim(selectOne(c, 'span.ti'))).toBe(entry.title);
    expect(trim(selectOne(c, 'b.lb'))).toBe(entry.label);
    expect(trim(selectOne(u, 'p.ser b'))).toBe(entry.series);
    expect(trim(selectOne(u, 'span.brn'))).toBe(`${B}分`);
  });
});

describe('P10 埋め込みの名簿が HTML を壊さない', () => {
  test('P10 題に </script><script>alert(1)</script>・& ・> ・U+2028・U+2029：スクリプトが閉じず、読み戻すと元の題', async () => {
    const r = base();
    const title = '</script><script>alert(1)</script> & >     末尾';
    r.articles.find((a) => a.id === ID.root1).title = title;
    const out = await render(validated(r));
    expect(pageProblems(out.html)).toEqual([]);
    const data = selectOne(out.doc, 'script[id="ktree-data"]');
    expect(data).not.toBeNull();
    expect(attr(data, 'type')).toBe('application/json');
    expect(text(data)).not.toMatch(RAW_CHARS);
    const emb = embeddedRoster(out.html);
    expect(emb.articles.find((a) => a.id === ID.root1).title).toBe(title);
    // ページの文字としても元のまま
    expect(trim(selectOne(cardIn(panelOf(out), ID.root1), 'span.ti'))).toBe(title);
  });
});

describe('P11 note 以外のリンクを描かない（検査をすり抜けた想定・props で直接渡す）', () => {
  const dirty = () => {
    const r = clone(base());
    r.articles.find((a) => a.id === ID.measure1).url = 'javascript:alert(1)';
    r.articles.find((a) => a.id === ID.giji3).url = `https://note.com/other_user/n/${ID.giji3}`;
    r.articles.find((a) => a.id === ID.cms4).url = `https://note.com/farm_eolica_x/n/${ID.cms4}`; // 1文字違いの別の場所
    return r;
  };
  test('P11 3本は木の土台・新着・埋め込みのどこにも出ない。残りの32本は出る', async () => {
    const out = await render(dirty());
    const panel = panelOf(out);
    expect(panel).not.toBeNull();
    const dropped = [ID.measure1, ID.giji3, ID.cms4];
    expect(cardsIn(panel).length).toBe(32);
    for (const id of dropped) {
      expect(out.html.includes(id), id).toBe(false);
      expect(cardIn(out.doc, id), id).toBeNull();
    }
    expect(out.html).not.toContain('javascript:');
    expect(out.html).not.toContain('other_user');
    expect(out.html).not.toContain('farm_eolica_x');
    // 新着の3本は外したあとの名簿の新しい順（12-16 neae／12-15 n7967／12-14 n786182）
    const fresh = select(selectOne(out.doc, '#ktree-fresh'), 'a.ac');
    expect(fresh.map((a) => attr(a, 'data-article'))).toEqual(['neae4a039c065', 'n7967814d9d2a', 'n786182d68776']);
    const emb = embeddedRoster(out.html);
    expect(emb.articles.length).toBe(32);
  });
});

describe('P11b マガジンの札・最新1本の URL も note 以外なら出さない', () => {
  test('P11b 札のURLが note 以外＝札ごと出さない／最新1本のURLが note 以外＝最新1本だけ出さない', async () => {
    const before = await render(clone(base()));
    expect(select(before.doc, '#ktree-others a.oth-mag').length).toBe(5); // 出る側（元は5つ）
    const r = clone(base());
    r.others[0].url = 'https://evil.example/m/x';
    r.others[1].latest.url = 'javascript:alert(2)';
    const out = await render(r);
    const oth = selectOne(out.doc, '#ktree-others');
    expect(select(oth, 'a.oth-mag').length).toBe(4);
    expect(select(oth, 'a.oth-latest').length).toBe(3); // 札0の最新1本は札ごと／札1の最新1本は単独で出ない
    expect(out.html).not.toContain('evil.example');
    expect(out.html).not.toContain('javascript:alert(2)');
    expect(trim(oth)).toContain(r.others[1].name); // 札1そのものは出る
    expect(trim(oth)).not.toContain(r.others[0].name);
  });
});

describe('P12 新しく咲いた記事', () => {
  const roster = () =>
    withExtra({
      articles: [
        mkNewArticle(hex12(0xb02), '2026-12-17'),
        mkNewArticle(hex12(0xb01), '2026-12-17'), // 同じ日
      ],
    });
  tzTest('P12 公開日の新しい順に3本・同日は識別の昇順・new の札も入る。ネット取得をしない', async () => {
    const realFetch = globalThis.fetch;
    let out;
    try {
      globalThis.fetch = () => {
        throw new Error('テスト：ネット取得は禁止');
      };
      out = await render(roster());
    } finally {
      globalThis.fetch = realFetch;
    }
    const fresh = selectOne(out.doc, '#ktree-fresh');
    expect(fresh).not.toBeNull();
    const li = select(fresh, 'ul.fresh > li');
    expect(li.map((x) => attr(selectOne(x, 'a.ac'), 'data-article'))).toEqual([hex12(0xb01), hex12(0xb02), ID.measure1]);
    // 木に入った記事は「枝名 › 取り組み名」。new には無い
    expect(select(li[0], 'span.wh').length).toBe(0);
    expect(select(li[1], 'span.wh').length).toBe(0);
    expect(squash(selectOne(li[2], 'span.wh'))).toBe('ハウスの環境制御 › エオリカシステム');
    // new の札は木の土台に出ない（別の欄だけ）。木の土台の札は placed の35本
    expect(cardsIn(panelOf(out)).length).toBe(35);
    expect(cardIn(panelOf(out), hex12(0xb01))).toBeNull();
  });
});

describe('P13 ほかの読みもの', () => {
  test('P13 5マガジン：札5つ（名前・説明・URL）＋各1本（題・URL・日付）。名簿の順', () => {
    const r = R35();
    const oth = selectOne(main.doc, '#ktree-others');
    const lis = select(oth, 'ul.oth > li');
    expect(lis.length).toBe(5);
    r.others.forEach((o, i) => {
      const mag = selectOne(lis[i], 'a.oth-mag');
      expect(attr(mag, 'href'), o.id).toBe(o.url);
      expect(trim(selectOne(mag, 'span.on'))).toBe(o.name);
      expect(trim(selectOne(mag, 'span.ol'))).toBe(o.line);
      const latest = selectOne(lis[i], 'a.oth-latest');
      expect(attr(latest, 'href')).toBe(o.latest.url);
      expect(trim(selectOne(latest, 'span.oa'))).toBe(o.latest.title);
      expect(attr(selectOne(latest, 'time'), 'datetime')).toBe(o.latest.publishedOn);
      expect(trim(selectOne(latest, 'b'))).toBe('最新');
    });
  });
  test('P13 前回値（fetchedOn が古い）でも出す／latest が null の札は最新1本だけ出さない（props で直接渡す）', async () => {
    const r = clone(base());
    r.others.forEach((o) => (o.fetchedOn = '2026-10-01'));
    const old = await render(r);
    expect(select(selectOne(old.doc, '#ktree-others'), 'a.oth-latest').length).toBe(5);
    r.others[2].latest = null;
    const out = await render(r);
    const lis = select(selectOne(out.doc, '#ktree-others'), 'ul.oth > li');
    expect(lis.length).toBe(5);
    expect(select(lis[2], 'a.oth-mag').length).toBe(1);
    expect(select(lis[2], 'a.oth-latest').length).toBe(0);
    expect(select(lis[1], 'a.oth-latest').length).toBe(1);
  });
});

describe('P14 JavaScript が動かない状態（HTML 側）', () => {
  test('P14 土台・欄・札に hidden / style 属性が無い。hidden はスクリプト用の部品（.ktree-stage）だけ', () => {
    const stage = selectOne(main.doc, 'div.ktree-stage');
    expect(stage).not.toBeNull(); // 出る側
    expect(hasAttr(stage, 'hidden')).toBe(true);
    expect(selectOne(stage, '#ktree-treewrap')).not.toBeNull();
    const safe = [panelOf(main), selectOne(main.doc, '#ktree-fresh'), selectOne(main.doc, '#ktree-others')];
    for (const area of safe) {
      expect(area).not.toBeNull();
      for (const n of walk(area)) {
        if (typeof n.tagName !== 'string') continue;
        expect(attrNames(n).includes('hidden'), n.tagName).toBe(false);
        expect(attrNames(n).includes('style'), n.tagName).toBe(false);
      }
    }
    const inStage = new Set(walk(stage));
    const hiddenEls = [...walk(main.doc)].filter((n) => typeof n.tagName === 'string' && hasAttr(n, 'hidden'));
    expect(hiddenEls.length).toBeGreaterThan(0);
    for (const h of hiddenEls) expect(inStage.has(h)).toBe(true);
    // 凡例・枝ボタン・操作はスクリプト用の部品の中。木の土台はその外
    expect(select(stage, 'div.ktree-legend').length).toBe(1);
    expect(select(stage, 'nav.ktree-branch-nav').length).toBe(1);
    expect(select(stage, 'div.ktree-controls').length).toBe(1);
    expect(select(stage, '#ktree-panel').length).toBe(0);
    expect(select(selectOne(main.doc, '#ktree-hero'), '#ktree-panel').length).toBe(1);
  });
});

describe('P15 名簿が無い・壊れている', () => {
  const withDataFile = async (file, fn) => {
    const prev = process.env.NOTE_MAP_DATA_FILE;
    process.env.NOTE_MAP_DATA_FILE = file;
    try {
      return await fn();
    } finally {
      if (prev === undefined) delete process.env.NOTE_MAP_DATA_FILE;
      else process.env.NOTE_MAP_DATA_FILE = prev;
    }
  };
  test('P15 名簿のファイルが無い＝「準備中」（土台・埋め込みは出ない）。有る名簿では本体が出る（出る側）', async () => {
    const dir = await mkTmp('page_p15');
    const ok = await withDataFile(FIXTURE_PATH, () => renderPage(PAGE, PAGE_URL));
    expect(select(readHtml(ok), '#ktree-panel').length).toBe(1);
    expect(select(readHtml(ok), 'section.ktree-pending').length).toBe(0);
    const missing = await withDataFile(path.join(dir, 'nothing.json'), () => renderPage(PAGE, PAGE_URL));
    const doc = readHtml(missing);
    expect(text(selectOne(doc, 'section.ktree-pending'))).toContain('知識の木は準備中です');
    expect(select(doc, '#ktree-panel').length).toBe(0);
    expect(select(doc, '#ktree-data').length).toBe(0);
  }, 120000);
  test('P15 名簿が壊れている（JSON として読めない）＝ビルド例外（描画が落ちる）', async () => {
    const dir = await mkTmp('page_p15b');
    const broken = path.join(dir, 'broken.json');
    await fs.writeFile(broken, '{ これは壊れた名簿');
    await expect(withDataFile(broken, () => renderPage(PAGE, PAGE_URL))).rejects.toThrow(/note_map/);
  }, 120000);
  test('P15 名簿が検査に外れる（形が違う）＝ビルド例外', async () => {
    const dir = await mkTmp('page_p15c');
    const bad = path.join(dir, 'bad.json');
    const r = base();
    r.articles[0].url = 'https://example.com/x';
    await fs.writeFile(bad, JSON.stringify(r));
    await expect(withDataFile(bad, () => renderPage(PAGE, PAGE_URL))).rejects.toThrow(/note_map/);
  }, 120000);
});

describe('P16 ページの枠', () => {
  let page;
  beforeAll(async () => {
    const prev = process.env.NOTE_MAP_DATA_FILE;
    process.env.NOTE_MAP_DATA_FILE = FIXTURE_PATH;
    try {
      page = readHtml(await renderPage(PAGE, PAGE_URL));
    } finally {
      if (prev === undefined) delete process.env.NOTE_MAP_DATA_FILE;
      else process.env.NOTE_MAP_DATA_FILE = prev;
    }
  }, 120000);
  test('P16 本体が出ている（以降の確かめの出る側）・lang="ja"', () => {
    expect(select(page, '#ktree-panel').length).toBe(1);
    const htmlEl = [...walk(page)].find((n) => n.tagName === 'html');
    expect(attr(htmlEl, 'lang')).toBe('ja');
  });
  test('P16 題・説明（1文）・canonical・英語の alternate なし', () => {
    expect(trim(selectOne(page, 'title'))).toBe('知識の木｜農業DX実践シリーズの記事の地図 | Farm Eolica (ファームエオリカ)');
    const desc = attr(selectOne(page, 'meta[name="description"]'), 'content') ?? '';
    expect(desc.length).toBeGreaterThan(0);
    expect(desc.split('。').filter(Boolean).length).toBe(1);
    expect(attr(selectOne(page, 'link[rel="canonical"]'), 'href')).toBe(PAGE_URL);
    expect(select(page, 'link[rel="alternate"]').length).toBe(0);
  });
  test('P16 パンくず「HOME > 商品・仕組みづくり > 農園の仕組みづくり > 知識の木」（見える所と構造化データ）', () => {
    // 共通の Breadcrumb.astro は区切りの「/」を li の中（名前の後ろ）に置く。落とすのは末尾の区切り1つだけで、
    // 最後の項目には区切りが無いことも確かめる（広い正規化で崩れを飲まない）
    const raw = select(page, 'nav[aria-label="Breadcrumb"] li').map((li) => squash(li));
    expect(raw.length).toBe(4);
    expect(raw.slice(0, -1).every((s) => / \/$/.test(s))).toBe(true);
    expect(raw.at(-1)).not.toMatch(/\/$/);
    const items = raw.map((s) => s.replace(/ \/$/, ''));
    expect(['ホーム', 'HOME']).toContain(items[0]);
    expect(items.slice(1)).toEqual(['商品・仕組みづくり', '農園の仕組みづくり', '知識の木']);
    const ld = select(page, 'script[type="application/ld+json"]')
      .map((s) => {
        try {
          return JSON.parse(text(s));
        } catch {
          return null;
        }
      })
      .filter((j) => j && j['@type'] === 'BreadcrumbList');
    expect(ld.length).toBe(1);
    expect(ld[0].itemListElement.map((e) => e.name).slice(1)).toEqual(['商品・仕組みづくり', '農園の仕組みづくり', '知識の木']);
  });
});

describe('P17 日付の見せ方', () => {
  tzTest('P17 publishedOn 2026-12-16 は 2026.12.16 のまま（time の datetime は日付だけ・時刻に変えない）', async () => {
    const out = await render(R35());
    const panel = panelOf(out);
    const t = selectOne(cardIn(panel, ID.measure1), 'time');
    expect(attr(t, 'datetime')).toBe('2026-12-16');
    expect(trim(t)).toBe('2026.12.16');
    expect(trim(selectOne(cardIn(panel, ID.root1), 'time'))).toBe('2025.12.12');
    const times = select(panel, 'time');
    expect(times.length).toBe(35);
    expect(times.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(attr(x, 'datetime')))).toBe(true);
  });
});

describe('P19 空の枝を出さない', () => {
  test('P19 記事0件の枝・取り組みは区画にも枝ボタンにも出ない（出る側＝7枝・15取り組み）', async () => {
    const out = await render(withEmptyStructure());
    const panel = panelOf(out);
    expect(select(panel, 'section.ktree-branch').length).toBe(7);
    expect(select(panel, 'section.unit').length).toBe(15);
    expect(selectOne(out.doc, '#branch-sell')).toBeNull();
    expect(selectOne(out.doc, '#unit-shipping')).toBeNull();
    expect(selectOne(out.doc, '#unit-empty-unit')).toBeNull();
    expect(select(out.doc, 'button[data-branch="sell"]').length).toBe(0);
    expect(select(out.doc, 'button.ktree-branch-btn').length).toBe(7);
    expect(out.html).not.toContain('売る・届ける');
    expect(out.html).not.toContain('記事の無い取り組み');
  });
});

describe('P20 アンカーの id', () => {
  test('P20 取り組み id=eolica-system → unit-eolica-system・枝 → branch-house。取り組みへのリンクは2つ以上の枝だけ', () => {
    const panel = panelOf(main);
    expect(select(panel, 'section#unit-eolica-system').length).toBe(1);
    expect(select(panel, 'section#branch-house').length).toBe(1);
    const navs = select(panel, 'nav.uj');
    expect(navs.length).toBe(3); // voice(4)・think(4)・base(3)
    const voice = selectOne(panel, 'section#branch-voice nav.uj');
    const links = select(voice, 'a[href^="#unit-"]');
    expect(links.map((a) => attr(a, 'href'))).toEqual([
      '#unit-hitorigoto', '#unit-minutes', '#unit-temoco', '#unit-local-transcribe',
    ]);
    const shorts = ['ひとりごと', '会議の議事録', 'temoco', '文字起こし'];
    const counts = [3, 3, 2, 1];
    links.forEach((a, i) => {
      expect(trim(a)).toContain(shorts[i]);
      expect(trim(a)).toContain(String(counts[i]));
      expect(selectOne(panel, `section${attr(a, 'href')}`)).not.toBeNull();
    });
    for (const b of ['root', 'house', 'cms', 'photo']) expect(select(panel, `section#branch-${b} nav.uj`).length, b).toBe(0);
  });
  test('P20 線の読み方（p.key）は続きものがある枝（house・voice・cms・photo）だけ', () => {
    const panel = panelOf(main);
    for (const b of ['house', 'voice', 'cms', 'photo']) expect(select(panel, `section#branch-${b} p.key`).length, b).toBe(1);
    for (const b of ['root', 'think', 'base']) expect(select(panel, `section#branch-${b} p.key`).length, b).toBe(0);
  });
});

describe('P23 new の札（有料かどうか不明）', () => {
  test('P23 paid:null の新着は「有料」の印も「無料」の表示も出ない。相方：paid:true の札には印が出る', async () => {
    const r = withExtra({ articles: [mkNewArticle(hex12(0xd01), '2026-12-17')] });
    const out = await render(r);
    const fresh = selectOne(out.doc, '#ktree-fresh');
    const ids = select(fresh, 'a.ac').map((a) => attr(a, 'data-article'));
    expect(ids).toEqual([hex12(0xd01), ID.measure1, 'neae4a039c065']);
    const nullCard = cardIn(fresh, hex12(0xd01));
    expect(select(nullCard, 'i.pd').length).toBe(0);
    expect(trim(nullCard)).not.toContain('無料');
    expect(select(nullCard, 'i.nw').length).toBe(1); // 新着の印は出る（出る側）
    expect(select(cardIn(fresh, 'neae4a039c065'), 'i.pd').length).toBe(1); // 相方
  });
});

describe('P24 別の画面で開く', () => {
  test('P24 札のリンクは target=_blank・rel="noopener noreferrer"（木の土台35・新着3）', () => {
    const panelCards = cardsIn(panelOf(main));
    const freshCards = cardsIn(selectOne(main.doc, '#ktree-fresh'));
    expect(panelCards.length).toBe(35);
    expect(freshCards.length).toBe(3);
    for (const a of [...panelCards, ...freshCards]) {
      expect(attr(a, 'target')).toBe('_blank');
      expect(attr(a, 'rel')).toBe('noopener noreferrer');
    }
  });
});

describe('P-警告 ビルドのログの警告（無音にしない）', () => {
  const warnings = async (roster) => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await render(roster);
      return spy.mock.calls.map((c) => c.join(' ')).filter((s) => s.includes('[知識の木]'));
    } finally {
      spy.mockRestore();
    }
  };
  test('P-警告 画像のファイルが無い記事は「数」つきで1回だけ（ファイルが有る記事は数えない）', async () => {
    const r = base();
    r.articles.find((a) => a.id === ID.root1).thumb = `/images/note-map/${ID.root1}.webp`; // 有る
    r.articles.find((a) => a.id === ID.eolicaEntry).thumb = `/images/note-map/${ID.eolicaEntry}.webp`; // 無い
    r.articles.find((a) => a.id === ID.giji1).thumb = `/images/note-map/${ID.giji1}.webp`; // 無い
    expect(await warnings(validated(r))).toEqual(['[知識の木] 見出し画像のファイルが無い記事 2件（写真なしの札にしました）']);
  });
  test('P-警告 note 以外のリンクで外した記事・札は「数」つきで1回だけ', async () => {
    const r = clone(base());
    r.articles.find((a) => a.id === ID.measure1).url = 'javascript:alert(1)';
    r.articles.find((a) => a.id === ID.giji3).url = `https://note.com/other_user/n/${ID.giji3}`;
    expect(await warnings(r)).toEqual(['[知識の木] note 以外のリンク 2件（描きませんでした）']);
  });
  test('P-警告 0件のときは出さない（出る側＝同じ描画で札は出ている）', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const out = await render(R35());
      expect(cardsIn(panelOf(out)).length).toBe(35);
      expect(spy.mock.calls.map((c) => c.join(' ')).filter((s) => s.includes('[知識の木]'))).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
});
