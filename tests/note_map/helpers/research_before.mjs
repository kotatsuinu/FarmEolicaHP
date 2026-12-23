// 研究ページ「開発の記録」：名簿が無いときの欄（段8 で直す前の姿）。段8 の部品の描画と、段9 の本物の組み立ての両方で同じ見本を使う
// 直す前のコード（6c35775）の組み立て結果から写した欄。部品のつなぎ番号（8文字）は組み立てる場所で変わるので C とだけ書く
export const NOTES_SECTION_BEFORE =
  '<section class="sec inner" C> <h2 C>開発の記録</h2> <p class="lead" C>開発の裏話や技術的な詳細は note で連載しています。</p> <div class="notes" C> ' +
  '<a class="nrow" href="https://note.com/farm_eolica/m/mbcb8d61660c8" target="_blank" rel="noopener noreferrer" C> <span C><b C>農業DX実践シリーズ</b><small C>IoT・データ活用で農業を進化させる取り組みの記録。</small></span> <i aria-hidden="true" C>→</i> </a>' +
  '<a class="nrow" href="https://note.com/farm_eolica/m/m55c7e4d169fb" target="_blank" rel="noopener noreferrer" C> <span C><b C>農家通信（風の花だより）</b><small C>農園の日々や季節の話題をお届けする農家通信です。</small></span> <i aria-hidden="true" C>→</i> </a>' +
  ' </div> </section>';
// 開発用の描き方だけが足す印（部品の場所）を外し、つなぎ番号を C に置き換える。外すのはこの2つだけ
export const notesSectionHtml = (html) => {
  const i = html.indexOf('>開発の記録</h2>');
  const raw = html.slice(html.lastIndexOf('<section', i), html.indexOf('</section>', i) + '</section>'.length);
  const cids = new Set(raw.match(/data-astro-cid-[a-z0-9]{8}/g));
  if (cids.size !== 1) throw new Error(`「開発の記録」の欄のつなぎ番号が1種類でない：${[...cids].join(', ')}`);
  return raw.replace(/ data-astro-source-(?:file|loc)="[^"]*"/g, '').replace(/data-astro-cid-[a-z0-9]{8}/g, 'C');
};
