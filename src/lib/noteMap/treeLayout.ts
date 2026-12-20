// 知識の木 段6：木の座標の計算と SVG の文字列（ブラウザでも動く純粋関数。Node の部品は読まない）
// 式は見本 note_map_design_mock/index.html の buildTree（416〜505 行）を、乱数を呼ぶ順番・回数・丸めの位置を変えずに移したもの。
// 乱数の種：枝＝hash(枝の識別)^seed／草＝77^seed／舞う葉＝2026^seed（seed 0 で見本と同じ絵）。
import type { TreeModel } from './model';

export type TreeMode = 'pc' | 'sp';
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Label {
  text: string;
  count: string | null;
  sub: string | null;
}

export interface TreeLayout {
  mode: TreeMode;
  width: number;
  height: number;
  top: number;
  ground: number;
  cx: number;
  branches: Array<{
    id: string;
    index: number;
    dir: 1 | -1;
    y: number;
    len: number;
    halfWidth: number;
    articleCount: number;
    unitCount: number;
    label: Label & { anchor: 'start' | 'end' };
    hit: Rect;
    units: Array<{
      id: string;
      index: number;
      label: string | null;
      hit: Rect | null;
      flowers: Array<{ articleId: string; x: number; y: number; r: number; isNew: boolean }>;
    }>;
  }>;
  roots: null | { articles: Array<{ articleId: string; x: number; y: number }>; label: Label; hit: Rect };
  // SVG の文字列の部品。乱数の消費順を見本と同じに保つため、計算と同時に組む。renderTreeSvg は演出の印を挟んでつなぐだけ
  svg: { head: string; tail: string };
}

type Pt = [number, number];
interface Curve {
  S0: Pt;
  C1: Pt;
  C2: Pt;
  E: Pt;
}

// ── 見本の部品（式は書き換えない） ──
const esc = (s: string): string =>
  String(s).replace(/[&<>"']/g, (c) => {
    const table: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return table[c] ?? c;
  });
