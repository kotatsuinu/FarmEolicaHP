// 知識の木 段6：名簿 → 枝・取り組み・記事の並び（ブラウザでも動く純粋関数。Node の部品は読まない）
// 決めごとの正本：farm-eolica-docs/03_system/official_website/note_map_stage6_tdd_record.md ⓪
import type { NoteMapRoster, NoteMapArticle } from './load';

// ブラウザへ埋め込む名簿（price・articleId が無い）も受け取れるようにする
export type TreeSourceArticle = Omit<NoteMapArticle, 'price' | 'articleId'> & { price?: number | null; articleId?: string | null };
export interface TreeSource {
  asOf: string;
  branches: NoteMapRoster['branches'];
  units: NoteMapRoster['units'];
  articles: TreeSourceArticle[];
}

export type TreeArticle = Omit<TreeSourceArticle, 'price'> & { isNew: boolean };

export interface TreeRailNode {
  article: TreeArticle;
  next: TreeRailNode | null;
  forks: TreeFork[];
}
export interface TreeFork {
  name: string | null;
  node: TreeRailNode;
}
export interface TreeRail {
  series: string | null;
  head: TreeRailNode;
}
export interface TreeUnit {
  id: string;
  branch: string;
  order: number;
  name: string;
  short: string;
  line: string;
  worksKeys: string[];
  articles: TreeArticle[];
  loose: TreeArticle[];
  rails: TreeRail[];
}
export interface TreeBranch {
  id: string;
  order: number;
  name: string;
  treeName: string;
  short: string;
  line: string;
  units: TreeUnit[];
  articleCount: number;
  unitCount: number;
}
export interface TreeModel {
  asOf: string;
  root: TreeBranch | null;
  branches: TreeBranch[];
  fresh: TreeArticle[];
}

export type TreeAnchor =
  | { kind: 'unit'; branchId: string; unitId: string }
  | { kind: 'branch'; branchId: string }
  | null;

const ROOT_ID = 'root';
const NEW_DAYS = 14;
const FRESH_COUNT = 3;
export const KNOWLEDGE_TREE_PATH = '/products/research/knowledge-tree/';

// 'YYYY-MM-DD' の日数（時刻帯に左右されない）。読めなければ NaN
function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000;
}

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

// 公開日の古い順・同日は識別の昇順
function cmpDateId(a: TreeArticle, b: TreeArticle): number {
  return cmpStr(a.publishedOn, b.publishedOn) || cmpStr(a.id, b.id);
}

// from の親を必ず先に、そのうえで公開日の古い順・同日は識別の昇順（優先度つきの位相順）
function orderArticles(list: TreeArticle[]): TreeArticle[] {
  const ids = new Set(list.map((a) => a.id));
  const placed = new Set<string>();
  const remaining = [...list];
  const out: TreeArticle[] = [];
  while (remaining.length > 0) {
    let pickIndex = -1;
    for (let i = 0; i < remaining.length; i++) {
      const a = remaining[i];
      if (a.from !== null && ids.has(a.from) && !placed.has(a.from)) continue;
      if (pickIndex < 0 || cmpDateId(a, remaining[pickIndex]) < 0) pickIndex = i;
    }
    if (pickIndex < 0) {
      // 循環（検査を通った名簿では起きない）。止まらないよう、残りの先頭を日付・識別の順で出す
      pickIndex = 0;
      for (let i = 1; i < remaining.length; i++) if (cmpDateId(remaining[i], remaining[pickIndex]) < 0) pickIndex = i;
    }
    const [picked] = remaining.splice(pickIndex, 1);
    placed.add(picked.id);
    out.push(picked);
  }
  return out;
}

function buildUnitArticles(ordered: TreeArticle[]): { loose: TreeArticle[]; rails: TreeRail[] } {
  const ids = new Set(ordered.map((a) => a.id));
  // 同じ取り組みの中に親がいる記事だけを「続き」とみなす
  const parentOf = (a: TreeArticle): string | null => (a.from !== null && ids.has(a.from) ? a.from : null);
  const children = new Map<string, TreeArticle[]>();
  for (const a of ordered) {
    const p = parentOf(a);
    if (p === null) continue;
    const list = children.get(p);
    if (list) list.push(a);
    else children.set(p, [a]);
  }
  const node = (a: TreeArticle): TreeRailNode => {
    const kids = children.get(a.id) ?? [];
    if (kids.length === 0) return { article: a, next: null, forks: [] };
    if (kids.length >= 2 || kids.some((k) => !!k.fork)) {
      return {
        article: a,
        next: null,
        forks: kids.map((k) => ({ name: k.fork || k.label || null, node: node(k) })),
      };
    }
    return { article: a, next: node(kids[0]), forks: [] };
  };
  const loose: TreeArticle[] = [];
  const rails: TreeRail[] = [];
  for (const a of ordered) {
    if (parentOf(a) !== null) continue;
    if (!children.has(a.id)) loose.push(a);
    else rails.push({ series: a.series, head: node(a) });
  }
  return { loose, rails };
}

