// 通し（runNoteMapSync）で「止まる」入力の一覧。狙いの理由は あらすじ §7 と記録 ⓪ の表から手で書いた
// どれも、前の名簿に1バイトも触らず・一時ファイルを残さず・画像のフォルダも変えず・ログは約束の1行だけ
import { fetchDocsSource } from '../../../scripts/note_map/source.mjs';
import { webp } from './bytes.mjs';
import { AGRIDX_URL, OTHERS_RSS, readFx, rssXml } from './feeds.mjs';
import { prevRoster, realIo, stringify } from './run_env.mjs';
import { ID, base } from './roster.mjs';
import { SR } from './sync_reasons.mjs';
import { TOKEN, brokenBody, hangUntilAbort, makeGithub, sourceTexts } from './source.mjs';
import { mkTmp } from './tmp.mjs';

export const PREV_TEXT = stringify(prevRoster('2026-12-17'));
const T = sourceTexts(base());
const files = { 'articles.json': T.articlesText, 'structure.json': T.structureText };

const dx = (res) => ({ feedOverrides: { [AGRIDX_URL]: res } });
const other = (id, res) => ({ feedOverrides: { [OTHERS_RSS[id]]: res } });
// 鍵を省いたときだけ本物の形の鍵を使う（undefined を渡したら「鍵が無い」のまま渡す。既定の引数にすると undefined が置き換わる）
const ghLoad = (gh, ...rest) => {
  const token = rest.length > 0 ? rest[0] : TOKEN;
  return async () => fetchDocsSource({ token, fetchImpl: gh, baseDir: await mkTmp('srcbase'), timeoutMs: 80 });
};
const ghRule = (rel, respond) => makeGithub({ files, rules: [{ when: (r) => r === rel, respond }] });
const res = (status, headers = {}) => () => new Response('{"message":"x"}', { status, headers });
const prevWith = (fetchedOn) => {
  const p = prevRoster('2026-12-17');
  for (const [id, d] of Object.entries(fetchedOn)) p.others.find((o) => o.id === id).fetchedOn = d;
  return stringify(p);
};
const withoutArticle = (id) => JSON.stringify(JSON.parse(T.articlesText).filter((a) => a.id !== id), null, 2);

const raw = [];
const add = (reason, name, opts = {}) => raw.push({ reason, name, opts: { previousText: PREV_TEXT, ...opts } });

