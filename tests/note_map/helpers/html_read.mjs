// 知識の木 段7：HTML を parse5 で読む小さな道具。無いものを読んでも例外にしない
// （雛形・実装の途中でも、赤は「確かめの外れ」として出る。道具の例外にしない）
import { parse } from 'parse5';

export const readHtml = (html) => parse(html);

export function* walk(n) {
  if (!n) return;
  yield n;
  for (const c of n.childNodes ?? []) yield* walk(c);
}
const isEl = (n) => typeof n?.tagName === 'string';
export const attr = (n, name) => n?.attrs?.find((a) => a.name === name)?.value ?? null;
export const hasAttr = (n, name) => !!n?.attrs?.some((a) => a.name === name);
export const attrNames = (n) => (n?.attrs ?? []).map((a) => a.name);
const classesOf = (n) => (attr(n, 'class') ?? '').split(/\s+/).filter(Boolean);

export function text(n) {
  if (!n) return '';
  let s = '';
  for (const x of walk(n)) if (x.nodeName === '#text') s += x.value;
  return s;
}

// 複合セレクタ：tag #id .class [a] [a=v] [a^=v]（"" 付きも可）
function parseCompound(src) {
  const c = { tag: null, id: null, classes: [], attrs: [] };
  const re = /^([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:(\^?=)"?([^\]"]*)"?)?\]/y;
  let m;
  let pos = 0;
  while (pos < src.length && (re.lastIndex = pos, (m = re.exec(src)))) {
    if (m[1]) c.tag = m[1];
    else if (m[2]) c.id = m[2];
    else if (m[3]) c.classes.push(m[3]);
    else c.attrs.push({ name: m[4], op: m[5] ?? null, value: m[6] ?? null });
    pos = re.lastIndex;
  }
  if (pos !== src.length) throw new Error(`テスト側の誤り：読めないセレクタ ${src}`);
  return c;
}
function matchCompound(n, c) {
  if (!isEl(n)) return false;
  if (c.tag && n.tagName !== c.tag) return false;
  if (c.id && attr(n, 'id') !== c.id) return false;
  const cl = classesOf(n);
  if (!c.classes.every((k) => cl.includes(k))) return false;
  return c.attrs.every((a) => {
    const v = attr(n, a.name);
    if (a.op === null) return v !== null;
    if (v === null) return false;
    return a.op === '=' ? v === a.value : v.startsWith(a.value);
  });
}
// 「A B」（子孫）と「A > B」（子）だけ
export function select(root, sel) {
  if (!root) return [];
  const parts = sel.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
  const steps = [];
  let direct = false;
  for (const p of parts) {
    if (p === '>') direct = true;
    else {
      steps.push({ c: parseCompound(p), direct });
      direct = false;
    }
  }
  const out = [];
  const visit = (n, stepIdx, anc) => {
    for (const ch of n.childNodes ?? []) {
      if (!isEl(ch)) continue;
      // ch が最後の段に合うか（祖先の連鎖を確かめる）
      if (matchCompound(ch, steps[steps.length - 1].c) && chainOk(ch, anc, steps.length - 2)) out.push(ch);
      visit(ch, stepIdx, [...anc, ch]);
    }
  };
  const chainOk = (el, anc, k) => {
    // anc は el の祖先（root の直下から el の親まで）。root 自身は祖先に数えない
    if (k < 0) return true;
    const need = steps[k];
    const lastDirect = steps[k + 1].direct;
    const ancs = anc;
    if (lastDirect) {
      const parent = ancs[ancs.length - 1];
      return !!parent && matchCompound(parent, need.c) && chainOk(parent, ancs.slice(0, -1), k - 1);
    }
    for (let i = ancs.length - 1; i >= 0; i--) if (matchCompound(ancs[i], need.c) && chainOk(ancs[i], ancs.slice(0, i), k - 1)) return true;
    return false;
  };
  visit(root, 0, []);
  return out;
}
export const selectOne = (root, sel) => select(root, sel)[0] ?? null;
