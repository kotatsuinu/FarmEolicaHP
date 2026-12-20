// 知識の木 段7：ブラウザで動く部分（Node の部品を読まない）
// 計算は段6 の部品（model・treeLayout）を呼ぶだけ。ここでは書き直さない。
import { buildTreeModel, parseTreeAnchor, type TreeModel, type TreeSource } from './model';
import { layoutTree, renderTreeSvg, treeViewport } from './treeLayout';

export function parseEmbeddedRoster(text: string): any {
  return JSON.parse(text);
}

export function drawTree(
  roster: TreeSource,
  clientWidth: number,
  opts: { intro?: boolean } = {},
): { mode: 'pc' | 'sp'; width: number; svg: string } {
  const vp = treeViewport(clientWidth);
  const svg = renderTreeSvg(layoutTree(buildTreeModel(roster), vp), { intro: opts.intro });
  return { mode: vp.mode, width: vp.width, svg };
}

interface Selection {
  branchId: string;
}

// ── 画面の部分（操作は親がブラウザで確かめる） ──
export function mountKnowledgeTree(doc: Document): void {
  const root = doc.getElementById('knowledge-tree');
  const dataEl = doc.getElementById('ktree-data');
  if (!root || !dataEl) return;
  const win = doc.defaultView;
  if (!win) return;
  try {
    const roster = parseEmbeddedRoster(dataEl.textContent ?? '');
    const model: TreeModel = buildTreeModel(roster);
    const allBranches = [...(model.root ? [model.root] : []), ...model.branches];
    const hero = doc.getElementById('ktree-hero') as HTMLElement;
    const wrap = doc.getElementById('ktree-treewrap') as HTMLElement;
    const stage = root.querySelector('.ktree-stage') as HTMLElement;
    const cmpName = doc.getElementById('ktree-cmpname');
    const reduce = !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const sections = Array.from(root.querySelectorAll<HTMLElement>('section.ktree-branch'));
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.ktree-branch-btn'));

    let sel: Selection | null = null;
    let first = true;
    let revealed = false;

    const isSp = () => root.classList.contains('is-sp');
    const svgEl = () => wrap.querySelector('#tree');
    const behavior = (): ScrollBehavior => (reduce ? 'auto' : 'smooth');
    // サイトの上のメニュー（画面に固定）の下端。帯の貼り付く位置と、進む先の位置をその下にそろえる
    const headerOffset = (): number => {
      const h = Array.from(doc.querySelectorAll<HTMLElement>('header')).find((el) => {
        const p = win.getComputedStyle(el).position;
        return (p === 'fixed' || p === 'sticky') && el.getBoundingClientRect().top <= 0;
      });
      return h ? Math.max(0, Math.round(h.getBoundingClientRect().bottom)) : 0;
    };
    const toTop = (el: HTMLElement, off = 0) => {
      win.scrollTo({ top: el.getBoundingClientRect().top + win.scrollY - headerOffset() - off, behavior: behavior() });
    };
    // アドレスの「#…」を今の選び方にそろえる（読み込み直しても同じ所が開く・戻ったら消す）
    const setHash = (hash: string) => {
      if (win.location.hash === hash) return;
      win.history.replaceState(win.history.state, '', hash || win.location.pathname + win.location.search);
    };
    const stickyOffset = () => (isSp() ? stage.offsetHeight + 10 : 16);

    function apply(swap: boolean) {
      const branch = sel ? allBranches.find((b) => b.id === sel!.branchId) ?? null : null;
      const on = !!branch;
      hero.classList.toggle('sel', on);
      const sv = svgEl();
      if (sv) {
        sv.classList.toggle('sel', on);
        sv.querySelectorAll('.th').forEach((g) => g.classList.toggle('on', on && (g as HTMLElement).dataset.t === branch!.id));
        sv.querySelectorAll('.uh.pick').forEach((r) => r.classList.remove('pick'));
      }
      sections.forEach((s) => s.classList.toggle('is-open', on && s.id === `branch-${branch!.id}`));
      buttons.forEach((b) => b.setAttribute('aria-expanded', String(on && b.dataset.branch === branch!.id)));
      if (cmpName) cmpName.textContent = branch ? branch.name : '';
      if (on && swap) {
        const open = root!.querySelector<HTMLElement>('section.ktree-branch.is-open');
        if (open) {
          open.classList.remove('swap');
          void open.offsetWidth;
          open.classList.add('swap');
        }
      }
    }

    function flash(unitId: string) {
      const u = doc.getElementById(`unit-${unitId}`);
      if (!u) return;
      toTop(u, stickyOffset());
      u.classList.add('flash');
      win!.setTimeout(() => u.classList.remove('flash'), 2700);
    }

    function select(branchId: string, unitIndex: number | null = null) {
      const branch = allBranches.find((b) => b.id === branchId);
      if (!branch) return;
      const was = sel;
      sel = { branchId };
      apply(!!was);
      let unitId: string | null = null;
      if (unitIndex !== null && branch.units[unitIndex]) {
        unitId = branch.units[unitIndex].id;
        svgEl()?.querySelector(`.th[data-t="${branchId}"] .uh[data-u="${unitIndex}"]`)?.classList.add('pick');
      }
      setHash(unitId ? `#unit-${unitId}` : `#branch-${branchId}`);
      const go = () => {
        if (unitId && branch.units.length > 1) flash(unitId);
        else toTop(hero, isSp() ? 0 : 12);
      };
      win!.setTimeout(go, was ? 60 : isSp() ? 80 : 420);
    }

    function back() {
      sel = null;
      apply(false);
      setHash('');
      toTop(hero, isSp() ? 0 : 12);
    }

    function step(d: number) {
      const ids = allBranches.map((b) => b.id);
      const i = sel ? ids.indexOf(sel.branchId) : -1;
      const next = ids[(i + d + ids.length) % ids.length];
      if (next) select(next);
    }

    function draw() {
      const out = drawTree(roster, doc.documentElement.clientWidth, { intro: first && !reduce });
      wrap.innerHTML = out.svg;
      root!.style.setProperty('--ktree-top', `${headerOffset()}px`);
      root!.classList.toggle('is-pc', out.mode === 'pc');
      root!.classList.toggle('is-sp', out.mode === 'sp');
      if (sel && !allBranches.some((b) => b.id === sel!.branchId)) sel = null;
      if (!revealed) {
        revealed = true;
        stage.removeAttribute('hidden');
        doc.documentElement.classList.add('js-ready');
      }
      apply(false);
      if (first) {
        first = false;
        if (!reduce) {
          win!.setTimeout(() => svgEl()?.classList.remove('intro'), 1900);
        }
      }
    }

    function applyAnchor() {
      const a = parseTreeAnchor(model, win!.location.hash);
      if (!a) return;
      const branch = allBranches.find((b) => b.id === a.branchId);
      if (!branch) return;
      if (a.kind === 'unit') select(a.branchId, branch.units.findIndex((u) => u.id === a.unitId));
      else select(a.branchId);
    }

    draw();

    // 木の絵：枝・花の穂（パソコンで木の全体が出ているときだけ）
    wrap.addEventListener('click', (e) => {
      const target = e.target as Element;
      const g = target.closest('[data-t]') as HTMLElement | null;
      if (!g) return;
      const u = (target as HTMLElement).dataset?.u;
      const pickable = u !== undefined && !isSp() && !sel;
      if (sel && sel.branchId === g.dataset.t && !pickable) return;
      select(g.dataset.t as string, pickable ? Number(u) : null);
    });
    const hov = (e: Event, on: boolean) => {
      const r = (e.target as Element).closest?.('.uh') as HTMLElement | null;
      if (!r) return;
      r.closest('.th')?.querySelector(`.spk[data-u="${r.dataset.u}"]`)?.classList.toggle('hov', on);
    };
    wrap.addEventListener('mouseover', (e) => hov(e, true));
    wrap.addEventListener('mouseout', (e) => hov(e, false));
    wrap.addEventListener('keydown', (e) => {
      const t = e.target as Element;
      if ((e.key === 'Enter' || e.key === ' ') && t.classList.contains('hit')) {
        e.preventDefault();
        const g = t.closest('[data-t]') as HTMLElement | null;
        if (g) select(g.dataset.t as string);
      }
    });

    // 枝を選ぶボタン・操作ボタン
    buttons.forEach((b) => b.addEventListener('click', () => select(b.dataset.branch as string)));
    root.querySelectorAll<HTMLButtonElement>('.ktree-controls button').forEach((b) =>
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'back') back();
        else if (act === 'prev') step(-1);
        else if (act === 'next') step(1);
      }),
    );

    // 取り組みへのリンク（一覧の上の nav.uj）
    root.querySelectorAll<HTMLAnchorElement>('nav.uj a').forEach((a) =>
      a.addEventListener('click', (e) => {
        const id = (a.getAttribute('href') ?? '').replace(/^#unit-/, '');
        if (!doc.getElementById(`unit-${id}`)) return;
        e.preventDefault();
        flash(id);
      }),
    );

    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sel) back();
    });
    win.addEventListener('hashchange', applyAnchor);

    let timer: number | undefined;
    win.addEventListener('resize', () => {
      win.clearTimeout(timer);
      timer = win.setTimeout(draw, 160);
    });

    applyAnchor();
  } catch (e) {
    console.error('[知識の木] ブラウザでの描画に失敗しました（一覧のまま表示します）', e);
  }
}
