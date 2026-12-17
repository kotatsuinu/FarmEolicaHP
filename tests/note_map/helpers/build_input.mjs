// buildRoster の入力を作る道具（最初の35本の名簿を正本・前回に見立てる）
import { ID, art, base, newArticle, structureOf } from './roster.mjs';

export const ASOF = '2026-12-18';
export const GEN = '2026-12-18T06:00:00+09:00';

// 配信の1件（rss.mjs の出力と同じ形）。公開日（日本時間）と時刻は引数で
export function feedItem(id, over = {}) {
  const publishedOn = over.publishedOn ?? '2026-12-16';
  return {
    id,
    url: `https://note.com/farm_eolica/n/${id}`,
    title: `配信の題 ${id}`,
    publishedOn,
    publishedAt: Date.parse(`${publishedOn}T12:00:00+09:00`),
    ...over,
  };
}

// 正本の記事（articles.json の形＝名簿の記事から state・thumb を除いたもの）
export function sourceArticles(roster = base()) {
  return roster.articles.map(({ state: _s, thumb: _t, ...rest }) => rest);
}
// 正本に足す、置き場所つきの記事（from・fork なし。測る①と同じ取り組みに置く）
export function placedExtra(id, over = {}) {
  const { state: _s, thumb: _t, ...rest } = art(base(), ID.measure1);
  return { ...rest, id, url: `https://note.com/farm_eolica/n/${id}`, title: `正本の題 ${id}`, publishedOn: '2026-12-14', from: null, fork: null, ...over };
}

// ほかの読みもの5つの取れた結果（structure.magazines の識別ごと）。latest の元になる配信の項目を1〜2件
export function okOthers(roster = base(), overrides = {}) {
  return roster.others.map((o, i) => {
    if (o.id in overrides) return { id: o.id, ...overrides[o.id] };
    return {
      id: o.id,
      ok: true,
      items: [
        feedItem(`n${(i + 1).toString(16).repeat(12)}`, { title: `${o.name}の最新`, publishedOn: '2026-12-10' }),
        feedItem(`n${(i + 6).toString(16).repeat(12)}`, { title: `${o.name}の1つ前`, publishedOn: '2026-12-03' }),
      ],
    };
  });
}

export function input(over = {}) {
  const r = base();
  return {
    structure: structureOf(r),
    articles: sourceArticles(r),
    agriItems: [],
    others: okOthers(r),
    previous: null,
    asOf: ASOF,
    generatedAt: GEN,
    thumbIds: new Set(),
    removeIds: [],
    ...over,
  };
}

// 名簿 r の前回版：日付だけ動かし、ほかの読みものの最後に取れた日を fetchedOn にする
export function previousWith(fetchedOnById = {}, asOf = '2026-12-17') {
  const r = base();
  r.asOf = asOf;
  r.generatedAt = `${asOf}T06:00:12+09:00`;
  for (const o of r.others) o.fetchedOn = fetchedOnById[o.id] ?? asOf;
  return r;
}

export { ID, art, base, newArticle };
