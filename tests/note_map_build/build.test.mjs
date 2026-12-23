// 知識の木 段9：本物の組み立て（あらすじ §14 R1〜R7）。遅い・重い層。
//   流し方: npx vitest run --project note-map-build（`npm run test:build` にも入っている）
// ・サイトの写しを一時フォルダに作り、その中で組み立てる。見出し画像は public/images/note-map/ に無いと出ないが、
//   本物の public/ に置くと自動コミットに巻き込まれるため、写しの public/ にだけ置く（名簿も同じ・R7）
// ・node_modules は写さずジャンクションで借りる。片付けは必ずジャンクションを先に外す（中身ごと消す事故を防ぐ）
// ・時計と通信は固定する（still_world）。名簿のあり・なしで出来上がりを1ファイルずつ比べるため
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { base, ID } from '../note_map/helpers/roster.mjs';
import { withWorksKeys } from '../note_map/helpers/tree_rosters.mjs';
import { attr, readHtml, select, selectOne, text, walk } from '../note_map/helpers/html_read.mjs';
import { webp } from '../note_map/helpers/bytes.mjs';
import { R } from '../note_map/helpers/reasons.mjs';
import { NOTES_SECTION_BEFORE, notesSectionHtml } from '../note_map/helpers/research_before.mjs';
import { checkPhotos } from '../site_images/helpers/check_photos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STILL_WORLD = new URL('../helpers/still_world.mjs', import.meta.url).href;
const COPIED = ['src', 'public', 'scripts', 'astro.config.mjs', 'tailwind.config.mjs', 'package.json'];
const REAL_ROSTER = path.join(ROOT, 'src/data/note_map_articles.json');
const TREE = 'products/research/knowledge-tree/index.html';
const RESEARCH = 'products/research/index.html';
const squash = (n) => text(n).replace(/\s+/g, ' ').trim();

// 写真のある記事3本（中身の長さを変えて、取り違えも分かるようにする）。measure1 はいちばん新しい記事で、研究ページと木のページの新着にも出る
const PHOTOS = { [ID.root1]: webp(1001), [ID.eolicaEntry]: webp(1002), [ID.measure1]: webp(1003) };
function rosterWithPhotos() {
  const r = withWorksKeys(base());
  for (const id of Object.keys(PHOTOS)) r.articles.find((a) => a.id === id).thumb = `/images/note-map/${id}.webp`;
  return r;
}

let work;
let site; // サイトの写し
let link; // 写しの node_modules（ジャンクション）
const gitState = () =>
  spawnSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'src/data', 'public'], { cwd: ROOT, encoding: 'utf8' }).stdout;
let gitBefore;
beforeAll(() => {
  gitBefore = gitState();
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'ktree-build-'));
  site = path.join(work, 'site');
  fs.mkdirSync(site);
  for (const name of COPIED) fs.cpSync(path.join(ROOT, name), path.join(site, name), { recursive: true });
  link = path.join(site, 'node_modules');
  fs.symlinkSync(path.join(ROOT, 'node_modules'), link, 'junction');
  // 写しの始まりは「名簿なし・木の写真なし」にそろえる（本番のブランチで流しても同じになるように）
  fs.rmSync(path.join(site, 'src/data/note_map_articles.json'), { force: true });
  fs.rmSync(path.join(site, 'public/images/note-map'), { recursive: true, force: true });
});
afterAll(() => {
  if (link && fs.existsSync(link)) fs.unlinkSync(link);
  if (link && fs.existsSync(link)) throw new Error(`ジャンクションを外せないので片付けない: ${link}`);
  if (work) fs.rmSync(work, { recursive: true, force: true });
});

