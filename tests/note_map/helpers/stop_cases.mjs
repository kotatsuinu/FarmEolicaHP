// 「止まる」入力の一覧。正しい名簿の深いコピーを1か所だけ壊して作る（どの規則で止まったかを1つに特定できる）
// 期待（reason）は あらすじ §6 の表から手で書いた。実装の出力から写さない
import { ID, art, base, newArticle } from './roster.mjs';
import { R } from './reasons.mjs';

const own = (r) => art(r, ID.measure1);
const m = (id) => `https://note.com/farm_eolica/n/${id}`;

// { id, name, reason, mutate(r) → r, opts? }。opts があるもの（前回の名簿が要る）は load.ts からは流せない
export const STOP_CASES = [
  // V2
  { id: 'V2', name: 'schemaVersion 0', reason: R.schema, mutate: (r) => ((r.schemaVersion = 0), r) },
  { id: 'V2', name: 'schemaVersion 2', reason: R.schema, mutate: (r) => ((r.schemaVersion = 2), r) },
  { id: 'V2', name: 'schemaVersion 欠落', reason: R.schema, mutate: (r) => (delete r.schemaVersion, r) },
  { id: 'V2', name: 'schemaVersion 文字列 "1"', reason: R.schema, mutate: (r) => ((r.schemaVersion = '1'), r) },
  // V3
  {
    id: 'V3',
    name: '同じ id を2件',
    reason: R.dupId,
    mutate: (r) => (r.articles.push({ ...structuredClone(r.articles[0]), title: '別の題' }), r),
  },
  // V4
  { id: 'V4', name: '枝が定義に無い', reason: R.unknownBranch, mutate: (r) => ((own(r).branch = 'nowhere'), r) },
  { id: 'V4', name: '取り組みが定義に無い', reason: R.unknownUnit, mutate: (r) => ((own(r).unit = 'nowhere-unit'), r) },
  // V5
  { id: 'V5', name: 'unit は house 所属・記事の branch は voice', reason: R.unitBranch, mutate: (r) => ((own(r).branch = 'voice'), r) },
  // V6〜V9
  { id: 'V6', name: 'from が名簿に無い', reason: R.fromMissing, mutate: (r) => ((own(r).from = 'n000000000000'), r) },
  { id: 'V7', name: 'from が自分自身', reason: R.fromSelf, mutate: (r) => ((own(r).from = ID.measure1), r) },
  {
    id: 'V8',
    name: '2つの輪 A→B→A',
    reason: R.fromCycle,
    mutate: (r) => ((art(r, ID.giji1).from = ID.giji2), r), // 議事録 ①→②→①（②の from は①のまま）
  },
  {
    id: 'V8',
    name: '3つの輪 A→B→C→A',
    reason: R.fromCycle,
    mutate: (r) => ((art(r, ID.giji1).from = ID.giji3), r), // ①→③→②→①
  },
  { id: 'V9', name: 'from が別の取り組みの記事', reason: R.fromOtherUnit, mutate: (r) => ((own(r).from = ID.root1), r) },
  // V10
  ...[
    ['javascript:alert(1)', 'javascript:'],
    [`http://note.com/farm_eolica/n/${ID.measure1}`, 'http（s でない）'],
    [`https://note.com/other_user/n/${ID.measure1}`, '別のアカウント'],
    [`https://note.com.evil.example/farm_eolica/n/${ID.measure1}`, '別のドメイン（note.com で始まる）'],
    [`https://note.com/farm_eolica_fake/n/${ID.measure1}`, '前方一致の罠（farm_eolica_fake）'],
  ].map(([url, why]) => ({ id: 'V10', name: `URL：${why}`, reason: R.url, mutate: (r) => ((own(r).url = url), r) })),
  // V11
  {
    id: 'V11',
    name: 'URL 末尾 n111111111111・id n222222222222',
    reason: R.urlId,
    mutate: (r) => {
      const a = art(r, ID.phonte2);
      a.url = m('n111111111111');
      a.id = 'n222222222222';
      a.thumb = null;
      return r;
    },
  },
  // V12
  ...['2026-13-01', '2026-02-30', '2026-12-6', '2026/12/16', ''].map((d) => ({
    id: 'V12',
    name: `publishedOn「${d}」`,
    reason: R.date,
    mutate: (r) => ((own(r).publishedOn = d), r),
  })),
  { id: 'V12', name: '平年の 2月29日（2026-02-29）', reason: R.date, mutate: (r) => ((own(r).publishedOn = '2026-02-29'), r) },
  { id: 'V12', name: 'asOf が実在しない日', reason: R.date, mutate: (r) => ((r.asOf = '2026-02-30'), r) },
  // V13
  { id: 'V13', name: '題が201字', reason: R.title, mutate: (r) => ((own(r).title = '字'.repeat(201)), r) },
  { id: 'V13', name: '題が空', reason: R.title, mutate: (r) => ((own(r).title = ''), r) },
  // V14（前回の名簿が要る）
  {
    id: 'V14',
    name: '35本のうち1本が消え別の1本が増えた（件数は35のまま）',
    reason: R.removed,
    prev: true,
    mutate: (r) => {
      r.articles = r.articles.filter((a) => a.id !== ID.phonte2);
      r.articles.push(newArticle('n111111111111'));
      return r;
    },
  },
  {
    id: 'V14',
    name: '指定した1本と指定外の1本が消えた',
    reason: R.removed,
    prev: true,
    opts: { removeIds: [ID.phonte2] },
    mutate: (r) => ((r.articles = r.articles.filter((a) => a.id !== ID.phonte2 && a.id !== ID.cms4)), r),
  },
  {
    id: 'V14',
    name: '35本が空配列になる',
    reason: R.removed,
    prev: true,
    mutate: (r) => ((r.articles = []), r),
  },
  // B28 の「無効な指定」（検査側の約束）
  {
    id: 'V14',
    name: '消す指定が前回に無い識別',
    reason: R.removeId,
    prev: true,
    opts: { removeIds: ['n999999999999'] },
    sameRoster: true, // 名簿は正しいまま・消す指定だけが不正
    mutate: (r) => r,
  },
  {
    id: 'V14',
    name: '消す指定が識別の形でない',
    reason: R.removeId,
    prev: true,
    opts: { removeIds: ['not-an-id'] },
    mutate: (r) => ((r.articles = r.articles.filter((a) => a.id !== ID.phonte2)), r),
  },
  // V15
  ...[
    [{ paid: true, price: -1 }, '有料で金額が負'],
    [{ paid: true, price: 980.5 }, '有料で金額が小数'],
    [{ paid: true, price: '980' }, '有料で金額が文字列'],
    [{ paid: false, price: 980 }, '無料なのに金額あり'],
    [{ paid: 'yes', price: null }, 'paid が真偽値でない'],
  ].map(([o, why]) => ({ id: 'V15', name: why, reason: R.paid, mutate: (r) => (Object.assign(own(r), o), r) })),
  {
    id: 'V15',
    name: 'paid:null＋price 980（new）',
    reason: R.paid,
    mutate: (r) => (r.articles.push(newArticle('n111111111111', { paid: null, price: 980 })), r),
  },
  {
    id: 'V15',
    name: 'placed なのに paid が不明（null）',
    reason: R.paid,
    mutate: (r) => (Object.assign(own(r), { paid: null, price: null }), r),
  },
  // V16
  { id: 'V16', name: 'placed で branch が null', reason: R.state, mutate: (r) => ((own(r).branch = null), r) },
  { id: 'V16', name: 'placed で unit が null', reason: R.state, mutate: (r) => ((own(r).unit = null), r) },
  {
    id: 'V16',
    name: 'new で branch が入っている',
    reason: R.state,
    mutate: (r) => (r.articles.push(newArticle('n111111111111', { branch: 'house' })), r),
  },
  {
    id: 'V16',
    name: 'new で paid が true',
    reason: R.state,
    mutate: (r) => (r.articles.push(newArticle('n111111111111', { paid: true })), r),
  },
  {
    id: 'V16',
    name: 'new で paid が false',
    reason: R.state,
    mutate: (r) => (r.articles.push(newArticle('n111111111111', { paid: false })), r),
  },
  { id: 'V16', name: 'state が未知の値', reason: R.state, mutate: (r) => ((own(r).state = 'draft'), r) },
  // V17
  {
    id: 'V17',
    name: 'thumb が他の識別',
    reason: R.thumb,
    mutate: (r) => ((own(r).thumb = `/images/note-map/${ID.giji1}.webp`), r),
  },
  { id: 'V17', name: 'thumb が ../x.webp', reason: R.thumb, mutate: (r) => ((own(r).thumb = '../x.webp'), r) },
  { id: 'V17', name: 'thumb が x.png', reason: R.thumb, mutate: (r) => ((own(r).thumb = '/images/note-map/x.png'), r) },
  {
    id: 'V17',
    name: 'thumb が自分の識別でも拡張子が png',
    reason: R.thumb,
    mutate: (r) => ((own(r).thumb = `/images/note-map/${ID.measure1}.png`), r),
  },
  // V18（枝・取り組みの id の文字）
  ...['House', 'a b', 'x"y'].map((bad) => ({
    id: 'V18',
    name: `枝の id「${bad}」`,
    reason: R.idInvalid,
    mutate: (r) => ((r.branches.find((b) => b.id === 'house').id = bad), r),
  })),
  ...['Eolica-System', 'a b', 'x"y'].map((bad) => ({
    id: 'V18',
    name: `取り組みの id「${bad}」`,
    reason: R.idInvalid,
    mutate: (r) => ((r.units.find((u) => u.id === 'eolica-system').id = bad), r),
  })),
  { id: 'V18', name: '記事の識別が n＋16進12桁でない（大文字）', reason: R.idInvalid, mutate: (r) => ((art(r, ID.phonte2).id = 'N' + ID.phonte2.slice(1).toUpperCase()), r) },
  // V19
  { id: 'V19', name: 'マガジンの URL が /n/ 形', reason: R.others, mutate: (r) => ((r.others[0].url = m(ID.measure1)), r) },
  {
    id: 'V19',
    name: 'マガジンの URL が別のアカウント',
    reason: R.others,
    mutate: (r) => ((r.others[0].url = 'https://note.com/other_user/m/m55c7e4d169fb'), r),
  },
  {
    id: 'V19',
    name: 'マガジンの URL が前方一致の罠',
    reason: R.others,
    mutate: (r) => ((r.others[0].url = 'https://note.com/farm_eolica_fake/m/m55c7e4d169fb'), r),
  },
  {
    id: 'V19',
    name: 'latest.url が /n/ 以外（マガジンの URL）',
    reason: R.others,
    mutate: (r) => ((r.others[0].latest.url = 'https://note.com/farm_eolica/m/m55c7e4d169fb'), r),
  },
  { id: 'V19', name: 'latest.url が javascript:', reason: R.others, mutate: (r) => ((r.others[0].latest.url = 'javascript:alert(1)'), r) },
  { id: 'V19', name: 'latest.publishedOn が実在しない日', reason: R.others, mutate: (r) => ((r.others[0].latest.publishedOn = '2026-02-30'), r) },
  { id: 'V19', name: 'fetchedOn が欠落', reason: R.others, mutate: (r) => (delete r.others[0].fetchedOn, r) },
  // V20（名簿の枝・取り組みの食い違い）
  {
    id: 'V20',
    name: '枝の id が重複',
    reason: R.structure,
    mutate: (r) => (r.branches.push({ ...structuredClone(r.branches[1]), name: '別名' }), r),
  },
  { id: 'V20', name: '取り組みの branch が定義に無い', reason: R.structure, mutate: (r) => ((r.units[0].branch = 'nowhere'), r) },
  {
    id: 'V20',
    name: 'worksKeys が別の取り組みと重複',
    reason: R.structure,
    mutate: (r) => ((r.units[3].worksKeys = ['eolica-system']), r),
  },
  { id: 'V20', name: '取り組みの id が重複', reason: R.structure, mutate: (r) => ((r.units[3].id = r.units[2].id), r) },
  // 形（shape）
  { id: 'V2', name: '名簿が配列', reason: R.shape, raw: () => [] },
  { id: 'V2', name: '名簿が null', reason: R.shape, raw: () => null },
  { id: 'V2', name: 'articles が配列でない', reason: R.shape, mutate: (r) => ((r.articles = {}), r) },
  { id: 'V2', name: '記事が文字列', reason: R.shape, mutate: (r) => ((r.articles[0] = 'x'), r) },
  { id: 'V2', name: 'branches が欠落', reason: R.shape, mutate: (r) => (delete r.branches, r) },
  { id: 'V2', name: 'others が欠落', reason: R.shape, mutate: (r) => (delete r.others, r) },
];

export function buildCase(c) {
  return c.raw ? c.raw() : c.mutate(base());
}
