// 出荷予報の暦 段1：時期のそろえ方・暦・月ごとの一覧（あらすじ 5.2〜5.4）。
// 期待値は、入力から手で書く（実装の出力や並べ替えの関数から作らない）
import { describe, test, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildCalendarView } from '../../src/lib/shipmentForecast/calendar.ts';
import { loadForecastFile } from '../../src/lib/shipmentForecast/load.ts';
import { buildForecast, serializeForecast } from '../../scripts/shipment_forecast/forecast.mjs';
import { cult, snap, variety } from '../shipment_forecast/helpers/builders.mjs';
import { withTz } from '../shipment_forecast/helpers/tz.mjs';
import { deepFreeze, forecast } from './helpers/builders.mjs';
import { f0, realNames, dec, jan, r, item, NAMES, F0_BARS, barShape, listedRows, GEN_DEC } from './helpers/calendar_inputs.mjs';

// 写真と商品ページは段2（products.test.mjs・now.test.mjs）で見る。ここでは渡さない
const NONE = { products: [], photos: { crops: {} } };
const view = (f, names = NAMES) => buildCalendarView({ forecast: f, names, ...NONE });
const f0View = () => view(f0(), realNames());
/** ストック1行だけの予報の帯の「始まり〜終わり・状態」 */
const span = (row, make = dec) => {
  const v = view(make([item('ストック', [row])]));
  expect(v.bars).toHaveLength(1);
  const b = v.bars[0];
  return [b.from, b.to, b.statusLabel, b.fromLabel];
};

describe('3つの状態（今の S-1〜S-3 と同じ中身）', () => {
  test('S-1 ファイル無し（null）は missing だけ', () => {
    expect(view(null)).toEqual({ state: 'missing' });
  });
  test('S-2 0件は empty（日付つき・暦なし）', () => {
    expect(view(dec([]))).toEqual({ state: 'empty', asOf: '12月26日 朝の時点', generatedAt: GEN_DEC });
  });
  test('S-3 品目があれば present・日付と generatedAt がそのまま入る', () => {
    const v = f0View();
    expect([v.state, v.asOf, v.generatedAt]).toEqual(['present', '12月26日 朝の時点', GEN_DEC]);
  });
});

