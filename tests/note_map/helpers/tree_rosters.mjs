// 知識の木 段6：合成の名簿を作る道具。
// 最初の35本（実物ベースの写し）を深くコピーして足す。作った名簿は必ず validateRoster を通してから返す
// （実物と同じ形の入力だけで試す。検査に外れる入力で緑になる確かめを作らない）。
import { validateRoster } from '../../../scripts/note_map/validate.mjs';
import { base } from './roster.mjs';

// 検査を通ることを確かめて返す（通らなければテスト側の誤りとして落とす）
export function validated(r) {
  const v = validateRoster(r);
  if (!v.ok) throw new Error(`テスト側の誤り：合成名簿が検査に外れた（${v.reason}）${v.message}`);
  return r;
}

// 記事の識別（n＋16進12桁）。実物の識別と重ならないよう、合成は n0000… から始める
export const hex12 = (k) => `n${k.toString(16).padStart(12, '0')}`;

export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function mkBranch(id, order, over = {}) {
  return { id, order, name: `枝 ${id}`, treeName: `枝 ${id}`, short: `枝${id}`, line: `枝 ${id} の説明`, ...over };
}

export function mkUnit(id, branch, order, over = {}) {
  return { id, branch, order, name: `取り組み ${id}`, short: `取${id}`, line: `取り組み ${id} の説明`, worksKeys: [], ...over };
}

// 置かれた記事（実物の placed と同じ形：有料でない・金額なし・サムネなし）
export function mkArticle(id, publishedOn, branch, unit, over = {}) {
  return {
    id,
    url: `https://note.com/farm_eolica/n/${id}`,
    title: `合成の記事 ${id}`,
    publishedOn,
    paid: false,
    price: null,
    state: 'placed',
    branch,
    unit,
    label: null,
    series: null,
    from: null,
    fork: null,
    articleId: null,
    thumb: null,
    ...over,
  };
}

export function mkNewArticle(id, publishedOn, over = {}) {
  return mkArticle(id, publishedOn, null, null, { paid: null, state: 'new', ...over });
}

// 何も置かれていない名簿（枝・取り組み・記事を足して使う）
export function emptyRoster(asOf = '2026-12-18') {
  return { schemaVersion: 1, asOf, generatedAt: `${asOf}T06:00:12+09:00`, branches: [], units: [], articles: [], others: [] };
}

// 35本の写しに、枝・取り組み・記事を足した名簿（1か所足すだけの道具）
export function withExtra(extra) {
  const r = base();
  r.branches.push(...(extra.branches ?? []));
  r.units.push(...(extra.units ?? []));
  r.articles.push(...(extra.articles ?? []));
  return validated(r);
}

// 1本だけの枝 solo（order 7・取り組み1・記事1）を足した36本
export function withSoloBranch() {
  return withExtra({
    branches: [mkBranch('solo', 7)],
    units: [mkUnit('solo-unit', 'solo', 1)],
    articles: [mkArticle(hex12(0xa001), '2026-12-10', 'solo', 'solo-unit')],
  });
}

// 枝・取り組みはあるが記事が0件（仕様 §4.4-7）。house に記事0件の取り組み（worksKeys つき）も足す
export function withEmptyStructure() {
  return withExtra({
    branches: [mkBranch('sell', 7, { name: '売る・届ける', treeName: '売る・届ける', short: '売る' })],
    units: [
      mkUnit('shipping', 'sell', 1, { name: '出荷の見通し', short: '出荷の見通し' }),
      mkUnit('empty-unit', 'house', 2, { name: '記事の無い取り組み', short: '空の取り組み', worksKeys: ['agri-irrigation'] }),
    ],
    articles: [],
  });
}

// 35本の写しの worksKeys は仮の値。正本（structure.json）の対応に置き換える（段4の記録 ⓪ の表）
export const WORKS_KEYS_BY_UNIT = Object.freeze({
  'eolica-system': ['agri-eolica-system'],
  hitorigoto: ['agri-voice-record'],
  minutes: ['auto-meeting-minutes'],
  'ai-workers': ['auto-openclaw'],
  'sns-delegate': ['mkt-sns-publisher'],
  'cms-app': ['agri-cultivation-manager'],
});

export function withWorksKeys(r, byUnit = WORKS_KEYS_BY_UNIT) {
  for (const u of r.units) u.worksKeys = [...(byUnit[u.id] ?? [])];
  return validated(r);
}

