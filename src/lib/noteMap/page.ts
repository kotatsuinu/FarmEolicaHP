// 知識の木 段7：ページを描く前の下ごしらえ（ビルド時だけ。node:fs を使ってよい）
// 決めごとの正本：farm-eolica-docs/03_system/official_website/note_map_stage7_tdd_record.md ⓪
import fs from 'node:fs';
import path from 'node:path';
import type { NoteMapArticle, NoteMapRoster } from './load';
import { buildTreeModel, type TreeModel } from './model';

export interface PreparedPage {
  roster: NoteMapRoster;
  model: TreeModel;
  embedJson: string;
  missingThumbs: number;
  droppedLinks: number;
}

export const NOTE_URL_PREFIX = 'https://note.com/farm_eolica/';
const THUMB_PATTERN = /^\/images\/note-map\/[a-z0-9]+\.webp$/;

export const isNoteUrl = (url: unknown): boolean => typeof url === 'string' && url.startsWith(NOTE_URL_PREFIX);

function thumbExists(publicDir: string, thumb: string): boolean {
  try {
    return fs.statSync(path.join(publicDir, ...thumb.split('/').filter(Boolean))).isFile();
  } catch {
    return false;
  }
}

// <script type="application/json"> の中で HTML を壊さない文字に置き換える
export function escapeForScript(json: string): string {
  return json.replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

const pick = (o: Record<string, unknown>, keys: string[]): Record<string, unknown> =>
  Object.fromEntries(keys.map((k) => [k, o[k]]));

const BRANCH_KEYS = ['id', 'order', 'name', 'treeName', 'short', 'line'];
const UNIT_KEYS = ['id', 'branch', 'order', 'name', 'short', 'line', 'worksKeys'];
const ARTICLE_KEYS = ['id', 'url', 'title', 'publishedOn', 'paid', 'state', 'branch', 'unit', 'label', 'series', 'from', 'fork', 'thumb'];

export function preparePage(roster: NoteMapRoster, opts: { publicDir: string }): PreparedPage {
  let droppedLinks = 0;
  let missingThumbs = 0;

  const articles: NoteMapArticle[] = [];
  for (const a of roster.articles) {
    if (!isNoteUrl(a.url)) {
      droppedLinks += 1;
      continue;
    }
    let thumb = a.thumb;
    if (thumb !== null && thumb !== undefined) {
      if (!THUMB_PATTERN.test(thumb) || !thumbExists(opts.publicDir, thumb)) {
        thumb = null;
        missingThumbs += 1;
      }
    } else {
      thumb = null;
    }
    articles.push({ ...a, thumb });
  }

  const others: NoteMapRoster['others'] = [];
  for (const o of roster.others ?? []) {
    if (!isNoteUrl(o.url)) {
      droppedLinks += 1;
      continue;
    }
    const latest = o.latest as { url?: unknown } | null | undefined;
    if (latest && !isNoteUrl(latest.url)) {
      droppedLinks += 1;
      others.push({ ...o, latest: null });
    } else {
      others.push(o);
    }
  }

  const prepared: NoteMapRoster = { ...roster, articles, others };
  const model = buildTreeModel(prepared);

  // 記事の無い枝・取り組みは木にも一覧にも出ないので、埋め込みにも入れない（名前が HTML に残らないように）
  const usedBranches = new Set([...(model.root ? [model.root] : []), ...model.branches].map((b) => b.id));
  const usedUnits = new Set([...(model.root ? [model.root] : []), ...model.branches].flatMap((b) => b.units.map((u) => u.id)));
  const embed = {
    schemaVersion: prepared.schemaVersion,
    asOf: prepared.asOf,
    branches: prepared.branches.filter((b) => usedBranches.has(b.id)).map((b) => pick(b, BRANCH_KEYS)),
    units: prepared.units.filter((u) => usedUnits.has(u.id)).map((u) => pick(u, UNIT_KEYS)),
    articles: prepared.articles.map((a) => pick(a as unknown as Record<string, unknown>, ARTICLE_KEYS)),
  };

  return { roster: prepared, model, embedJson: escapeForScript(JSON.stringify(embed)), missingThumbs, droppedLinks };
}
