// 名簿の材料：最初の35本（実物ベース）の深いコピーと、1か所だけ壊すための道具
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURE_PATH = path.join(HERE, '..', 'fixtures', 'roster_first35.json');
const BASE_TEXT = fs.readFileSync(FIXTURE_PATH, 'utf8');

export function base() {
  return JSON.parse(BASE_TEXT);
}

// 記事の識別（置き場所の一覧・見本ページの URL 末尾から手で拾った値）
export const ID = Object.freeze({
  root1: 'n3b6c5516f7bb', // 根っこの1本目
  eolicaEntry: 'n6cb38b24dc84', // エオリカシステム 入口
  eolicaDev: 'nfdb5308c3027', // 同 開発記
  measure1: 'n9b94d881407f', // 同 測る①（from=入口・fork=測る）
  giji1: 'na619a27af7e6', // 会議の議事録 ①
  giji2: 'n3b19f11d49e1', // ②（from=①）
  giji3: 'n9855ad9f24c9', // ③（from=②・有料）
  cms4: 'n7a895c79a9c5', // 栽培管理アプリ ④（だれからも参照されない）
  phonte2: 'neae4a039c065', // Phonte ②（だれからも参照されない・有料で金額不明）
});

export function art(r, id) {
  const a = r.articles.find((x) => x.id === id);
  if (!a) throw new Error(`テスト側の誤り：記事 ${id} が材料に無い`);
  return a;
}

// 置き場所が付く前の新着（有料かどうか不明）
export function newArticle(id = 'n111111111111', over = {}) {
  return {
    id,
    url: `https://note.com/farm_eolica/n/${id}`,
    title: '新しく公開した記事',
    publishedOn: '2026-12-17',
    paid: null,
    price: null,
    state: 'new',
    branch: null,
    unit: null,
    label: null,
    series: null,
    from: null,
    fork: null,
    articleId: null,
    thumb: null,
    ...over,
  };
}

// structure.json 相当（枝・取り組み・マガジン）を名簿から手で組み立てる
export function structureOf(r) {
  return {
    branches: r.branches,
    units: r.units,
    magazines: r.others.map((o) => ({ id: o.id, name: o.name, line: o.line, url: o.url })),
  };
}
