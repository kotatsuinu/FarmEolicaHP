// 知識の木 段2：日付の部品（あらすじ B15・B16・§4.4 の日数の差）。日本時間で数える。TZ 2通りで流す
import { describe, expect } from 'vitest';
import { daysBetween, jstDateOf, jstIsoOf, pubDateToEpoch, pubDateToJst } from '../../scripts/note_map/dates.mjs';
import { tzTest } from './helpers/tz.mjs';

describe('B16 今 → asOf（日本時間の0時で切り替わる）', () => {
  tzTest('B16 14:59:59Z は 12-16・15:00:00Z は 12-17', () => {
    expect(jstDateOf(new Date('2026-12-16T14:59:59Z'))).toBe('2026-12-16');
    expect(jstDateOf(new Date('2026-12-16T15:00:00Z'))).toBe('2026-12-17');
  });
  tzTest('B16 月またぎ・年またぎ・閏日', () => {
    expect(jstDateOf(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
    expect(jstDateOf(new Date('2026-12-31T14:59:59Z'))).toBe('2026-12-31');
    expect(jstDateOf(new Date('2028-02-28T15:00:00Z'))).toBe('2028-02-29');
    expect(jstDateOf(new Date('2027-02-28T15:00:00Z'))).toBe('2027-03-01');
  });
  tzTest('generatedAt の形：日本時間・+09:00 つき', () => {
    expect(jstIsoOf(new Date('2026-12-17T21:00:00Z'))).toBe('2026-12-18T06:00:00+09:00');
    expect(jstIsoOf(new Date('2026-12-16T14:59:59Z'))).toBe('2026-12-16T23:59:59+09:00');
    expect(jstIsoOf(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01T00:00:00+09:00');
  });
});

describe('B15 pubDate → 日本時間の日付', () => {
  tzTest('B15 23:59 JST＝その日・00:00 JST＝翌日・15:00 UTC＝翌日', () => {
    expect(pubDateToJst('Wed, 16 Dec 2026 23:59:00 +0900')).toBe('2026-12-16');
    expect(pubDateToJst('Thu, 17 Dec 2026 00:00:00 +0900')).toBe('2026-12-17');
    expect(pubDateToJst('Wed, 16 Dec 2026 15:00:00 +0000')).toBe('2026-12-17');
  });
  tzTest('B15 GMT 表記・マイナスの時差・14:59:59 UTC の境目', () => {
    expect(pubDateToJst('Wed, 16 Dec 2026 14:59:59 GMT')).toBe('2026-12-16');
    expect(pubDateToJst('Wed, 16 Dec 2026 15:00:00 GMT')).toBe('2026-12-17');
    expect(pubDateToJst('Wed, 16 Dec 2026 10:00:00 -0500')).toBe('2026-12-17'); // ＝15:00Z
    expect(pubDateToJst('Wed, 16 Dec 2026 09:59:59 -0500')).toBe('2026-12-16'); // ＝14:59:59Z
  });
  tzTest('B15 実物の配信の1件（22:01:59 +0900 は同じ日）', () => {
    expect(pubDateToJst('Wed, 16 Dec 2026 22:01:59 +0900')).toBe('2026-12-16');
  });
  tzTest('B23 読めない形は null（RFC822 の形だけ読む）', () => {
    for (const bad of ['', 'yesterday', '2026-12-16', '2026-12-16T10:00:00+09:00', 'Wed, 16 Foo 2026 10:00:00 +0900', 'Wed, 16 Dec 2026', 'Wed, 16 Dec 2026 10:00:00']) {
      expect(pubDateToJst(bad), JSON.stringify(bad)).toBeNull();
      expect(pubDateToEpoch(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe('pubDate → 時刻の数（ミリ秒。ほかの読みものの新しい順に使う）', () => {
  tzTest('実物の1件のミリ秒（11:18:33 +0900＝02:18:33Z）・同じ時刻は別表記でも同じ', () => {
    expect(pubDateToEpoch('Fri, 11 Dec 2026 11:18:33 +0900')).toBe(Date.UTC(2026, 11, 11, 2, 18, 33));
    expect(pubDateToEpoch('Fri, 11 Dec 2026 02:18:33 GMT')).toBe(Date.UTC(2026, 11, 11, 2, 18, 33));
    expect(pubDateToEpoch('Thu, 10 Dec 2026 21:18:33 -0500')).toBe(Date.UTC(2026, 11, 11, 2, 18, 33));
  });
  tzTest('新しいほうが大きい（同じ日の中の時刻の差も区別する）', () => {
    const a = pubDateToEpoch('Wed, 16 Dec 2026 06:52:59 +0900');
    const b = pubDateToEpoch('Wed, 16 Dec 2026 22:01:59 +0900');
    expect(b).toBeGreaterThan(a);
    expect(b - a).toBe((15 * 3600 + 9 * 60) * 1000);
  });
});

describe('§4.4 日数の差（文字列の日付だけで数える）', () => {
  tzTest('同じ月の中・差0・負（先の日付）', () => {
    expect(daysBetween('2026-12-04', '2026-12-18')).toBe(14);
    expect(daysBetween('2026-12-03', '2026-12-18')).toBe(15);
    expect(daysBetween('2026-12-18', '2026-12-18')).toBe(0);
    expect(daysBetween('2026-12-20', '2026-12-18')).toBe(-2);
  });
  tzTest('月またぎ・年またぎ（asOf 2027-01-02）：14日＝12-19・15日＝12-18・3日＝12-30・4日＝12-29', () => {
    expect(daysBetween('2026-12-19', '2027-01-02')).toBe(14);
    expect(daysBetween('2026-12-18', '2027-01-02')).toBe(15);
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2026-12-29', '2027-01-02')).toBe(4);
    expect(daysBetween('2026-11-30', '2026-12-01')).toBe(1);
  });
  tzTest('閏日・閏でない年の2月末・夏時間のある時刻帯でも日数は整数', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2026-10-01', '2026-11-01')).toBe(31);
  });
});