// 約70本：35本の写し＋合成35本（20本の取り組み・5本の続きもの・4本の分かれ目・同日の記事・取り組み5つの新しい枝）
export function roster70() {
  const branches = [mkBranch('extra', 7, { name: 'いろいろ', treeName: 'いろいろ', short: 'いろいろ' })];
  const units = [
    mkUnit('big-unit', 'think', 5),
    mkUnit('chain5', 'base', 4),
    mkUnit('forky', 'cms', 2),
    ...[1, 2, 3, 4, 5].map((k) => mkUnit(`ex${k}`, 'extra', k)),
  ];
  const articles = [];
  // 20本の取り組み（日付は1日おき・from なし）
  for (let k = 0; k < 20; k++) articles.push(mkArticle(hex12(0x1000 + k), addDays('2026-05-01', k * 2), 'think', 'big-unit'));
  // 5本の続きもの（すべて同じ日・from で鎖）
  for (let k = 0; k < 5; k++) {
    articles.push(
      mkArticle(hex12(0x2000 + k), '2026-11-01', 'base', 'chain5', {
        from: k === 0 ? null : hex12(0x2000 + k - 1),
        series: k === 0 ? '五本の続きもの' : null,
        label: `第${k + 1}回`,
      }),
    );
  }
  // 4本の分かれ目（頭の記事から4本・うち2本は同じ日）
  articles.push(mkArticle(hex12(0x3000), '2026-11-10', 'cms', 'forky', { series: '分かれる続きもの' }));
  ['A枝', 'B枝', 'C枝', 'D枝'].forEach((name, k) => {
    articles.push(mkArticle(hex12(0x3001 + k), addDays('2026-11-11', k >= 2 ? 1 : k), 'cms', 'forky', { from: hex12(0x3000), fork: name }));
  });
  // 取り組み5つの新しい枝（1取り組み1本）
  for (let k = 1; k <= 5; k++) articles.push(mkArticle(hex12(0x4000 + k), addDays('2026-12-01', k), 'extra', `ex${k}`));
  const r = withExtra({ branches, units, articles });
  if (r.articles.length !== 70) throw new Error(`テスト側の誤り：約70本のはずが ${r.articles.length} 本`);
  return r;
}

// 枝1・取り組み1・記事1だけ（根っこも無い）
export function onlyOne() {
  const r = emptyRoster();
  r.branches.push(mkBranch('solo', 1));
  r.units.push(mkUnit('solo-unit', 'solo', 1));
  r.articles.push(mkArticle(hex12(0xa001), '2026-12-10', 'solo', 'solo-unit'));
  return validated(r);
}

// 配列の並びを決まった3通りで変える（乱数は使わない）：逆順・ずらし・偶数番→奇数番
export const SHUFFLES = Object.freeze({
  reverse: (a) => [...a].reverse(),
  rotate7: (a) => [...a.slice(7 % a.length), ...a.slice(0, 7 % a.length)],
  evenOdd: (a) => [...a.filter((_, i) => i % 2 === 0), ...a.filter((_, i) => i % 2 === 1)],
});

// 枝・取り組み・記事の3つの配列を同じやり方で並べ替えた名簿
export function reordered(r, fn) {
  const c = JSON.parse(JSON.stringify(r));
  c.branches = fn(c.branches);
  c.units = fn(c.units);
  c.articles = fn(c.articles);
  return validated(c);
}

// 入れ物の中の数を全部たどって、有限でない数・負の数（指定の名前だけ）を探す
export function walkNumbers(v, visit, key = '$') {
  if (typeof v === 'number') visit(key, v);
  else if (Array.isArray(v)) v.forEach((x, i) => walkNumbers(x, visit, `${key}[${i}]`));
  else if (v !== null && typeof v === 'object') for (const k of Object.keys(v)) walkNumbers(v[k], visit, `${key}.${k}`);
}

export function badNumbers(v, nonNegativeKeys = ['width', 'height', 'r', 'halfWidth', 'len']) {
  const bad = [];
  walkNumbers(v, (path, n) => {
    if (!Number.isFinite(n)) bad.push(`${path}=${n}`);
    else if (n < 0 && nonNegativeKeys.includes(path.split('.').pop())) bad.push(`${path}=${n}（負）`);
  });
  return bad;
}
