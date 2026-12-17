// 知識の木の名簿の検査：止まった理由の種類（1つの検査規則に1つ）
// 値は英小文字と _ だけ。テスト側にも手書きの一覧があり、R0 で突き合わせる
export const NOTE_MAP_STOP_REASONS = Object.freeze({
  schema_version: 'schema_version', // schemaVersion が数の 1 でない
  shape_invalid: 'shape_invalid', // 名簿・記事・前回の名簿の形が違う（オブジェクト／配列でない・必須の項目が欠ける）
  id_invalid: 'id_invalid', // 記事の識別が n＋16進12桁でない／枝・取り組み・マガジンの id が [a-z0-9-] 以外
  duplicate_id: 'duplicate_id', // 記事の識別が名簿の中で重複
  unknown_branch: 'unknown_branch', // 記事の枝が定義に無い
  unknown_unit: 'unknown_unit', // 記事の取り組みが定義に無い
  unit_branch_mismatch: 'unit_branch_mismatch', // 取り組みの所属枝と記事の枝が食い違う
  from_missing: 'from_missing', // from が名簿に無い
  from_self: 'from_self', // from が自分自身
  from_cycle: 'from_cycle', // from が循環
  from_other_unit: 'from_other_unit', // from が別の取り組みの記事
  url_invalid: 'url_invalid', // URL が https://note.com/farm_eolica/n/<識別> の形でない
  url_id_mismatch: 'url_id_mismatch', // URL 末尾と識別が一致しない
  date_invalid: 'date_invalid', // 日付が YYYY-MM-DD の実在の日でない
  title_too_long: 'title_too_long', // 題が文字列でない・空・200字超
  article_removed: 'article_removed', // 前回あった識別が今回に無い（指定なし）
  remove_id_invalid: 'remove_id_invalid', // 消す識別の指定が不正（前回に無い・形が違う）
  paid_invalid: 'paid_invalid', // paid・price の組み合わせが不正
  state_invalid: 'state_invalid', // state の値・state と置き場所／有料の不明の整合が不正
  thumb_invalid: 'thumb_invalid', // thumb が null でも /images/note-map/<自分の識別>.webp でもない
  others_invalid: 'others_invalid', // ほかの読みもの（マガジン）の形・URL が不正
  structure_invalid: 'structure_invalid', // 枝・取り組みの定義の食い違い（重複・所属枝なし・worksKeys 重複など）
});

export class NoteMapStop extends Error {
  constructor(reason, message = reason) {
    super(message);
    this.name = 'NoteMapStop';
    this.reason = reason;
  }
}

// 名簿の組み立て（段2）で止まった理由の種類。検査の理由（上の一覧）とは別の一覧にして、段1 の確かめを崩さない
export const NOTE_MAP_SYNC_STOP_REASONS = Object.freeze({
  feed_fetch_failed: 'feed_fetch_failed', // 農業DX の配信が HTTP 200 以外・通信の例外・時間切れ
  feed_invalid: 'feed_invalid', // 配信が RSS でない（HTML・壊れた XML）
  feed_empty: 'feed_empty', // 配信に有効な項目が0件
  source_key_missing: 'source_key_missing', // 正本を読む鍵が無い・空
  source_fetch_failed: 'source_fetch_failed', // 正本の取得が 200 以外・通信の例外・時間切れ・本文の途中切れ
  source_invalid: 'source_invalid', // 取った正本のファイルが無い・JSON でない・形が違う
  source_empty: 'source_empty', // 正本の記事が0件
  previous_invalid: 'previous_invalid', // 前回の名簿が JSON として読めない
  others_stale: 'others_stale', // ほかの読みものの前回値が4日以上前
  others_unavailable: 'others_unavailable', // ほかの読みものが取れず、前回値も無い
  write_failed: 'write_failed', // 名簿の書き込みに失敗
  new_unplaced: 'new_unplaced', // 置き場所の付かない新着が公開から3日を超えた（最後の手順）
  unexpected_error: 'unexpected_error', // 想定外の例外
});

// 許可リストの守りと本番への入れ方（段3）で止まった理由の種類。検査・組み立ての一覧とは別（値は重ならない）
export const NOTE_MAP_PUBLISH_STOP_REASONS = Object.freeze({
  other_file_changed: 'other_file_changed', // 名簿と画像のフォルダ以外の追跡ファイルが変わっている／名簿が変更・追加以外
  untracked_file: 'untracked_file', // 未追跡のファイルがある（画像のフォルダの外）
  image_not_new: 'image_not_new', // 画像のフォルダの識別の形のファイルが新規追加以外（変更・削除・名前変更の元）
  image_path_invalid: 'image_path_invalid', // 画像のフォルダの中で <識別>.webp（直下・小文字）の形でない
  image_empty: 'image_empty', // 新規の画像が0バイト
  image_too_large: 'image_too_large', // 新規の画像が上限を超える
  image_not_webp: 'image_not_webp', // 新規の画像の中身が webp でない
  roster_unchanged: 'roster_unchanged', // 名簿がステージされていない（変更0件を含む）
  git_failed: 'git_failed', // git が起動できない・リポジトリでない・索引が壊れている・想定外の失敗
  push_rejected: 'push_rejected', // 先を越されて、取り直し3回のあとも push が通らない
  push_failed: 'push_failed', // push が失敗し、取り直してもリモートの main が進んでいない（権限・リモートの拒否）
  rebase_conflict: 'rebase_conflict', // 取り直し（rebase）が衝突した（取り消してから止まる）
});