describe('T 時期のそろえ方（今月＝2026-12）', () => {
  test('T-1 ふつうの行はそのまま', () => {
    expect(span(r('アルファ赤', '2027-01', '2027-02'))).toEqual(['2027-01', '2027-02', '生育中', null]);
  });

  test.each([
    ['終わりが今月', '2026-10', '2026-12', '2026-12', '2026-12'],
    ['終わりが来月', '2026-10', '2027-01', '2026-12', '2027-01'],
  ])('T-2 出荷中の花は今月から（%s）', (_n, from, to, wantFrom, wantTo) => {
    expect(span(r('アルファ赤', from, to, 'harvesting'))).toEqual([wantFrom, wantTo, '出荷中', null]);
  });

  test('T-2b 出荷中で、終わりの月が先月以前なら今月まで伸ばす', () => {
    expect(span(r('アルファ赤', '2026-10', '2026-11', 'harvesting'))).toEqual(['2026-12', '2026-12', '出荷中', null]);
  });

  test('T-3 予定より早く採れた花は今月から出荷中', () => {
    expect(span(r('アルファ赤', '2027-01', '2027-02', 'harvesting'))).toEqual(['2026-12', '2027-02', '出荷中', null]);
  });

  test.each([
    ['2027-01', '2027-01'],
    ['2026-12', '2026-12'],
  ])('T-4 予定を過ぎても始まらない花は、生育中のまま今月から（終わり %s）', (to, wantTo) => {
    expect(span(r('アルファ赤', '2026-11', to))).toEqual(['2026-12', wantTo, '生育中', null]);
  });

  test.each([
    ['生育中・2月から', '2027-02', 'growing', ['2027-02', '2027-02', '生育中', '2月から']],
    ['生育中・先月から', '2026-11', 'growing', ['2026-12', '2026-12', '生育中', '12月から']],
    ['出荷中・先月から（「から」を付けない）', '2026-11', 'harvesting', ['2026-12', '2026-12', '出荷中', null]],
  ])('T-5 終わりの月が空の花（%s）', (_n, from, status, want) => {
    expect(span(r('アルファ赤', from, null, status))).toEqual(want);
  });

  test('T-5c 終わりが決まっている花と空の花は、同じ月でも別の帯にする（「○月から」が違う花に付かないように）', () => {
    const v = view(dec([item('ストック', [r('アルファ赤', '2027-02', null), r('アルファ白', '2027-02', '2027-02')])]));
    expect(v.bars.map((b) => [b.colorCount, b.fromLabel]).sort()).toEqual([[1, '2月から'], [1, null]].sort());
  });

  test('T-6 年またぎを文字の大小や月の数字だけで比べない', () => {
    expect(span(r('アルファ赤', '2027-01', '2027-02'), dec)).toEqual(['2027-01', '2027-02', '生育中', null]);
    expect(span(r('アルファ赤', '2026-12', '2026-12', 'harvesting'), jan)).toEqual(['2027-01', '2027-01', '出荷中', null]);
  });

  describe('T-5b 実物の書き出しを通す', () => {
    let dir;
    beforeAll(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-t5b-'))));
    afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
    test('予定の終わりを過ぎて出荷中の花が、今月だけの帯で「出荷中」と出る', () => {
      const snapshot = snap(
        [cult({ status: 'harvesting', harvest_start: '2026-10-10', harvest_end: '2026-11-30', varieties: [variety('アルファ赤', 800)] })],
        { generated_at: GEN_DEC, generated_for_date: '2026-12-26' },
      );
      const file = path.join(dir, 'out.json');
      fs.writeFileSync(file, serializeForecast(buildForecast(snapshot, []).forecast));
      const loaded = loadForecastFile(file);
      expect(loaded.items[0].rows[0].harvest_to).toBeNull(); // 書き出しは終わりの月を空にして渡してくる（決6）
      const v = view(loaded);
      expect(v.bars.map((b) => [b.name, b.from, b.to, b.statusLabel, b.fromLabel])).toEqual([
        ['アルファ', '2026-12', '2026-12', '出荷中', null],
      ]);
    });
  });

  describe('T-7 今月は書き出しの日時から決める（動かした日時・場所に左右されない）', () => {
    afterEach(() => vi.useRealTimers());
    test.each(['UTC', 'America/Los_Angeles', 'Asia/Tokyo'])('時計を1月にずらし、場所を %s にしても同じ', async (tz) => {
      await withTz(tz, () => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-20T00:00:00Z') });
        const v = f0View();
        expect(v.bars.map(barShape)).toEqual(F0_BARS);
        expect(v.title).toBe('12月から4月までに出る花');
      });
    });
    test.each(['UTC', 'America/Los_Angeles'])('月初の朝4時（%s ではまだ前の月）は、新しい月とみなす', async (tz) => {
      await withTz(tz, () => {
        const v = view(forecast([item('ストック', [r('アルファ赤', '2026-12', '2027-01', 'harvesting')])], '2027-01-01T04:00:00+09:00'));
        expect(v.months.map((m) => m.ym)).toEqual(['2027-01']);
      });
    });
  });
});

