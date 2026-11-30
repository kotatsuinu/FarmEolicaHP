// GENIAC-PRIZE 2026 特設ページ（/products/research/geniac-prize-2026/）のデータ。
// 新しい関連記事はこの配列に足す（グループの見出しごと。足せば特設ページに自動で並ぶ）。

/** デモ動画の YouTube 動画 ID。公開後に実際の ID へ差し替える（ここ1か所だけ） */
export const GENIAC_VIDEO_ID = 'PENDING_VIDEO_ID';

export const GENIAC_OFFICIAL_URL = 'https://geniac-prize.nedo.go.jp/theme1/';

export interface GeniacArticle {
  title: string;
  url: string;
}
export interface GeniacArticleGroup {
  heading: string;
  articles: GeniacArticle[];
}

export const geniacArticleGroups: GeniacArticleGroup[] = [
  {
    heading: '声で記録する',
    articles: [
      { title: '「作業日誌」を書くのをやめたい。音声入力とAI', url: 'https://note.com/farm_eolica/n/n40774c92226d' },
      { title: '【前編】ひとりごとが指示書に｜スマホに喋ってボタンを押すだけで、アイデアドラフトが自動で整理され、AIへの指示まで済む仕組み', url: 'https://note.com/farm_eolica/n/neef73f307b81' },
      { title: '軍手のまま、腕時計に話すだけ。一人農家がAIと作りはじめた、畑の音声メモアプリ｜temoco開発記', url: 'https://note.com/farm_eolica/n/n43911aea4b62' },
      { title: '録った声がドライブに届くと、何ができるのか。農家が自作した音声メモアプリ「temoco」をApp Storeで公開しました', url: 'https://note.com/farm_eolica/n/nb2130f15dbdd' },
    ],
  },
  {
    heading: '記録がたまる場所',
    articles: [
      { title: '【農家自作アプリ全解剖】営農のすべてをデータにしたくて、栽培管理アプリを自分で作った話｜CMS① 全体概要', url: 'https://note.com/farm_eolica/n/n2d6405fb21a2' },
      { title: '【農家自作アプリ全解剖】やったことの全部を、作付けに紐づけて記録する場所｜CMS② 栽培管理', url: 'https://note.com/farm_eolica/n/nd405add56ac4' },
      { title: '畑の遠隔自動制御システムを、一人農家が低コストで全て自作した話について', url: 'https://note.com/farm_eolica/n/n6cb38b24dc84' },
    ],
  },
  {
    heading: 'AIとの付き合い方',
    articles: [
      { title: '脱クラウド宣言。GT 1030からRTX 5060 Tiへ。ローカルAIが農業を変える日', url: 'https://note.com/farm_eolica/n/n8b6a289a1eca' },
      { title: 'AIに、首輪をつける ― 渡すつもりのなかった.envが、そのまま文脈に入っていた【一気読み版】', url: 'https://note.com/farm_eolica/n/n3d49bc1f1180' },
    ],
  },
];
