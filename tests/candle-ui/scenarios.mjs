// 問い合わせ画面の「変わってはいけない物」の入力17件（あらすじ ④(a)・F-601）。
// 入口の住所は今の実物から数えた（EstimateCalculator 109〜127行・QuantityEstimateCalculator 104〜117行・
// PurchaseGuide.astro 25〜26行・InfoBuy.astro 19行・dry-flower.astro 110行）。
// group: 'same'＝地域が増えない7件（1文字も変わらない）／'plus'＝地域が新しく必須になる9件（prefecture が1つ増えるだけ）／'honey'＝ホニーポット1件
const PERSON = { name: '山田花子', email: 'hanako@example.com' };

const N5_COMMON =
  'type=estimate&product=' + encodeURIComponent('カンパニュラのドライフラワー') +
  '&productUrl=' + encodeURIComponent('https://farmeolica.com/products/dry-flower/campanula/') +
  '&boxSize=' + encodeURIComponent('Mサイズ') + '&productSubtotal=3000';

export const SCENARIOS = [
  // N1 住所に何も付かない（5種別）
  { id: 'N1-purchase', group: 'plus', search: '', type: 'purchase', message: '購入についての質問です' },
  { id: 'N1-cultivation', group: 'same', search: '', type: 'cultivation-request', message: '栽培してほしい花があります' },
  { id: 'N1-visit', group: 'same', search: '', type: 'visit-lecture', message: '見学をお願いします' },
  { id: 'N1-estimate', group: 'plus', search: '', type: 'estimate', message: '見積もりをお願いします' },
  { id: 'N1-other', group: 'same', search: '', type: 'other', message: 'その他の相談です' },
  // N1 見積もりで「ご希望商品」「到着希望日」を入れた
  {
    id: 'N1-estimate-full', group: 'plus', search: '', type: 'estimate', message: '大口の見積もりです',
    productInfo: 'カンパニュラのドライフラワー（ヘッド）30個', desiredDate: '2026-12-24',
  },
  // N2 ?type=estimate
  { id: 'N2-plain', group: 'plus', search: '?type=estimate', type: null, message: '見積もりの相談' },
  {
    id: 'N2-input', group: 'plus', search: '?type=estimate', type: null, message: '見積もりの相談2',
    productInfo: 'スターチス 20本', desiredDate: '2027-01-10',
  },
  // N3 ?product=<商品名>&type=estimate
  {
    id: 'N3-plain', group: 'plus',
    search: '?product=' + encodeURIComponent('ドライフラワー') + '&type=estimate', type: null, message: 'この商品の見積もり',
  },
  {
    id: 'N3-input', group: 'plus',
    search: '?product=' + encodeURIComponent('ドライフラワー') + '&type=estimate', type: null, message: 'この商品の見積もり2',
    productInfo: 'ドライフラワー 大箱', desiredDate: '2027-02-01',
  },
  // N4 ?product=ロングステムドライフラワー&type=other（今は「その他」は選ばれず product は送られない）
  {
    id: 'N4-other', group: 'same',
    search: '?product=' + encodeURIComponent('ロングステムドライフラワー') + '&type=other', type: 'other', message: '在庫の相談',
  },
  {
    id: 'N4-to-estimate', group: 'plus',
    search: '?product=' + encodeURIComponent('ロングステムドライフラワー') + '&type=other', type: 'estimate', message: '見積もりに切り替え',
  },
  // N5 見積もり計算機（通常便）クール有無
  {
    id: 'N5-cool', group: 'same',
    search: '?' + N5_COMMON + '&prefecture=' + encodeURIComponent('東京都') + '&coolOption=' + encodeURIComponent('希望する') +
      '&shippingFee=1200&coolFee=330&totalEstimate=4530',
    type: null, message: 'クール便で届けてください',
  },
  {
    id: 'N5-nocool', group: 'same',
    search: '?' + N5_COMMON + '&prefecture=' + encodeURIComponent('大阪府') + '&coolOption=' + encodeURIComponent('希望なし') +
      '&shippingFee=1500&totalEstimate=4500',
    type: null, message: '通常便で届けてください',
  },
  // N6 見積もり計算機（クリックポスト）：shippingMode・shippingFee があり prefecture なし
  {
    id: 'N6-clickpost', group: 'plus',
    search: '?' + N5_COMMON + '&shippingMode=' + encodeURIComponent('クリックポスト（全国一律）') + '&shippingFee=185&totalEstimate=3185',
    type: null, message: 'クリックポストで',
  },
  // N7 数量つき計算機
  {
    id: 'N7-quantity', group: 'same',
    search: '?type=estimate&product=' + encodeURIComponent('カンパニュラのドライフラワー（ヘッド）') +
      '&productUrl=' + encodeURIComponent('https://farmeolica.com/products/dry-flower/campanula-head/') +
      '&quantity=' + encodeURIComponent('30個') + '&unitPrice=' + encodeURIComponent('100円/個') +
      '&boxSize=' + encodeURIComponent('60サイズ') + '&productSubtotal=3000&prefecture=' + encodeURIComponent('宮城県') +
      '&coolOption=' + encodeURIComponent('希望なし') + '&shippingFee=1100&totalEstimate=4100',
    type: null, message: '数量つきの見積もり',
  },
  // ホニーポット入り（送らない）
  { id: 'honeypot', group: 'honey', search: '', type: 'other', message: 'ボットの書き込み', honeypot: 'spam' },
].map((s) => ({ ...PERSON, ...s }));

export const WITH_PREFECTURE = SCENARIOS.filter((s) => s.group === 'plus').map((s) => s.id);