describe('C 暦', () => {
  test('C-1 実物の帯が手書きの表どおり（位置・色数・状態・並び）', () => {
    expect(f0View().bars.map(barShape)).toEqual(F0_BARS);
  });

  test('C-2 並びは 始まり → 終わり → 花の名前 → シリーズ（入力の順に左右されない）', () => {
    const items = [
      item('ヒマワリ', [r('ソル黄', '2027-01', '2027-01')]),
      item('ストック', [
        r('ベータ赤', '2027-01', '2027-02'),
        r('アルファ赤', '2027-01', '2027-02'),
        r('ガンマ赤', '2026-12', '2027-03'),
      ]),
      item('ダリア', [r('アルファ赤', '2027-01', '2027-02')]),
    ];
    const want = [
      ['ストック', 'ガンマ'], // 12月始まり
      ['ヒマワリ', 'ソル'], // 1月始まり・1月で終わる
      ['ストック', 'アルファ'], // 1〜2月：花の名前 → シリーズ
      ['ストック', 'ベータ'],
      ['ダリア', 'アルファ'],
    ];
    const reversed = [...items].reverse().map((it) => item(it.crop, [...it.rows].reverse()));
    const mixed = [items[1], items[2], items[0]];
    for (const input of [items, reversed, mixed]) {
      expect(view(dec(input)).bars.map((b) => [b.crop, b.name])).toEqual(want);
    }
    const f = f0();
    f.items.reverse().forEach((it) => it.rows.reverse());
    expect(view(f, realNames()).bars.map(barShape)).toEqual(F0_BARS);
  });

  test('C-3 時期か状態が違えば別の帯になる', () => {
    const byTime = view(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-01'), r('アルファ白', '2027-01', '2027-02')])]));
    expect(byTime.bars.map((b) => [b.name, b.colorCount, b.to])).toEqual([
      ['アルファ', 1, '2027-01'],
      ['アルファ', 1, '2027-02'],
    ]);
    const byStatus = view(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-01', 'bud'), r('アルファ白', '2027-01', '2027-01', 'growing')])]));
    expect(byStatus.bars.map((b) => [b.name, b.colorCount, b.statusLabel]).sort()).toEqual([
      ['アルファ', 1, 'つぼみ'],
      ['アルファ', 1, '生育中'],
    ]);
    // 相方：時期も状態も同じなら1本
    expect(view(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-01'), r('アルファ白', '2027-01', '2027-01')])])).bars).toHaveLength(1);
  });

  test.each([
    ['harvesting', '出荷中', 'ストック アルファ、12月、出荷中'],
    ['bud', 'つぼみ', 'ストック アルファ、12月、つぼみ'],
    ['growing', '生育中', 'ストック アルファ、12月、生育中'],
    ['seedling', '育苗・植え付け前', 'ストック アルファ、12月、育苗・植え付け前'],
  ])('C-3b 状態の言葉（%s → %s）。帯・読み上げの文・一覧とも', (status, label, spoken) => {
    const v = view(dec([item('ストック', [r('アルファ赤', '2026-12', '2026-12', status)])]));
    expect(v.bars[0].statusLabel).toBe(label);
    expect(v.bars[0].spoken).toBe(spoken);
    expect(v.monthList[0].groups[0].statusLabel).toBe(label);
  });

  test('C-3c 読み上げの文の時期：2か月にまたがる帯・終わりが決まっていない帯', () => {
    const spoken = (row) => view(dec([item('ストック', [row])])).bars[0].spoken;
    expect(spoken(r('アルファ赤', '2026-12', '2027-02'))).toBe('ストック アルファ、12月から2月、生育中');
    expect(spoken(r('アルファ赤', '2027-02', null))).toBe('ストック アルファ、2月から、生育中');
  });

  test('C-4 そろえた後の時期でまとめる', () => {
    const v = view(dec([item('ストック', [r('アルファ赤', '2026-10', '2026-12', 'harvesting'), r('アルファ白', '2026-12', '2026-12', 'harvesting')])]));
    expect(v.bars.map((b) => [b.name, b.colorCount, b.from, b.to])).toEqual([['アルファ', 2, '2026-12', '2026-12']]);
  });

  test('C-5 横は最大6か月。5か月先に始まる花は帯、6か月先に始まる花は「その先」の文だけ', () => {
    const five = view(dec([item('ストック', [r('アルファ赤', '2027-05', '2027-05')])]));
    expect(five.bars.map((b) => [b.name, b.start, b.end])).toEqual([['アルファ', 5, 5]]);
    expect(five.beyond).toEqual([]);
    const six = view(dec([item('ストック', [r('アルファ赤', '2027-06', '2027-06')])]));
    expect(six.bars).toEqual([]);
    expect(six.beyondText).toBe('その先：6月 ストック アルファ');
    expect(five.beyondText).toBeNull();
    // 2つの月・同じ月に2つの花
    const many = view(
      dec([
        item('ヒマワリ', [r('ソル黄', '2027-07', '2027-07')]),
        item('ストック', [r('ベータ赤', '2027-06', '2027-07'), r('アルファ赤', '2027-06', '2027-07')]),
      ]),
    );
    expect(many.beyondText).toBe('その先：6月 ストック アルファ、ストック ベータ／7月 ヒマワリ ソル');
  });

  test('C-6 右端を越える帯だけに「続く」の印', () => {
    const cont = (from, to) => {
      const b = view(dec([item('ストック', [r('アルファ赤', from, to)])])).bars[0];
      return [b.start, b.end, b.continues];
    };
    expect(cont('2027-04', '2027-05')).toEqual([4, 5, false]);
    expect(cont('2027-05', '2027-06')).toEqual([5, 5, true]);
  });

  test('C-7 暦の月の数は載っている花の最後の月まで（最大6）。年は最初の月と1月に付く', () => {
    expect(f0View().months).toEqual([
      { ym: '2026-12', month: 12, year: 2026 },
      { ym: '2027-01', month: 1, year: 2027 },
      { ym: '2027-02', month: 2, year: null },
      { ym: '2027-03', month: 3, year: null },
      { ym: '2027-04', month: 4, year: null },
    ]);
    expect(view(dec([item('ストック', [r('アルファ赤', '2026-12', '2026-12')])])).months).toEqual([{ ym: '2026-12', month: 12, year: 2026 }]);
    const far = view(dec([item('ストック', [r('アルファ赤', '2026-12', '2026-12'), r('ベータ赤', '2027-08', '2027-08')])]));
    expect(far.months.map((m) => m.ym)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']);
  });

  test('C-8 見出しの月', () => {
    const title = (...rows) => view(dec([item('ストック', rows)])).title;
    expect(f0View().title).toBe('12月から4月までに出る花');
    expect(title(r('アルファ赤', '2026-12', '2026-12'))).toBe('12月に出る花');
    expect(title(r('アルファ赤', '2027-03', '2027-03'), r('ベータ赤', '2027-02', '2027-02'))).toBe('2月から3月までに出る花');
    expect(title(r('アルファ赤', '2026-12', '2026-12'), r('ベータ赤', '2027-07', '2027-08'))).toBe('12月から8月までに出る花');
  });

  test('C-9 同じ品種が同じ帯に2行あっても、色の数は品種の数。一覧には2行とも出る', () => {
    const v = view(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-01', 'growing', '約1千本'), r('アルファ 赤', '2027-01', '2027-01', 'growing', '約2千本')])]));
    expect(v.bars.map((b) => [b.name, b.colorCount])).toEqual([['アルファ', 1]]);
    expect(v.monthList[0].groups[0].rows.map((x) => [x.name, x.countLabel])).toEqual([
      ['赤', '約1千本'],
      ['赤', '約2千本'],
    ]);
  });

  test('C-10 分けられない品種は、その品種1つで1本の帯。色の数は書かない', () => {
    const v = view(dec([item('ストック', [r('なぞの花', '2027-01', '2027-01'), r('ふしぎの花', '2027-01', '2027-01')])]));
    expect(v.bars.map((b) => [b.crop, b.name, b.colorCount, b.spoken])).toEqual([
      ['ストック', 'なぞの花', null, 'ストック なぞの花、1月、生育中'],
      ['ストック', 'ふしぎの花', null, 'ストック ふしぎの花、1月、生育中'],
    ]);
  });
});

describe('L 月ごとの一覧', () => {
  test('L-1 実物の16品種が、始まる月にちょうど1回ずつ出る', () => {
    const v = f0View();
    expect(v.monthList.map((m) => [m.ym, m.groups.reduce((n, g) => n + g.rows.length, 0), m.continuing.length])).toEqual([
      ['2026-12', 3, 0],
      ['2027-01', 3, 0],
      ['2027-02', 0, 1],
      ['2027-03', 10, 0],
      ['2027-04', 0, 1],
    ]);
    expect(v.monthList.map((m) => m.groups.map((g) => [g.crop, g.series, g.statusLabel]))).toEqual([
      [['ストック', 'ハイカルテット', '出荷中']],
      [['ストック', 'アーリーアイアン', '生育中']],
      [],
      [
        ['ストック', 'カルテット', '生育中'],
        ['キンギョソウ', 'レジェ', '生育中'],
      ],
      [],
    ]);
  });

  test('L-2 落ちない・重ならない：F0 といろいろな形の行を全部つなげても、手書きの一覧とちょうど同じ', () => {
    const f = f0();
    f.items.push(
      item('ダリア', [
        r('アルファ赤', '2026-10', '2026-12', 'harvesting', '約3千本'),
        r('デルタ赤', '2026-11', '2027-01'),
        r('デルタ白', '2026-11', null),
        r('アルファ赤', '2027-02', '2027-02', 'bud'),
        r('アルファ赤', '2027-02', '2027-02', 'bud'),
      ]),
      item('ヒマワリ', [
        r('ソル黄', '2027-05', '2027-06'),
        r('ソル黄', '2027-06', '2027-06', 'seedling', '約5千本'),
        r(null, '2027-08', null, 'seedling', null),
      ]),
      item('なぞの花', [r('ふしぎ', '2027-01', '2027-02', 'harvesting')]),
    );
    const names = { crops: { ...realNames().crops, ダリア: NAMES.crops.ダリア, ヒマワリ: NAMES.crops.ヒマワリ } };
    const want = [
      'ストック｜ハイカルテット｜チェリー｜2026-12｜約1千本',
      'ストック｜ハイカルテット｜ホワイト｜2026-12｜約1千本',
      'ストック｜ハイカルテット｜マリン｜2026-12｜約1千本',
      'ストック｜アーリーアイアン｜チェリー｜2027-01｜約2千本',
      'ストック｜アーリーアイアン｜ホワイト｜2027-01｜約2千本',
      'ストック｜アーリーアイアン｜マリン｜2027-01｜約2千本',
      'ストック｜カルテット｜アプリコット2｜2027-03｜約1千本',
      'ストック｜カルテット｜ディープイエロー｜2027-03｜約1千本',
      'ストック｜カルテット｜ホワイト｜2027-03｜約1千本',
      'ストック｜カルテット｜マリン｜2027-03｜約1千本',
      'ストック｜カルテット｜ローズ｜2027-03｜約1千本',
      'キンギョソウ｜レジェ｜イエロー｜2027-03｜約1千本',
      'キンギョソウ｜レジェ｜ゴールド｜2027-03｜約1千本',
      'キンギョソウ｜レジェ｜ピンク｜2027-03｜約1千本',
      'キンギョソウ｜レジェ｜ピンクソーダ｜2027-03｜約1千本',
      'キンギョソウ｜レジェ｜ホワイト｜2027-03｜約2千本',
      'ダリア｜アルファ｜赤｜2026-12｜約3千本',
      'ダリア｜デルタ｜赤｜2026-12｜約1千本',
      'ダリア｜デルタ｜白｜2026-12｜約1千本',
      'ダリア｜アルファ｜赤｜2027-02｜約1千本',
      'ダリア｜アルファ｜赤｜2027-02｜約1千本',
      'ヒマワリ｜ソル｜黄｜2027-05｜約1千本',
      'ヒマワリ｜ソル｜黄｜2027-06｜約5千本',
      'ヒマワリ｜｜ヒマワリ｜2027-08｜',
      'なぞの花｜｜ふしぎ｜2026-12｜約1千本',
    ];
    const v = view(f, names);
    expect(listedRows(v).sort()).toEqual([...want].sort());
    // 7か月目以降の花は「その先」だけ
    expect(v.beyond.map((m) => m.ym)).toEqual(['2027-06', '2027-08']);
    expect(v.monthList.map((m) => m.ym)).not.toContain('2027-06');
    // 帯と一覧で時期が食い違わない：帯の始まりの月ごとの花が、一覧の始まりの月ごとの花と同じ（手書き）
    const barMonths = [...new Set(v.bars.map((b) => `${b.from} ${b.crop} ${b.name}`))].sort();
    expect(barMonths).toEqual(
      [
        '2026-12 ストック ハイカルテット',
        '2026-12 ダリア アルファ',
        '2026-12 ダリア デルタ',
        '2026-12 なぞの花 ふしぎ',
        '2027-01 ストック アーリーアイアン',
        '2027-02 ダリア アルファ',
        '2027-03 キンギョソウ レジェ',
        '2027-03 ストック カルテット',
        '2027-05 ヒマワリ ソル',
      ].sort(),
    );
  });

  test('L-3 続く花の文', () => {
    const v = f0View();
    const cont = (ym, x = v) => x.monthList.find((m) => m.ym === ym).continuing;
    expect(cont('2027-02')).toEqual(['ストック アーリーアイアン（3色）が、1月から続いて出ます']);
    expect(cont('2027-04')).toEqual(['キンギョソウ レジェ（5色）が、3月から続いて出ます']);
    const three = view(dec([item('ストック', [r('アルファ赤', '2026-12', '2027-02'), r('なぞの花', '2027-01', '2027-02'), r(null, '2027-01', '2027-02')])]));
    expect(cont('2027-01', three)).toEqual(['ストック アルファ（1色）が、12月から続いて出ます']);
    expect(cont('2027-02', three)).toEqual([
      'ストック アルファ（1色）が、12月から続いて出ます',
      'ストックが、1月から続いて出ます',
      'ストック なぞの花が、1月から続いて出ます',
    ]);
  });

  test('L-3b 同じシリーズの色が、終わりの月か状態だけ違って2本の帯でも、続く花の文は1つにまとめる', () => {
    const v = view(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-02'), r('アルファ白', '2027-01', '2027-03'), r('アルファ青', '2027-01', '2027-02', 'bud')])]));
    expect(v.bars).toHaveLength(3);
    expect(v.monthList.map((m) => [m.ym, m.continuing])).toEqual([
      ['2027-01', []],
      ['2027-02', ['ストック アルファ（3色）が、1月から続いて出ます']],
      ['2027-03', ['ストック アルファ（1色）が、1月から続いて出ます']],
    ]);
  });

  test('L-4 出る花の無い月は一覧に出ず、暦には出る', () => {
    const v = view(dec([item('ストック', [r('アルファ赤', '2026-12', '2026-12'), r('ベータ赤', '2027-02', '2027-02')])]));
    expect(v.monthList.map((m) => [m.ym, m.month, m.year])).toEqual([
      ['2026-12', 12, 2026],
      ['2027-02', 2, 2027],
    ]);
    expect(v.months.map((m) => m.ym)).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  test('L-5 品種の並びは名前の表の順。表に無い品種は後ろに五十音で', () => {
    const v = f0View();
    expect(v.monthList[0].groups[0].rows.map((x) => [x.name, x.note])).toEqual([
      ['マリン', '薄紫'],
      ['ホワイト', '白'],
      ['チェリー', 'ピンク'],
    ]);
    const w = view(
      dec([
        item('ストック', [r('アルファワイン', '2027-01', '2027-01'), r('アルファ白', '2027-01', '2027-01'), r('アルファイエロー', '2027-01', '2027-01'), r('アルファ赤', '2027-01', '2027-01')]),
      ]),
    );
    expect(w.monthList[0].groups[0].rows.map((x) => x.name)).toEqual(['赤', '白', 'イエロー', 'ワイン']);
  });

  test('L-6 本数は受け取った文字のまま。足し算しない', () => {
    const v = f0View();
    const march = v.monthList.find((m) => m.ym === '2027-03');
    expect(march.groups[1].rows.map((x) => [x.name, x.countLabel])).toEqual([
      ['ホワイト', '約2千本'],
      ['イエロー', '約1千本'],
      ['ピンク', '約1千本'],
      ['ゴールド', '約1千本'],
      ['ピンクソーダ', '約1千本'],
    ]);
    const none = view(dec([item('ストック', [r('アルファ赤', '2027-01', '2027-01', 'growing', null)])]));
    expect(none.monthList[0].groups[0].rows[0].countLabel).toBeNull();
  });

  test('L-7 入力を書き換えない。2回呼んで同じ', () => {
    const input = deepFreeze({ forecast: f0(), names: realNames(), ...NONE });
    const first = buildCalendarView(input);
    const second = buildCalendarView(input);
    expect(first.bars.map(barShape)).toEqual(F0_BARS);
    expect(second).toEqual(first);
  });

  test('L-8 品種名の無い行も出る（花の名前だけで1行・帯も1本）', () => {
    const v = view(dec([item('ストック', [r(null, '2027-01', '2027-01')])]));
    expect(v.bars.map((b) => [b.crop, b.name, b.colorCount, b.spoken])).toEqual([['ストック', null, null, 'ストック、1月、生育中']]);
    expect(v.monthList[0].groups.map((g) => [g.crop, g.series, g.rows])).toEqual([
      ['ストック', null, [{ name: 'ストック', note: null, countLabel: '約1千本', photo: null }]],
    ]);
    expect(JSON.stringify(v.monthList) + v.title + v.bars[0].spoken).not.toMatch(/"null"|undefined/);
  });
});
