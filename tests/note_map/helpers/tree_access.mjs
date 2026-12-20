// 知識の木 段6：木の計算の結果を読む道具。
// 無いものを読んでも例外にせず「空の入れ物」を返す（雛形・実装の途中でも、赤は「確かめの外れ」として出る。道具の例外にしない）
export const NONE_UNIT = Object.freeze({ id: null, articles: [], loose: [], rails: [], worksKeys: [], articleCount: -1 });
export const NONE_BRANCH = Object.freeze({ id: null, units: [], articleCount: -1, unitCount: -1 });

export const allBranches = (model) => [...(model.root ? [model.root] : []), ...model.branches];
export const branchOf = (model, id) => allBranches(model).find((b) => b.id === id) ?? NONE_BRANCH;
export const unitOf = (model, id) => {
  for (const b of allBranches(model)) for (const u of b.units) if (u.id === id) return u;
  return NONE_UNIT;
};
export const treeArticles = (model) => allBranches(model).flatMap((b) => b.units.flatMap((u) => u.articles));
export const ids = (arr) => arr.map((a) => a.id);

// 続きもの・分かれ目を、比べやすい入れ子の形にする
export const shape = (n) => ({
  id: n.article.id,
  next: n.next ? shape(n.next) : null,
  forks: n.forks.map((f) => ({ name: f.name, node: shape(f.node) })),
});
export const leafN = (id) => ({ id, next: null, forks: [] });
export const lineN = (id, next) => ({ id, next, forks: [] });
export const forkN = (id, ...forks) => ({ id, next: null, forks: forks.map(([name, node]) => ({ name, node })) });
export const railIds = (n) => {
  const out = [];
  const walk = (x) => {
    out.push(x.article.id);
    if (x.next) walk(x.next);
    for (const f of x.forks) walk(f.node);
  };
  walk(n);
  return out;
};

// 絵の側
export const NONE_LBRANCH = Object.freeze({
  id: null, index: NaN, dir: NaN, y: NaN, len: NaN, halfWidth: NaN, articleCount: NaN, unitCount: NaN,
  label: { text: null, count: null, sub: null, anchor: null }, hit: null, units: [],
});
export const NONE_ROOTS = Object.freeze({ articles: [], label: { text: null, count: null, sub: null }, hit: null });
export const lbranch = (layout, id) => layout.branches.find((b) => b.id === id) ?? NONE_LBRANCH;
export const lroots = (layout) => layout.roots ?? NONE_ROOTS;
export const allFlowers = (layout) => layout.branches.flatMap((b) => b.units.flatMap((u) => u.flowers));
export const r1 = (n) => Math.round(n * 10) / 10; // 見本の f（SVG に出る丸め）。実装とは別に書いた