const f = (n: number): number => Math.round(n * 10) / 10;
const hash = (s: string): number => {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const rng = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function leaf(x: number, y: number, ang: number, l: number, c: string): string {
  const w = l * 0.27;
  return `<path class="lf ${c}" transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})" d="M0 0C${f(l * 0.3)} ${f(-w)} ${f(l * 0.75)} ${f(-w * 0.85)} ${f(l)} 0C${f(l * 0.75)} ${f(w * 0.85)} ${f(l * 0.3)} ${f(w)} 0 0Z"/>`;
}

function ribbon(fn: (t: number) => Pt, w: (t: number) => number, n: number): string {
  const L: string[] = [];
  const R: string[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const p = fn(t);
    const a = fn(Math.max(0, t - 0.012));
    const b = fn(Math.min(1, t + 0.012));
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    dx /= m;
    dy /= m;
    const h = w(t);
    L.push(f(p[0] - dy * h) + ' ' + f(p[1] + dx * h));
    R.push(f(p[0] + dy * h) + ' ' + f(p[1] - dx * h));
  }
  return 'M' + L.join('L') + 'L' + R.reverse().join('L') + 'Z';
}

// ── 公開する部品 ──

// 画面の幅 780 以上ならパソコン（幅＝min(画面,1180)−60）、未満はスマホ（幅＝max(0, min(画面,430)−32)）
export function treeViewport(clientWidth: number): { mode: TreeMode; width: number } {
  const cw = typeof clientWidth === 'number' && Number.isFinite(clientWidth) && clientWidth > 0 ? clientWidth : 0;
  if (cw >= 780) return { mode: 'pc', width: Math.min(cw, 1180) - 60 };
  return { mode: 'sp', width: Math.max(0, Math.min(cw, 430) - 32) };
}

export function branchHalfWidth(count: number, mode: TreeMode): number {
  const wide = mode === 'pc';
  return (wide ? 1.7 : 1.3) + (wide ? 0.95 : 0.7) * Math.sqrt(count);
}

export function layoutTree(model: TreeModel, opts: { mode: TreeMode; width: number; seed?: number }): TreeLayout {
  const W = opts.width;
  const seed = opts.seed ?? 0;
  const wide = opts.mode === 'pc';
  const TH = model.branches;
  const n = TH.length;
  const gap = wide ? 80 : n > 6 ? 64 : 72;
  const top = wide ? 118 : 94;
  const spMax = wide ? 84 : 58;
  const y0 = top + (n - 1) * gap;
  const G = y0 + (wide ? 90 : 80);
  const H = G + (wide ? 70 : 76);
  const cx = W / 2;
  const maxLen = W / 2 - (wide ? 28 : 10);
  const sway = (y: number): number => cx + (wide ? 7 : 4) * Math.sin(((G - y) / (G - top + 70)) * Math.PI * 1.3);

  interface BranchGeom extends Curve {
    t: TreeModel['branches'][number];
    i: number;
    dir: 1 | -1;
    y: number;
    ys: number;
    len: number;
    nA: number;
    nU: number;
    hw: number;
  }
  const B: BranchGeom[] = TH.map((t, i) => {
    const dir: 1 | -1 = i % 2 ? 1 : -1;
    const y = y0 - i * gap;
    const nA = t.articleCount;
    const nU = t.units.length;
    const len = Math.min(maxLen, wide ? Math.max(196, 120 + nU * 66 + nA * 5) : Math.max(122, 64 + nU * 27 + nA * 2));
    const ys = y + (wide ? 30 : 24);
    const sx = sway(ys);
    return {
      t,
      i,
      dir,
      y,
      ys,
      len,
      nA,
      nU,
      S0: [sx, ys],
      C1: [sx + dir * len * 0.06, y - 3],
      C2: [sx + dir * len * 0.42, y + 15],
      E: [sx + dir * len, y - (wide ? 17 : 12)],
      hw: branchHalfWidth(nA, opts.mode),
    };
  });
  const bz = (b: Curve, t: number): Pt => {
    const u = 1 - t;
    return [
      u * u * u * b.S0[0] + 3 * u * u * t * b.C1[0] + 3 * u * t * t * b.C2[0] + t * t * t * b.E[0],
      u * u * u * b.S0[1] + 3 * u * u * t * b.C1[1] + 3 * u * t * t * b.C2[1] + t * t * t * b.E[1],
    ];
  };
  const tAt = (b: Curve, d: number): number => {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 22; k++) {
      const m = (lo + hi) / 2;
      if (Math.abs(bz(b, m)[0] - b.S0[0]) < d) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const lead = wide ? 2.1 : 1.6;
  const thw = (y: number): number => {
    let s = lead * lead;
    B.forEach((b) => {
      const k = Math.max(0, Math.min(1, (y - b.ys + 8) / 34));
      s += b.hw * b.hw * k * k * (3 - 2 * k);
    });
    return Math.sqrt(s) + (wide ? 9 : 6) * Math.exp(-(G - y) / (wide ? 12 : 10));
  };
  const lastB = B[n - 1];
  const yTop = lastB ? lastB.ys - (wide ? 46 : 36) : G - 80;

  let o = `" viewBox="0 0 ${f(W)} ${H}" style="--k:${wide ? 2.63 : 1}" role="group" aria-label="知識の木。枝を選ぶと、その枝の記事が開きます">`;
  o += `<defs><linearGradient id="gf" gradientUnits="userSpaceOnUse" x1="${f(cx - (wide ? 360 : W / 2))}" x2="${f(cx + (wide ? 360 : W / 2))}" y1="0" y2="0"><stop offset="0" stop-color="#4A3B32" stop-opacity="0"/><stop offset=".22" stop-color="#4A3B32" stop-opacity=".55"/><stop offset=".78" stop-color="#4A3B32" stop-opacity=".55"/><stop offset="1" stop-color="#4A3B32" stop-opacity="0"/></linearGradient></defs>`;
  const hr = wide ? Math.min((G - top) * 0.62, W * 0.3) : W * 0.47;
  o += `<circle cx="${f(cx)}" cy="${f((top + G) / 2 - (wide ? 18 : 10))}" r="${f(hr)}" fill="#E3ECE8" opacity=".6"/>`;
  // 地面と草
  const gw = wide ? 360 : W / 2;
  o += `<path d="M${f(cx - gw)} ${G}H${f(cx + gw)}" stroke="url(#gf)" stroke-width="1.4"/>`;
  const gr = rng(77 ^ seed);
  for (let k = 0; k < (wide ? 9 : 6); k++) {
    const x = cx + (gr() - 0.5) * gw * 1.5;
    if (Math.abs(x - cx) < 34) continue;
    const h = 5 + gr() * 5;
    o += `<path class="tuft" d="M${f(x)} ${G}q-2 ${f(-h * 0.6)} -4 ${f(-h)}M${f(x + 1)} ${G}q0 ${f(-h * 0.7)} 1 ${f(-h * 1.25)}M${f(x + 2)} ${G}q2 ${f(-h * 0.5)} 5 ${f(-h * 0.85)}"/>`;
  }

  // 根っこ（全体像の記事）
  const rootBranch = model.root;
  const RA = rootBranch ? rootBranch.units.flatMap((u) => u.articles) : [];
  let roots: TreeLayout['roots'] = null;
  if (rootBranch && RA.length > 0) {
    const m = RA.length;
    const span = wide ? 58 : 44;
    const dep = wide ? 40 : 42;
    const rootArticles: Array<{ articleId: string; x: number; y: number }> = [];
    let rt = `<g class="th rt" data-t="root" style="--i:0;--ox:${f(cx)}px;--oy:${G}px"><rect class="glow" rx="12" x="${f(cx - ((RA.length - 1) / 2) * (wide ? 58 : 44) - 16)}" y="${G + 3}" width="${f((RA.length - 1) * (wide ? 58 : 44) + 32 + (wide ? 150 : 112))}" height="${H - G - 6}"/><g class="pl">`;
    RA.forEach((a, k) => {
      const q = k - (m - 1) / 2;
      const ex = cx + q * span;
      const ey = G + dep - Math.abs(q) * 9;
      const R: Curve = { S0: [cx + q * 4, G - 4], C1: [cx + q * 10, G + 12], C2: [ex - q * 8, ey - 16], E: [ex, ey] };
      rootArticles.push({ articleId: a.id, x: ex, y: ey });
      rt += `<path class="rootp" d="${ribbon((t) => bz(R, t), (t) => 0.9 + (wide ? 3.6 : 2.8) * (1 - t), 12)}"/><ellipse cx="${f(ex)}" cy="${f(ey + 2)}" rx="${wide ? 5.4 : 4.8}" ry="${wide ? 3.8 : 3.4}" transform="rotate(${f(q * 24)} ${f(ex)} ${f(ey + 2)})" fill="#B87333" stroke="#8A5222" stroke-width=".8"/>`;
    });
    const rlx = cx + ((m - 1) / 2) * span + 18;
    rt += `</g><text class="tl" x="${f(rlx)}" y="${G + (wide ? 30 : 27)}">${esc(rootBranch.treeName)}${wide ? `<tspan class="tn" dx="9">根っこの${m}本</tspan>` : ''}</text>${wide ? '' : `<text class="tn" x="${f(rlx)}" y="${G + 42}">根っこ・記事 ${m}本</text>`}<text class="tc" x="${f(rlx)}" y="${G + 46}">${esc(rootBranch.short)}</text>`;
    rt += `<rect class="hit" tabindex="0" role="button" aria-label="${esc(rootBranch.name)}。記事${m}本" x="${f(cx - ((m - 1) / 2) * span - 16)}" y="${G + 3}" width="${f((m - 1) * span + 32 + (wide ? 150 : 112))}" height="${H - G - 6}"/></g>`;
    o += rt;
    roots = {
      articles: rootArticles,
      label: { text: rootBranch.treeName, count: wide ? `根っこの${m}本` : null, sub: wide ? null : `根っこ・記事 ${m}本` },
      hit: { x: cx - ((m - 1) / 2) * span - 16, y: G + 3, width: (m - 1) * span + 32 + (wide ? 150 : 112), height: H - G - 6 },
    };
  }

  // 幹
  o += `<path class="trunk" d="${ribbon(
    (t) => {
      const y = G + 1 - t * (G + 1 - yTop);
      return [sway(y), y];
    },
    (t) => thw(G + 1 - t * (G + 1 - yTop)),
    46,
  )}"/>`;
  const tx = sway(yTop);
  o += leaf(tx, yTop + 3, -92, wide ? 15 : 12, 'a') + leaf(tx, yTop + 6, -136, wide ? 12 : 10, 'b') + leaf(tx, yTop + 6, -48, wide ? 12 : 10, 'b');

  // 枝・花の穂・花
  const so = { base: wide ? 16 : 11, pm: wide ? 17 : 12, max: spMax, rmin: wide ? 4.2 : 3.2, rmax: wide ? 8 : 5.5, ll: wide ? 14 : 10 };
  const layoutBranches: TreeLayout['branches'] = [];
  B.forEach((b) => {
    const t = b.t;
    const rnd = rng(hash(t.id) ^ seed);
    const dir = b.dir;
    let s = `<g class="th" data-t="${t.id}" style="--i:${b.i + 1};--ox:${f(b.S0[0])}px;--oy:${f(b.S0[1])}px;--bd:${f(8 + rnd() * 4)}s;--bl:${f(-rnd() * 9)}s">@@G@@<g class="pl">`;
    s += `<path class="bgh" d="${ribbon((u) => bz(b, u), (u) => 1.15 + (b.hw - 1.15) * Math.pow(1 - u, 0.8), 28)}"/>`;
    const d0 = wide ? Math.min(104, b.len * 0.44) : Math.min(50, b.len * 0.42);
    const d1 = b.len - (wide ? 14 : 8);
    const sp = b.nU > 1 ? (d1 - d0) / (b.nU - 1) : 0;
    const ts = t.units.map((_, j) => tAt(b, b.nU > 1 ? d0 + sp * j : b.len * 0.76));
    // 葉
    const px = ts.map((u) => bz(b, u)[0]);
    const lw = t.treeName.length * (wide ? 15 : 13.5) + 12;
    for (let d = wide ? 44 : 30, j = 0; d < b.len - 14; d += (wide ? 34 : 26) + rnd() * 10, j++) {
      const u = tAt(b, d);
      const p = bz(b, u);
      if (px.some((x) => Math.abs(x - p[0]) < (wide ? 14 : 10))) continue;
      const a = 44 + rnd() * 28;
      const l = (wide ? 14 : 10) * (0.8 + rnd() * 0.5);
      s += leaf(p[0], p[1] - 1, dir > 0 ? -a : -(180 - a), l, j % 2 ? 'b' : 'a');
      if (b.len - d > lw && j % 2 === 0) s += leaf(p[0], p[1] + 2, dir > 0 ? a - 6 : 186 - a, l * 0.82, 'b');
    }
    s += leaf(b.E[0], b.E[1], dir > 0 ? -22 : -158, wide ? 17 : 12, 'a') + leaf(b.E[0], b.E[1], dir > 0 ? 16 : 164, wide ? 13 : 9, 'b');
    let hits = '';
    let gTop = b.y - 30;
    const layoutUnits: TreeLayout['branches'][number]['units'] = [];
    t.units.forEach((u, j) => {
      const P = bz(b, ts[j] ?? 0);
      P[1] -= 1;
      const A = u.articles;
      const nn = A.length;
      const pitch = Math.min(so.pm, (so.max - so.base) / nn);
      const h = so.base + nn * pitch + 2;
      const r = Math.max(so.rmin, Math.min(so.rmax, pitch * 0.5));
      const lean = dir * h * 0.05 + (rnd() - 0.5) * 5;
      const Tp: Pt = [P[0] + lean, P[1] - h];
      const C: Pt = [P[0] + lean * 0.15, P[1] - h * 0.55];
      const q = (v: number): Pt => [
        (1 - v) * (1 - v) * P[0] + 2 * v * (1 - v) * C[0] + v * v * Tp[0],
        (1 - v) * (1 - v) * P[1] + 2 * v * (1 - v) * C[1] + v * v * Tp[1],
      ];
      const hwid = b.nU > 1 ? Math.max(22, sp - 6) : Math.max(70, u.short.length * 11 + 18);
      const ux = (P[0] + Tp[0]) / 2;
      gTop = Math.min(gTop, Tp[1] - 22);
      s += `<g class="spk" data-u="${j}" style="transform-origin:${f(P[0])}px ${f(P[1])}px;--dl:${f(-rnd() * 7)}s"><rect class="ubg" rx="10" x="${f(ux - hwid / 2)}" y="${f(Tp[1] - 21)}" width="${f(hwid)}" height="${f(h + 27)}"/><g class="spi" style="transform-origin:${f(P[0])}px ${f(P[1])}px"><path class="stm" d="M${f(P[0])} ${f(P[1])}Q${f(C[0])} ${f(C[1])} ${f(Tp[0])} ${f(Tp[1])}"/>`;
      s += leaf(P[0], P[1] - 2, -132, so.ll, 'a') + leaf(P[0], P[1] - 2, -48, so.ll, 'b') + leaf(P[0] + lean * 0.2, P[1] - so.base * 0.55, -150, so.ll * 0.7, 'b') + leaf(P[0] + lean * 0.2, P[1] - so.base * 0.55, -30, so.ll * 0.7, 'a');
      const flowers: Array<{ articleId: string; x: number; y: number; r: number; isNew: boolean }> = [];
      A.forEach((a, k) => {
        const v = (so.base + (k + 0.5) * pitch) / h;
        const p = q(v);
        const sd = nn > 1 ? (k % 2 ? 1 : -1) * r * 0.8 : 0;
        const x = p[0] + sd;
        if (sd) s += `<path class="ped" d="M${f(p[0])} ${f(p[1] + r * 0.6)}L${f(x)} ${f(p[1])}"/>`;
        s += `<use href="#${a.isNew ? 'fln' : 'fl'}" transform="translate(${f(x)} ${f(p[1])}) rotate(${Math.round(rnd() * 80)}) scale(${f(r)})"/>`;
        flowers.push({ articleId: a.id, x, y: p[1], r, isNew: a.isNew });
      });
      s += `<circle cx="${f(Tp[0])}" cy="${f(Tp[1])}" r="1.5" fill="#2E6B5D"/>`;
      let unitLabel: string | null = null;
      if (wide && u.short && (b.nU === 1 || sp >= u.short.length * 11 + 8)) {
        unitLabel = u.short;
        s += `<text class="ul" x="${f(Tp[0])}" y="${f(Tp[1] - 8)}" text-anchor="middle">${esc(u.short)}</text>`;
      }
      s += '</g></g>';
      if (wide) hits += `<rect class="uh" data-u="${j}" rx="9" x="${f(ux - hwid / 2)}" y="${f(Tp[1] - 21)}" width="${f(hwid)}" height="${f(h + 27)}"><title>「${esc(u.name)}」の記事へ進む</title></rect>`;
      layoutUnits.push({
        id: u.id,
        index: j,
        label: unitLabel,
        hit: wide ? { x: ux - hwid / 2, y: Tp[1] - 21, width: hwid, height: h + 27 } : null,
        flowers,
      });
    });
    s += '</g>';
    const anc = dir > 0 ? 'end' : 'start';
    const lx = f(b.E[0]);
    s += wide
      ? `<text class="tl" x="${lx}" y="${b.y + 33}" text-anchor="${anc}">${esc(t.treeName)}<tspan class="tn" dx="9">${b.nA}本</tspan></text>`
      : `<text class="tl" x="${lx}" y="${b.y + 27}" text-anchor="${anc}">${esc(t.treeName)}</text><text class="tn" x="${lx}" y="${b.y + 41}" text-anchor="${anc}">取り組み ${b.nU}・記事 ${b.nA}本</text>`;
    s += `<text class="tc" x="${lx}" y="${b.y + 46}" text-anchor="${anc}">${esc(t.short)}</text>`;
    const x1 = Math.min(b.S0[0] + dir * 14, b.E[0] + dir * 12);
    const x2 = Math.max(b.S0[0] + dir * 14, b.E[0] + dir * 12);
    const gy = gTop - 3;
    const gh = b.y + (wide ? 45 : 49) - gy;
    s += `<rect class="hit" tabindex="0" role="button" aria-label="${esc(t.name)}。取り組み${b.nU}、記事${b.nA}本" x="${f(x1)}" y="${f(gy)}" width="${f(x2 - x1)}" height="${f(gh)}"/>` + hits + '</g>';
    o += s.replace('@@G@@', () => `<rect class="glow" rx="12" x="${f(x1)}" y="${f(gy)}" width="${f(x2 - x1)}" height="${f(gh)}"/>`);
    layoutBranches.push({
      id: t.id,
      index: b.i,
      dir,
      y: b.y,
      len: b.len,
      halfWidth: b.hw,
      articleCount: b.nA,
      unitCount: b.nU,
      label: {
        text: t.treeName,
        count: wide ? `${b.nA}本` : null,
        sub: wide ? null : `取り組み ${b.nU}・記事 ${b.nA}本`,
        anchor: anc,
      },
      hit: { x: x1, y: gy, width: x2 - x1, height: gh },
      units: layoutUnits,
    });
  });

  // 舞う葉
  const wr = rng(2026 ^ seed);
  const nw = wide ? 13 : 7;
  let wd = '<g class="wind" aria-hidden="true">';
  for (let k = 0; k < nw; k++) {
    const wy0 = top - 30 + wr() * (G - top - 60);
    const d = 11 + wr() * 9;
    const petal = k % 3 === 2;
    const l = petal ? (wide ? 7 : 5.5) : (wide ? 12.5 : 9) * (0.8 + wr() * 0.5);
    wd += `<g class="wl" style="--y0:${f(wy0)}px;--x1:${f(W + 30)}px;--y1:${f(wy0 + 40 + wr() * 90)}px;--d:${f(d)}s;--dl:${f(-wr() * d)}s"><g class="wb" style="--b:${f(1.8 + wr() * 1.6)}s"><g class="wr" style="--r:${f(1.3 + wr() * 1.4)}s">${
      petal
        ? `<path d="M0 0C${f(l * 0.62)} ${f(-l * 0.2)} ${f(l * 0.68)} ${f(-l)} 0 ${f(-l)}C${f(-l * 0.68)} ${f(-l)} ${f(-l * 0.62)} ${f(-l * 0.2)} 0 0Z" fill="#fff" stroke="#B87333" stroke-width=".8"/>`
        : leaf(0, 0, 0, l, k % 2 ? 'a' : 'b')
    }</g></g></g>`;
  }
  o += wd + '</g>';
  o += '</svg>';

  return {
    mode: opts.mode,
    width: W,
    height: H,
    top,
    ground: G,
    cx,
    branches: layoutBranches,
    roots,
    svg: { head: `<svg id="tree" class="${wide ? 'w' : 'p'}`, tail: o },
  };
}

// 座標の入れ物 → SVG の文字列（演出 intro は class に印を足すだけ）
export function renderTreeSvg(layout: TreeLayout, opts: { intro?: boolean } = {}): string {
  return layout.svg.head + (opts.intro ? ' intro' : '') + layout.svg.tail;
}
