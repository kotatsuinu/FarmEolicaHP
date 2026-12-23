// 知識の木 段8：研究ページの入口に置く小さな木（ビルド時に描く静的な絵・スクリプト不要）
// 計算は段6 の部品（layoutTree・renderTreeSvg）を呼ぶだけ。ここでは、木全体がリンク1つの飾りになるように、
// 押す所・文字・動く葉を外す（リンクの中に押す所を入れない。小さくて読めない文字を出さない）。
import type { TreeModel } from './model';
import { layoutTree, renderTreeSvg } from './treeLayout';

/** 木に咲いている記事の数（置き場所が付く前の新着は数えない） */
export function treeArticleCount(model: TreeModel): number {
  return [...(model.root ? [model.root] : []), ...model.branches].reduce((n, b) => n + b.articleCount, 0) + model.fresh.filter((a) => a.state !== "placed").length;
}

export function renderMiniTreeSvg(model: TreeModel): string {
  return renderTreeSvg(layoutTree(model, { mode: 'sp', width: 343 }))
    .replace(/^<svg [^>]*?viewBox="([^"]*)"[^>]*>/, '<svg viewBox="$1" aria-hidden="true" focusable="false">')
    .replace(/<g class="wind"[\s\S]*<\/svg>$/, '</svg>') // 舞う葉は絵のいちばん最後のまとまり
    .replace(/<text [\s\S]*?<\/text>/g, '')
    .replace(/<rect class="uh"[\s\S]*?<\/rect>/g, '')
    .replace(/<rect class="(?:glow|ubg|hit)"[^>]*\/>/g, '')
    .replace(/ (?:style|data-[a-z]+)="[^"]*"/g, '')
    .replace('id="gf"', 'id="ktm-gf"')
    .replaceAll('url(#gf)', 'url(#ktm-gf)');
}