function astro(args, extraEnv = {}) {
  const env = { ...process.env, FORECAST_PREVIEW: 'true', FORECAST_DATA_FILE: path.join(work, 'no_such_forecast.json'), NODE_OPTIONS: `--import=${STILL_WORLD}` };
  // vitest が足す設定を引き継ぐと、本番と違う形で組み立てられる（英語版の組み立てのテストと同じ）
  for (const k of ['NODE_ENV', 'MEMBERSHIP_PUBLISHED', 'NOTE_MAP_DATA_FILE', 'TEST', 'MODE', 'PROD', 'DEV', 'SSR', 'BASE_URL']) delete env[k];
  for (const k of Object.keys(env)) if (k.startsWith('VITEST')) delete env[k];
  // 待つあいだも vitest の返事を止めない。spawnSync だと組み立てが続いて60秒を超え、全部合格でも赤になる
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(link, 'astro', 'astro.js'), ...args], { cwd: site, env: { ...env, ...extraEnv } });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (d) => (output += d));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output }));
  });
}
let seq = 0;
async function build(extraEnv) {
  const outDir = path.join(work, `dist${++seq}`);
  return { ...(await astro(['build', '--outDir', outDir], extraEnv)), outDir };
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const filesOf = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    // 出力先をサイトの外にしたときだけ残る途中の部品（本番の dist には無い）
    .filter((f) => !['content-assets.mjs', 'content-modules.mjs', 'data-store.json', 'settings.json'].includes(f) && !f.startsWith('collections/'))
    .sort();

let off; // 名簿なし
let on; // 名簿あり（35本・写真3枚）
describe('本物の組み立て（順に1つずつ）', () => {
  test('R1 型検査（astro check）が通る', async () => {
    const r = await astro(['check']);
    expect(r.status, r.output.slice(-3000)).toBe(0);
  });

  test('R2 名簿なしで組み立てが通る（名簿の位置は環境変数で無いファイルを指す）', async () => {
    off = await build({ NOTE_MAP_DATA_FILE: path.join(work, 'no_such_note_map.json') });
    expect(off.status, off.output.slice(-3000)).toBe(0);
  });

  test('R1 名簿あり（35本・写真3枚）で組み立てが通り、知識の木の警告が出ない', async () => {
    const file = path.join(work, 'roster.json');
    fs.writeFileSync(file, JSON.stringify(rosterWithPhotos()));
    const dir = path.join(site, 'public/images/note-map');
    fs.mkdirSync(dir, { recursive: true });
    for (const [id, bytes] of Object.entries(PHOTOS)) fs.writeFileSync(path.join(dir, `${id}.webp`), bytes);
    on = await build({ NOTE_MAP_DATA_FILE: file });
    expect(on.status, on.output.slice(-3000)).toBe(0);
    expect(on.output).not.toContain('[知識の木]');
  });
});

describe('R2 名簿なしの出来上がり', () => {
  test('R2 知識の木のページは「準備中」で、木の部品が無い', () => {
    const html = read(off.outDir, TREE);
    expect(html).toContain('知識の木は準備中です。公開までしばらくお待ちください。');
    expect(html).not.toContain('ktree-stage');
    expect(html).not.toContain('https://note.com/farm_eolica/n/');
  });
  test('R2 研究ページの「開発の記録」は今のまま（段8 で直す前と1文字も同じ）', () => {
    const html = read(off.outDir, RESEARCH);
    expect(notesSectionHtml(html)).toBe(NOTES_SECTION_BEFORE);
    expect(html).not.toContain('知識の木で読む');
  });
});

describe('R3 名簿ありの出来上がり：全記事のリンク', () => {
  const doc = () => readHtml(read(on.outDir, TREE));
  test('R3 静かな HTML（JavaScript なしで読める一覧）に、名簿の35本の URL が欠けも余りもなく入っている', () => {
    const urls = select(doc(), 'a[href^="https://note.com/farm_eolica/n/"]').map((a) => attr(a, 'href'));
    const inPanel = select(doc(), '#ktree-panel a[href^="https://note.com/farm_eolica/n/"]').map((a) => attr(a, 'href'));
    const want = base().articles.map((a) => a.url).sort();
    expect(want.length).toBe(35);
    expect([...new Set(inPanel)].sort()).toEqual(want);
    expect(inPanel.length).toBe(35); // 一覧の中で同じ記事が二重に出ない
    // 一覧の外（新着・ほかの読みもの）に出る記事も note の farm_eolica だけで、見本の仮の記事は無い
    expect(urls.length).toBeGreaterThan(35);
  });
  test('R3 枝ごとの本数は 3・3・9・8・6・4・2（置き場所の一覧から手で）、有料の印は8つ', () => {
    const panel = selectOne(doc(), '#ktree-panel');
    const counts = select(panel, 'section.ktree-branch').map((s) => select(s, 'a[href^="https://note.com/farm_eolica/n/"]').length);
    expect(counts).toEqual([3, 3, 9, 8, 6, 4, 2]);
    expect(select(panel, 'i.pd').length).toBe(8);
  });
  test('R3 「準備中」が無い。木のページの部品（JS・CSS）は出来上がりに実在する', () => {
    const html = read(on.outDir, TREE);
    expect(html).not.toContain('準備中');
    const refs = [...new Set([...html.matchAll(/\/_astro\/[^"'\s)]+\.(?:js|css)/g)].map((m) => m[0]))];
    expect(refs.some((u) => /KnowledgeTree/.test(u) && u.endsWith('.js'))).toBe(true); // 木を描く部品
    expect(refs.filter((u) => !fs.existsSync(path.join(on.outDir, u.slice(1))))).toEqual([]);
  });
  test('R3 研究ページの木へのリンク（#unit-…）の行き先が、木のページに在る', () => {
    const ids = new Set([...walk(doc())].map((n) => attr(n, 'id')).filter(Boolean));
    const research = readHtml(read(on.outDir, RESEARCH));
    const targets = select(research, 'a[href^="/products/research/knowledge-tree/#"]').map((a) => attr(a, 'href').split('#')[1]);
    expect(targets.length).toBe(3); // 環境制御・栽培管理アプリ・音声入力
    expect(targets.filter((t) => !ids.has(t))).toEqual([]);
    expect(squash(selectOne(research, 'a.ktree-mini'))).toBe('知識の木 ・ 35本');
  });
});

describe('R4 参照先の無い画像が0', () => {
  test('R4 名簿ありでも、全ページの写真の参照先が実在する（site-images と同じ見張り）', () => {
    const got = checkPhotos(on.outDir);
    expect(got.pages).toBeGreaterThan(50);
    expect(got.refs).toBeGreaterThan(800);
    expect(got.missing).toEqual([]);
  });
  test('R4 記事の見出し画像：札の3枚が、それぞれの記事の画像そのもので届く。ほかの32本は写真なしの札', () => {
    const panel = selectOne(readHtml(read(on.outDir, TREE)), '#ktree-panel');
    const srcs = select(panel, 'span.at > img').map((i) => attr(i, 'src')).sort();
    expect(srcs).toEqual(Object.keys(PHOTOS).map((id) => `/images/note-map/${id}.webp`).sort());
    for (const [id, bytes] of Object.entries(PHOTOS)) {
      const card = select(panel, `a[href="https://note.com/farm_eolica/n/${id}"]`)[0];
      expect(attr(selectOne(card, 'img'), 'src'), id).toBe(`/images/note-map/${id}.webp`);
      expect(fs.readFileSync(path.join(on.outDir, 'images/note-map', `${id}.webp`)).equals(bytes), id).toBe(true);
    }
    expect(select(panel, 'span.at.ph').length).toBe(32);
  });
  // 本番の名簿は毎朝の自動実行（段10）が入れる。develop にはまだ無いので、入ったときから効く
  test('R4 一覧の外（木を描くデータ・新着・研究ページの入口）が指す記事の画像も、すべて出来上がりに在る', () => {
    // site-images の見張りは /_astro/ だけを見るので、public/ から出る記事の画像はここで見る
    for (const page of [TREE, RESEARCH]) {
      const refs = [...new Set([...read(on.outDir, page).matchAll(/\/images\/[^"'\s)<>\\&,]+\/n[0-9a-z]+\.webp/g)].map((m) => m[0]))];
      expect(refs.length, page).toBeGreaterThan(0);
      expect(refs.filter((u) => !fs.existsSync(path.join(on.outDir, u.slice(1)))), page).toEqual([]);
    }
  });
  test.skipIf(!fs.existsSync(REAL_ROSTER))('R4 このリポジトリの名簿の見出し画像が、すべて public/ に実在する', () => {
    const thumbs = JSON.parse(fs.readFileSync(REAL_ROSTER, 'utf8')).articles.map((a) => a.thumb).filter(Boolean);
    expect(thumbs.filter((t) => !fs.existsSync(path.join(ROOT, 'public', t)))).toEqual([]);
  });
});

describe('名簿のあり・なしで変わる所', () => {
  test('変わるのは木のページと研究ページだけ。増えるのは記事の画像だけ・消えるファイルは無い', () => {
    const a = filesOf(off.outDir);
    const b = filesOf(on.outDir);
    expect(a.length).toBeGreaterThan(400);
    expect(b.filter((f) => !a.includes(f))).toEqual(Object.keys(PHOTOS).map((id) => `images/note-map/${id}.webp`).sort());
    expect(a.filter((f) => !b.includes(f))).toEqual([]);
    const changed = a.filter((f) => !fs.readFileSync(path.join(off.outDir, f)).equals(fs.readFileSync(path.join(on.outDir, f))));
    expect(changed).toEqual([RESEARCH, TREE].sort());
  });
});

describe('R5 壊れた名簿では組み立てが失敗する（本番は前のまま残る）', () => {
  const dupId = () => {
    const r = base();
    r.articles.push({ ...structuredClone(r.articles[0]), title: '別の題' });
    return JSON.stringify(r);
  };
  const expectStopped = (r, message) => {
    // 時間切れ・強制終了（status が null）で緑にしない
    expect(r.status, '終了コードが数でない（時間切れ・強制終了）').toEqual(expect.any(Number));
    expect(r.status, '壊れた名簿で組み立てが成功してしまった').not.toBe(0);
    expect(r.output).toContain(message);
    expect(r.output).not.toMatch(/Could not resolve|Failed to resolve import|Cannot find module/);
  };
  test('R5 途中で切れた JSON：読めない理由を出して止まる', async () => {
    const file = path.join(work, 'broken.json');
    fs.writeFileSync(file, JSON.stringify(base()).slice(0, 5000));
    expectStopped(await build({ NOTE_MAP_DATA_FILE: file }), 'note_map が壊れています（json_unreadable）');
  });
  test('R5 同じ記事が2件ある名簿を、本番と同じ場所（src/data/）に置く：環境変数なしでも読まれて止まる', async () => {
    const file = path.join(site, 'src/data/note_map_articles.json');
    fs.writeFileSync(file, dupId());
    try {
      expectStopped(await build(), `note_map が検査に外れました（${R.dupId}）`);
    } finally {
      fs.rmSync(file);
    }
  });
});

describe('R6・R7', () => {
  test('R6 npm run check:en が通る（英語の辞書に無い商品・英語が無い仕組みが0件）', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/check-en-sync.mjs')], { cwd: ROOT, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    // 終了コードは常に0の道具なので、出力の件数も見る。「英語が古いままのページ」は日本語を直せば増えるもので、合否にしない
    expect(r.stdout).toMatch(/■ 英語が古いままのページ（\d+件）/);
    expect(r.stdout).toContain('■ 辞書に無い商品（0件）');
    expect(r.stdout).toContain('■ 英語が無い仕組み（0件）');
  });
  test('R7 ここまでの組み立てで、本物の src/data/ と public/ に何も増えていない', () => {
    expect(gitState()).toBe(gitBefore);
  });
});
