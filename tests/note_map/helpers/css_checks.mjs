// 知識の木 段7：CSS を静的に読む判定の道具（P14・P18）。postcss で読む。
// 判定は「問題の理由の一覧」を返す。空なら問題なし。
import postcss from 'postcss';

const rulesOf = (css) => {
  const root = postcss.parse(css);
  const out = [];
  root.walkRules((rule) => {
    // @keyframes の中（from・to・50%）は規則に数えない
    let p = rule.parent;
    while (p && p.type !== 'root') {
      if (p.type === 'atrule' && /keyframes$/i.test(p.name)) return;
      p = p.parent;
    }
    out.push(rule);
  });
  return out;
};
const inReducedMotion = (rule) => {
  let p = rule.parent;
  while (p && p.type !== 'root') {
    if (p.type === 'atrule' && p.name === 'media' && /prefers-reduced-motion\s*:\s*reduce/.test(p.params)) return true;
    p = p.parent;
  }
  return false;
};
const clean = (v) => String(v).replace(/!important/gi, '').trim().toLowerCase();
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const decls = (rule) => (rule.nodes ?? []).filter((d) => d.type === 'decl');

export function isHiding(prop, value) {
  const p = prop.toLowerCase();
  const v = clean(value);
  if (p === 'display') return v === 'none';
  if (p === 'visibility') return v === 'hidden';
  if (p === 'opacity') return Number(v) === 0;
  if (p === 'height' || p === 'max-height') return /^0(px|rem|em|%)?$/.test(v);
  if (p === 'clip') return v !== 'auto';
  if (p === 'clip-path') return v !== 'none';
  if (p === 'content-visibility') return v === 'hidden';
  return false;
}
// :not(...) の中の .js-ready は数えない（「js-ready が無いとき」に隠す規則は外に隠す規則と同じ）
const underJsReady = (sel) => /\.js-ready\b/.test(sel.replace(/:not\([^)]*\)/g, ''));

// 隠す規則は、セレクタがすべて .js-ready を含むこと。例外は `.ktree [hidden]{display:none !important}` の1つ
export function hidingProblems(css) {
  const bad = new Set();
  for (const rule of rulesOf(css)) {
    for (const d of decls(rule)) {
      if (!isHiding(d.prop, d.value)) continue;
      for (const sel of rule.selectors.map(norm)) {
        const exception = sel === '.ktree [hidden]' && d.prop.toLowerCase() === 'display' && (d.important || /!important/i.test(d.value));
        if (!underJsReady(sel) && !exception) bad.add(`hide:${sel}|${d.prop.toLowerCase()}`);
      }
    }
  }
  return [...bad].sort();
}

// 「ある」側：.js-ready の下の絞り込みの規則・舞う葉・hidden 属性の例外
export function hidingRulesFound(css) {
  const found = { hiddenException: false, branchFilter: false, panelFilter: false, windHidden: false };
  for (const rule of rulesOf(css)) {
    for (const d of decls(rule)) {
      if (d.prop.toLowerCase() !== 'display' || clean(d.value) !== 'none') continue;
      for (const sel of rule.selectors.map(norm)) {
        if (sel === '.ktree [hidden]' && (d.important || /!important/i.test(d.value))) found.hiddenException = true;
        if (underJsReady(sel) && /\.ktree-branch:not\(\.is-open\)/.test(sel)) found.branchFilter = true;
        if (underJsReady(sel) && /:not\(\.sel\)/.test(sel) && /\.ktree-panel/.test(sel)) found.panelFilter = true;
        if (underJsReady(sel) && /\.ktree-hero\.sel/.test(sel) && /\.wind/.test(sel)) found.windHidden = true;
      }
    }
  }
  return found;
}

const tail = (sel, target) => {
  const s = norm(sel);
  return s === target || s.endsWith(` ${target}`) || s.endsWith(`>${target}`) || s.endsWith(`> ${target}`);
};
function px(value) {
  const m = /^(-?[\d.]+)(px|rem)$/.exec(clean(value));
  if (!m) return null;
  return m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16;
}
function sizeProblemsFor(css, targets, prop, min, code) {
  const rules = rulesOf(css);
  const out = [];
  for (const target of targets) {
    const vals = [];
    for (const rule of rules) {
      if (!rule.selectors.some((s) => tail(s, target))) continue;
      for (const d of decls(rule)) if (d.prop.toLowerCase() === prop) vals.push(d.value.trim());
    }
    if (vals.length === 0) out.push(`${code}-missing:${target}`);
    for (const v of vals) {
      const n = px(v);
      if (n === null) out.push(`${code}-unreadable:${target}|${v}`);
      else if (n < min) out.push(`${code}-small:${target}|${v}`);
    }
  }
  return out.sort();
}
export const FONT_TARGETS = ['.ti', '.ps', '.ul2', '.ktree-lead', '.ol', '.oa'];
export const TAP_TARGETS = ['.ac', '.ktree-branch-btn', '.ktree-controls button', '.uj a', '.oth-mag', '.oth-latest'];
export const fontProblems = (css) => sizeProblemsFor(css, FONT_TARGETS, 'font-size', 16, 'font');
export const tapProblems = (css) => sizeProblemsFor(css, TAP_TARGETS, 'min-height', 44, 'tap');

// 動きを減らす設定
const stops = (d) => {
  const v = clean(d.value);
  const p = d.prop.toLowerCase();
  if (p === 'animation' || p === 'transition') return v === 'none';
  if (p === 'animation-duration' || p === 'transition-duration') return v === '0.01ms' || /^0(s|ms)?$/.test(v);
  return false;
};
export function motionProblems(css) {
  const inRm = rulesOf(css).filter(inReducedMotion);
  const has = (re, pred) =>
    inRm.some((r) => r.selectors.some((s) => re.test(s)) && decls(r).some(pred));
  const out = [];
  if (inRm.length === 0) out.push('motion-no-media');
  if (!has(/\.ktree/, (d) => /^animation/i.test(d.prop) && stops(d))) out.push('motion-no-animation-stop');
  if (!has(/\.ktree/, (d) => /^transition/i.test(d.prop) && stops(d))) out.push('motion-no-transition-stop');
  if (!has(/\.wind/, (d) => d.prop.toLowerCase() === 'display' && clean(d.value) === 'none')) out.push('motion-no-wind-hide');
  return out.sort();
}
