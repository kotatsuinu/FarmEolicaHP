// 段3-A（T-13）：種類ページから、区画ごとの「商品 → 値段」を取り出す道具。テスト側だけで持つ（実装のコードは読み込まない）。
// 区画は部品が付ける class で見分ける（日本語・英語とも同じ部品の class）：
//   shelf = pc（棚のカード）／later = row（これから出る花の行）／past = pp（これまでの花）／list = li（値段の一覧・花束）
// 日本語側：<a class="…" href="/products/<slug>">…</a>。英語側：商品ページへのリンクを付けず、data-product="<slug>" を付けた要素
const AREAS = ['shelf', 'later', 'past', 'list'];
const CLASS_TO_AREA = { pc: 'shelf', row: 'later', pp: 'past', li: 'list' };

export const emptyAreas = () => Object.fromEntries(AREAS.map((a) => [a, new Map()]));
const tagClass = (tag) => (/\bclass="([^"]*)"/.exec(tag)?.[1] ?? '').split(/\s+/);
const priceIn = (s) => {
  const m = /¥\s*([\d,]+)/.exec(s);
  return m ? Number(m[1].replace(/,/g, '')) : null;
};
const areaOf = (tag) => {
  const hit = tagClass(tag).find((c) => CLASS_TO_AREA[c]);
  return hit ? CLASS_TO_AREA[hit] : null;
};

/** 日本語ページ（段0の写し）。<a … href="/products/<slug>"> の開きタグから </a> まで */
export function jaAreas(html) {
  const res = emptyAreas();
  const re = /<a\b[^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const href = /\bhref="\/products\/([^"/]+\/[^"/]+)\/?"/.exec(tag)?.[1];
    const area = areaOf(tag);
    if (!href || !area) continue;
    const end = html.indexOf('</a>', m.index);
    res[area].set(href, priceIn(html.slice(m.index, end)));
  }
  return res;
}

/** 英語ページ。data-product を持つ要素の開きタグから、次の data-product か </section> まで */
export function enAreas(html) {
  const res = emptyAreas();
  const re = /<[a-z][^>]*\bdata-product="([^"]+)"[^>]*>/g;
  const found = [...html.matchAll(re)];
  found.forEach((m, i) => {
    const area = areaOf(m[0]);
    if (!area) return;
    const next = found[i + 1]?.index ?? html.length;
    const sec = html.indexOf('</section>', m.index);
    const end = Math.min(next, sec === -1 ? html.length : sec);
    res[area].set(m[1], priceIn(html.slice(m.index, end)));
  });
  return res;
}

/** 区画ごとの中身を、比べやすい配列にする（slug 順） */
export const plain = (areas) =>
  Object.fromEntries(AREAS.map((a) => [a, [...areas[a].entries()].sort(([x], [y]) => x.localeCompare(y))]));

/** 商品の区画（棚・これから・これまで）の件数の合計。値段の一覧（list）は数えない（同じ商品が重なるため） */
export const countProducts = (areas) => ['shelf', 'later', 'past'].reduce((n, a) => n + areas[a].size, 0);

/** ブロックの文字（タグを外して空白をそろえる）。slug の要素の中身を読むのに使う */
export function textOfProduct(html, slug) {
  const re = /<[a-z][^>]*\bdata-product="([^"]+)"[^>]*>/g;
  const found = [...html.matchAll(re)];
  const i = found.findIndex((m) => m[1] === slug);
  if (i < 0) return null;
  const next = found[i + 1]?.index ?? html.length;
  const sec = html.indexOf('</section>', found[i].index);
  const end = Math.min(next, sec === -1 ? html.length : sec);
  return stripTags(html.slice(found[i].index, end));
}

export const stripTags = (s) =>
  s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** 画像の alt を除いた「見える文字」＋ alt（商品名が alt にだけ入る場合も拾う） */
export const altsOf = (s) => [...s.matchAll(/\balt="([^"]*)"/g)].map((m) => m[1]);
