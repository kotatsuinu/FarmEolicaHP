// 名簿の組み立て（段2）で止まった理由の種類（手で書いた一覧。実装の定数とは SR0 で突き合わせる）
export const SR = Object.freeze({
  feedFetch: 'feed_fetch_failed',
  feedInvalid: 'feed_invalid',
  feedEmpty: 'feed_empty',
  keyMissing: 'source_key_missing',
  sourceFetch: 'source_fetch_failed',
  sourceInvalid: 'source_invalid',
  sourceEmpty: 'source_empty',
  previousInvalid: 'previous_invalid',
  othersStale: 'others_stale',
  othersUnavailable: 'others_unavailable',
  writeFailed: 'write_failed',
  newUnplaced: 'new_unplaced',
  unexpected: 'unexpected_error',
});
export const ALL_SYNC_REASONS = Object.values(SR);
