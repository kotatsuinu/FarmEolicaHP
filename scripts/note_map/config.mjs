// 雛形（段2 TDD・中身は別の担当が作る）
export const AGRIDX_RSS_URL = 'https://note.com/farm_eolica/m/mbcb8d61660c8/rss';
export const DOCS_SOURCE = Object.freeze({
  owner: 'kotatsuinu',
  repo: 'farm-eolica-docs',
  ref: 'main',
  dir: '03_system/official_website/note_map',
});
export const NEW_UNPLACED_MAX_DAYS = 3;
export const OTHERS_KEEP_MAX_DAYS = 3;
export const THUMB_MAX_BYTES = 81920;
export const FETCH_TIMEOUT_MS = 15000;
// 段3：本番への入れ方（許可リストの守り・コミット・push）
export const ROSTER_REL_PATH = 'src/data/note_map_articles.json';
export const IMAGES_REL_DIR = 'public/images/note-map';
export const PUSH_MAX_REBASES = 3;
export const COMMIT_MESSAGE = 'Update note map';
