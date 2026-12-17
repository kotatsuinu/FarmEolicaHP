// 許可リストの守りと本番への入れ方（段3）で止まった理由の種類（手で書いた12種。実装の定数とは PR0 で突き合わせる）
export const PR = Object.freeze({
  otherFile: 'other_file_changed',
  untracked: 'untracked_file',
  imageNotNew: 'image_not_new',
  imagePathInvalid: 'image_path_invalid',
  imageEmpty: 'image_empty',
  imageTooLarge: 'image_too_large',
  imageNotWebp: 'image_not_webp',
  rosterUnchanged: 'roster_unchanged',
  gitFailed: 'git_failed',
  pushRejected: 'push_rejected',
  pushFailed: 'push_failed',
  rebaseConflict: 'rebase_conflict',
});
export const ALL_PUBLISH_REASONS = Object.values(PR);