export function buildTreeModel(roster: TreeSource): TreeModel {
  const asOfDay = dayNumber(roster.asOf);
  const toTree = (a: TreeSourceArticle): TreeArticle => {
    const { price: _price, ...rest } = a;
    const diff = asOfDay - dayNumber(a.publishedOn);
    return { ...rest, isNew: diff <= NEW_DAYS };
  };

  const byUnit = new Map<string, TreeArticle[]>();
  const everything: TreeArticle[] = [];
  for (const a of roster.articles) {
    const t = toTree(a);
    everything.push(t);
    if (a.state !== 'placed' || a.unit === null) continue;
    const list = byUnit.get(a.unit);
    if (list) list.push(t);
    else byUnit.set(a.unit, [t]);
  }

  const unitsByBranch = new Map<string, TreeUnit[]>();
  for (const u of roster.units) {
    const arts = byUnit.get(u.id);
    if (!arts || arts.length === 0) continue;
    const articles = orderArticles(arts);
    const { loose, rails } = buildUnitArticles(articles);
    const unit: TreeUnit = {
      id: u.id,
      branch: u.branch,
      order: num(u.order),
      name: str(u.name),
      short: str(u.short),
      line: str(u.line),
      worksKeys: strList(u.worksKeys),
      articles,
      loose,
      rails,
    };
    const list = unitsByBranch.get(u.branch);
    if (list) list.push(unit);
    else unitsByBranch.set(u.branch, [unit]);
  }

  const built: TreeBranch[] = [];
  for (const b of roster.branches) {
    const units = unitsByBranch.get(b.id);
    if (!units || units.length === 0) continue;
    units.sort((p, q) => p.order - q.order || cmpStr(p.id, q.id));
    built.push({
      id: b.id,
      order: num(b.order),
      name: str(b.name),
      treeName: str(b.treeName),
      short: str(b.short),
      line: str(b.line),
      units,
      articleCount: units.reduce((s, u) => s + u.articles.length, 0),
      unitCount: units.length,
    });
  }
  built.sort((p, q) => p.order - q.order || cmpStr(p.id, q.id));

  const fresh = [...everything].sort((p, q) => cmpStr(q.publishedOn, p.publishedOn) || cmpStr(p.id, q.id)).slice(0, FRESH_COUNT);

  return {
    asOf: roster.asOf,
    root: built.find((b) => b.id === ROOT_ID) ?? null,
    branches: built.filter((b) => b.id !== ROOT_ID),
    fresh,
  };
}

function allBranchesOf(model: TreeModel): TreeBranch[] {
  return [...(model.root ? [model.root] : []), ...model.branches];
}

export function parseTreeAnchor(model: TreeModel, hash: string | undefined | null): TreeAnchor {
  if (typeof hash !== 'string') return null;
  const branches = allBranchesOf(model);
  if (hash.startsWith('#unit-')) {
    const id = hash.slice('#unit-'.length);
    if (id === '') return null;
    for (const b of branches) {
      for (const u of b.units) if (u.id === id) return { kind: 'unit', branchId: b.id, unitId: u.id };
    }
    return null;
  }
  if (hash.startsWith('#branch-')) {
    const id = hash.slice('#branch-'.length);
    if (id === '') return null;
    for (const b of branches) if (b.id === id) return { kind: 'branch', branchId: b.id };
    return null;
  }
  return null;
}

export function worksKeyLink(model: TreeModel, key: string): string | null {
  if (typeof key !== 'string' || key === '') return null;
  for (const b of allBranchesOf(model)) {
    for (const u of b.units) {
      if (u.worksKeys.includes(key)) return `${KNOWLEDGE_TREE_PATH}#unit-${u.id}`;
    }
  }
  return null;
}