// --- 農業DX の配信（B7・B8）
for (const status of [500, 404, 503]) add(SR.feedFetch, `配信が HTTP ${status}`, dx({ status, text: '' }));
add(SR.feedFetch, '配信の取得で通信の例外', dx(new TypeError('fetch failed EXC-MARK')));
add(SR.feedFetch, '配信の取得が時間切れ', dx(Object.assign(new Error('timed out EXC-MARK'), { name: 'TimeoutError' })));
add(SR.feedInvalid, '200 で返るが中身が HTML（ボット対策の画面）', dx({ status: 200, text: '<!DOCTYPE html><html><body>Just a moment... EXC-MARK</body></html>' }));
add(SR.feedInvalid, '壊れた XML（途中で切れた）', dx({ status: 200, text: readFx('rss_agridx_20261217.xml').slice(0, 3000) }));
add(SR.feedInvalid, '空の本文', dx({ status: 200, text: '' }));
add(SR.feedInvalid, 'JSON の本文', dx({ status: 200, text: '{"error":"rate limited"}' }));
add(SR.feedEmpty, '配信が0件（B8）', dx({ status: 200, text: rssXml([]) }));
add(SR.feedEmpty, '全項目が外れて有効な項目が0件', dx({ status: 200, text: rssXml([{ id: 'x', title: 'a', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900', link: 'https://example.com/x' }, { id: 'n111111111111', title: '', pubDate: 'Wed, 16 Dec 2026 10:00:00 +0900' }]) }));

// --- 正本の鍵・取得（B9）
add(SR.keyMissing, '鍵が空', { loadSource: ghLoad(makeGithub({ files }), '') });
add(SR.keyMissing, '鍵が無い', { loadSource: ghLoad(makeGithub({ files }), undefined) });
const FETCH_FAILS = {
  '401': res(401),
  '403': res(403),
  '404': res(404),
  '429': res(429),
  '500': res(500),
  'API 制限（403・x-ratelimit-remaining: 0）': res(403, { 'x-ratelimit-remaining': '0' }),
  '通信の例外': () => {
    throw new TypeError('fetch failed EXC-MARK');
  },
  '時間切れ': (init) => hangUntilAbort(init),
  '本文を読む途中の失敗': () => brokenBody(200),
};
for (const [label, respond] of Object.entries(FETCH_FAILS)) add(SR.sourceFetch, `articles.json の取得：${label}`, { loadSource: ghLoad(ghRule('articles.json', respond)) });
add(SR.sourceFetch, 'structure.json の取得：500', { loadSource: ghLoad(ghRule('structure.json', res(500))) });
add(SR.sourceFetch, 'thumbs の一覧の取得：500', { loadSource: ghLoad(ghRule('thumbs', res(500))) });
// --- 取った正本の形（B9）
add(SR.sourceInvalid, 'articles.json が無い', { source: { omit: ['articles.json'] } });
add(SR.sourceInvalid, 'structure.json が無い', { source: { omit: ['structure.json'] } });
add(SR.sourceInvalid, 'articles.json が壊れた JSON', { source: { articlesText: '[{"id":' } });
add(SR.sourceInvalid, 'articles が配列でない', { source: { articlesText: '{"articles":[]}' } });
add(SR.sourceInvalid, 'structure が配列', { source: { structureText: '[]' } });
{
  const s = JSON.parse(T.structureText);
  s.branches.push({ ...s.branches[0] }); // 枝の識別が重複
  add('structure_invalid', '構造の検査で外れる（枝の識別が重複）', { source: { structureText: JSON.stringify(s) } });
}
add(SR.sourceEmpty, '空配列 []（前回の名簿あり）', { source: { articlesText: '[]' } });
add(SR.sourceEmpty, '空配列 []（初回＝前回の名簿なし。空の木を出さない）', { previousText: null, source: { articlesText: '[]' } });
// --- 前回の名簿
add(SR.previousInvalid, '前回の名簿が壊れた JSON', { previousText: '{"schemaVersion": 1, "articles": [' });
add(SR.previousInvalid, '前回の名簿が空のファイル', { previousText: '' });
// --- ほかの読みもの（B10・B11・B22）
add(SR.othersStale, 'ほかの読みもの：取得失敗・前回の最後に取れた日が4日前（12-14）', { previousText: prevWith({ 'weekly-diary': '2026-12-14' }), ...other('weekly-diary', { status: 500, text: '' }) });
add(SR.othersStale, 'ほかの読みもの：配信が0件・4日前', { previousText: prevWith({ podcast: '2026-12-14' }), ...other('podcast', { status: 200, text: rssXml([]) }) });
add(SR.othersStale, 'ほかの読みもの：通信の例外・4日前', { previousText: prevWith({ honne: '2026-12-14' }), ...other('honne', new TypeError('fetch failed EXC-MARK')) });
add(SR.othersUnavailable, 'ほかの読みもの：初回（前回なし）で1つ失敗（B11）', { previousText: null, ...other('new-farmer', { status: 500, text: '' }) });
{
  const p = prevRoster('2026-12-17');
  p.others = p.others.filter((o) => o.id !== 'farmer-letter');
  add(SR.othersUnavailable, 'ほかの読みもの：前回の名簿にそのマガジンの値が無い', { previousText: stringify(p), ...other('farmer-letter', { status: 500, text: '' }) });
}
// --- 検査（名簿を作ったあと・書く前）で外れる（画像は今回足した分を戻す）
add('article_removed', '正本から1本消えた（指定なし）', { source: { articlesText: withoutArticle(ID.measure1) } });
add('article_removed', '正本から1本消えた・ほかの記事に画像あり（足した画像を戻す）', { source: { articlesText: withoutArticle(ID.measure1), thumbs: { [ID.giji1]: webp(300) } } });
add('duplicate_id', '正本に同じ識別が2行', { source: { articlesText: JSON.stringify([...JSON.parse(T.articlesText), { ...JSON.parse(T.articlesText)[0], title: '別の題' }]) } });
add('remove_id_invalid', '消す指定が前回に無い識別', { removeIds: ['n000000000000'] });
{
  const a = JSON.parse(T.articlesText);
  a[0].url = 'https://example.com/x';
  add('url_invalid', '正本の記事の URL が note の形でない', { source: { articlesText: JSON.stringify(a) } });
  const b = JSON.parse(T.articlesText);
  b[0].branch = 'nowhere';
  add('unknown_branch', '正本の記事の枝が定義に無い', { source: { articlesText: JSON.stringify(b) } });
}
// --- 書き込み・想定外（B21）
add(SR.writeFailed, '書き込み中に失敗', { io: { ...realIo, writeFile: async () => { throw new Error('write failed EXC-MARK'); } } });
add(SR.writeFailed, '置き換え中に失敗', { io: { ...realIo, rename: async () => { throw new Error('rename failed EXC-MARK'); } } });
add(SR.unexpected, '正本の取り出しで想定外の例外', { loadSource: async () => { throw new Error('boom EXC-MARK'); } });
add(SR.unexpected, '配信の取得が想定外の形（null）を返す', { fetchFeed: async () => null });

export const STOP_CASES = raw.map((c, i) => ({ id: `ST${String(i + 1).padStart(2, '0')}`, ...c }));
// 手で数えた件数：配信 11（500/404/503・例外・時間切れ・HTML・壊れ・空・JSON・0件・全部外れ）＋鍵 2＋正本の取得 11＋正本の形 5＋構造 1＋空 2
// ＋前回 2＋ほかの読みもの 3+2＋検査 2+1+1+1+1＋書き込み 2＋想定外 2
export const STOP_CASE_COUNT = 11 + 2 + 11 + 5 + 1 + 2 + 2 + 5 + 6 + 2 + 2;
// 書いて publish したあとに止まる理由（前の名簿を変えるので上の一覧に入らない）
export const WRITE_THEN_FAIL_REASONS = [SR.newUnplaced];

