// 問い合わせの試し用の入力。期待値はあらすじの付録 A・B・C から手で書く（実装の出力から写さない）。
// 候補一覧は contact.astro が画面に渡す形：{ no, title, yen, selectable }（付録 A の10点）
export const CAND = [
  { no: 'Aka-LT-001', title: '茜空｜ランタン', yen: 2200, selectable: true },
  { no: 'Aka-LT-002', title: '茜空｜ランタン', yen: 2200, selectable: true },
  { no: 'Aka-LT-003', title: '茜空｜ランタン', yen: 2200, selectable: false },
  { no: 'Aka-MN-001', title: '茜空｜ミニキャンドル', yen: 1100, selectable: true },
  { no: 'Yoi-LT-001', title: '宵凪｜ランタン', yen: 2200, selectable: true },
  { no: 'Yoi-LT-002', title: '宵凪｜ランタン', yen: 2200, selectable: true },
  { no: 'Yoi-MN-001', title: '宵凪｜ミニキャンドル', yen: 1100, selectable: true },
  { no: 'Hin-LT-001', title: '日向｜ランタン', yen: 2200, selectable: true },
  { no: 'Hin-LT-002', title: '日向｜ランタン', yen: 2200, selectable: false },
  { no: 'Hin-MN-001', title: '日向｜ミニキャンドル', yen: 1100, selectable: false },
];
export const byNo = (...nos) => nos.map((n) => CAND.find((c) => c.no === n));

// 付録 B の完成形（区切りは全角空白。行は改行1つでつなぎ、末尾に改行を付けない）
export const B1 = [
  '【気になる物】1点',
  '・茜空｜ランタン　Aka-LT-001　2,200円',
  '合計（税込・送料別）：2,200円',
  '【ご用途】ギフト用',
  '【お住まいの地域】福島県',
  '【届けてほしい日】指定なし',
  '【ご要望】お祝いの品として',
].join('\n');

export const B2 = [
  '【気になる物】2点',
  '・茜空｜ランタン　Aka-LT-001　2,200円',
  '・宵凪｜ミニキャンドル　Yoi-MN-001　1,100円',
  '合計（税込・送料別）：3,300円',
  '【ご用途】ギフト用',
  '【お住まいの地域】福島県',
  '【届けてほしい日】指定なし',
  '【ご要望】お祝いの品として',
].join('\n');

export const B2_WITH_DATE = B2.replace('【届けてほしい日】指定なし', '【届けてほしい日】2026-12-24');

export const B3 = [
  '【気になる物】7点',
  '・茜空｜ランタン　Aka-LT-001　2,200円',
  '・茜空｜ランタン　Aka-LT-002　2,200円',
  '・茜空｜ミニキャンドル　Aka-MN-001　1,100円',
  '・日向｜ランタン　Hin-LT-001　2,200円',
  '・宵凪｜ランタン　Yoi-LT-001　2,200円',
  '・宵凪｜ランタン　Yoi-LT-002　2,200円',
  '・宵凪｜ミニキャンドル　Yoi-MN-001　1,100円',
  '合計（税込・送料別）：13,200円',
  '【ご用途】ご自宅用',
  '【お住まいの地域】北海道',
  '【届けてほしい日】2026-12-24',
  '【ご要望】よろしくお願いします',
].join('\n');

export const SEVEN = ['Aka-LT-001', 'Aka-LT-002', 'Aka-MN-001', 'Hin-LT-001', 'Yoi-LT-001', 'Yoi-LT-002', 'Yoi-MN-001'];

/** 受け口（contact_form.gs）の場所を探す。見つからなければ落とす（飛ばさない） */
import fs from 'node:fs';
import path from 'node:path';
const REL = '03_system/official_website/apps_script/contact_form.gs';
export function gasPath() {
  const cands = [
    process.env.HP_GAS_FILE,
    path.resolve(process.cwd(), '../farm-eolica-docs', REL),
    path.resolve(process.cwd(), '../../farm-eolica-docs', REL),
    path.resolve('D:/GitHub/farm-eolica-docs', REL),
  ].filter(Boolean);
  const hit = cands.find((p) => fs.existsSync(p));
  if (!hit) throw new Error('受け口 contact_form.gs が見つかりません: ' + cands.join(' / '));
  return hit;
}
