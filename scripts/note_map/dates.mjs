// 日付の部品：日本時間（+09:00）で日付を決める。実行する PC の時刻帯（TZ）には依らない
// （Date の getUTC* だけを使い、getHours などのローカルの値は使わない）
const JST_OFFSET_MS = 9 * 3600 * 1000;
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const PUB_DATE = /^(?:[A-Z][a-z]{2},\s+)?(\d{1,2})\s+([A-Z][a-z]{2})\s+(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+(GMT|[+-]\d{4})$/;
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

const p2 = (n) => String(n).padStart(2, '0');
const p4 = (n) => String(n).padStart(4, '0');

function jstParts(date) {
  const d = new Date(date.getTime() + JST_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
  };
}

// Date → 日本時間の日付 YYYY-MM-DD
export function jstDateOf(date) {
  const t = jstParts(date);
  return `${p4(t.y)}-${p2(t.mo)}-${p2(t.d)}`;
}

// Date → 日本時間の日時 YYYY-MM-DDTHH:mm:ss+09:00
export function jstIsoOf(date) {
  const t = jstParts(date);
  return `${p4(t.y)}-${p2(t.mo)}-${p2(t.d)}T${p2(t.h)}:${p2(t.mi)}:${p2(t.s)}+09:00`;
}

// RFC822 の pubDate → 時刻の数（ミリ秒）。読めない形・実在しない日時は null
export function pubDateToEpoch(str) {
  if (typeof str !== 'string') return null;
  const m = PUB_DATE.exec(str.trim());
  if (!m) return null;
  const mon = MONTHS[m[2]];
  if (mon === undefined) return null;
  const day = Number(m[1]);
  const year = Number(m[3]);
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = Number(m[6]);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const local = Date.UTC(year, mon, day, hh, mm, ss);
  const chk = new Date(local);
  if (chk.getUTCMonth() !== mon || chk.getUTCDate() !== day) return null; // 2/30 のような実在しない日
  let offsetMin = 0;
  if (m[7] !== 'GMT') {
    const oh = Number(m[7].slice(1, 3));
    const om = Number(m[7].slice(3, 5));
    if (oh > 23 || om > 59) return null;
    offsetMin = (m[7][0] === '-' ? -1 : 1) * (oh * 60 + om);
  }
  return local - offsetMin * 60000;
}

// pubDate → 日本時間の日付 YYYY-MM-DD。読めなければ null
export function pubDateToJst(str) {
  const t = pubDateToEpoch(str);
  return t === null ? null : jstDateOf(new Date(t));
}

// 文字列の日付どうしの日数の差（to − from）。時刻帯・夏時間に依らない（Date.UTC の0時どうしで数える）
export function daysBetween(from, to) {
  const a = YMD.exec(from);
  const b = YMD.exec(to);
  if (!a || !b) return Number.NaN;
  const ta = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const tb = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((tb - ta) / 86400000);
}
