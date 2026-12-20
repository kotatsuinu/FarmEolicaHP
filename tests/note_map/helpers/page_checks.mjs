// 知識の木 段7：P9（題などは文字として出る）・P10（埋め込みの名簿が HTML を壊さない）の判定の道具。
// HTML を受け取り、問題の理由の一覧（重複なし・並べ替え済み）を返す。空なら問題なし。
// 実装が描いた HTML にも、P21 の偽の描き方（エスケープしない）にも同じ道具を使う。
import { attr, attrNames, readHtml, select, text, walk } from './html_read.mjs';

export const REASON = Object.freeze({
  scriptPayload: 'script-element-with-payload', // <script>alert(..)</script> が要素として出た
  onAttr: 'onerror-attr', // on…（onerror 等）の属性が付いた要素が出た
  injectedB: 'injected-b', // <b>x</b>（題に混ぜた印）が要素として出た
  injectedImg: 'injected-img', // src=x の画像が出た
  noData: 'no-data-script', // 埋め込みの名簿が無い
  jsonUnreadable: 'json-unreadable', // 埋め込みの名簿が JSON として読めない
  rawLt: 'embed-raw-lt', // 埋め込みの中に生の < がある
  rawGt: 'embed-raw-gt',
  rawAmp: 'embed-raw-amp',
  rawLs: 'embed-raw-u2028',
});

export function pageProblems(html) {
  const doc = readHtml(html);
  const out = new Set();
  for (const n of walk(doc)) {
    if (typeof n.tagName !== 'string') continue;
    if (attrNames(n).some((a) => /^on/i.test(a))) out.add(REASON.onAttr);
    if (n.tagName === 'script' && attr(n, 'id') !== 'ktree-data' && /alert\(/.test(text(n))) out.add(REASON.scriptPayload);
    if (n.tagName === 'b' && text(n) === 'x') out.add(REASON.injectedB);
    if (n.tagName === 'img' && attr(n, 'src') === 'x') out.add(REASON.injectedImg);
  }
  const data = select(doc, 'script[id="ktree-data"]')[0];
  if (!data) out.add(REASON.noData);
  else {
    const t = text(data);
    if (t.includes('<')) out.add(REASON.rawLt);
    if (t.includes('>')) out.add(REASON.rawGt);
    if (t.includes('&')) out.add(REASON.rawAmp);
    if (t.includes('\u2028') || t.includes('\u2029')) out.add(REASON.rawLs);
    try {
      JSON.parse(t);
    } catch {
      out.add(REASON.jsonUnreadable);
    }
  }
  return [...out].sort();
}

// 埋め込みの名簿（JSON）を読んで返す。読めなければ null
export function embeddedRoster(html) {
  const data = select(readHtml(html), 'script[id="ktree-data"]')[0];
  if (!data) return null;
  try {
    return JSON.parse(text(data));
  } catch {
    return null;
  }
}
