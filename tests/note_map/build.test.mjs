// 知識の木 段2：名簿の組み立て（あらすじ B1〜B6・B10・B11・B13 の差分・B17・B18・B22・B24・B26・B28 と、
// serializeRoster の項目の順・findUnplacedStale の境目）。時計は見ない（asOf・generatedAt は引数）
import { describe, expect, test } from 'vitest';
import { NoteMapStop } from '../../scripts/note_map/errors.mjs';
import { validateRoster } from '../../scripts/note_map/validate.mjs';
import { buildRoster, findUnplacedStale, serializeRoster } from '../../scripts/note_map/build.mjs';
import { ASOF, GEN, feedItem, input, okOthers, placedExtra, previousWith, sourceArticles } from './helpers/build_input.mjs';
import { ID, art, base, newArticle } from './helpers/roster.mjs';
import { SR } from './helpers/sync_reasons.mjs';
import { tzTest } from './helpers/tz.mjs';

function stopReason(fn) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(NoteMapStop);
    return e.reason;
  }
  return 'THROWN-NOTHING';
}
const byId = (roster, id) => roster.articles.filter((a) => a.id === id);
// テスト側の並べ替え（実装と共有しない）：公開日の新しい順・同日は識別の昇順
const sortedIds = (articles) =>
  [...articles].sort((a, b) => (a.publishedOn === b.publishedOn ? (a.id < b.id ? -1 : 1) : a.publishedOn < b.publishedOn ? 1 : -1)).map((a) => a.id);

describe('基準：35本の正本＋配信なし＋ほかの読みもの5つが取れた', () => {
  test('35本・全部 placed・new 0・警告なし・検査を通る・日付は引数のとおり', () => {
    const { roster, warnings } = buildRoster(input());
    expect(roster.articles).toHaveLength(35);
    expect(roster.articles.every((a) => a.state === 'placed')).toBe(true);
    expect(warnings).toEqual({});
    expect(roster.schemaVersion).toBe(1);
    expect(roster.asOf).toBe(ASOF);
    expect(roster.generatedAt).toBe(GEN);
    expect(validateRoster(roster)).toEqual({ ok: true });
    expect(roster.others.map((o) => o.fetchedOn)).toEqual(Array(5).fill(ASOF));
  });
  test('置き場所・題・有料などは正本のとおり（正本の1件ごとに項目が全部同じ。thumb だけ null）', () => {
    const { roster } = buildRoster(input());
    const want = Object.fromEntries(base().articles.map((a) => [a.id, a]));
    expect(roster.articles).toHaveLength(35); // 0件で緑にならない
    for (const a of roster.articles) expect(a, a.id).toEqual(want[a.id]);
  });
  test('入力を書き換えない', () => {
    const inp = input({ agriItems: [feedItem('n111111111111')] });
    const copy = structuredClone({ ...inp, thumbIds: [...inp.thumbIds] });
    buildRoster(inp);
    expect({ ...inp, thumbIds: [...inp.thumbIds] }).toEqual(copy);
  });
});

describe('§2-2 並び', () => {
  test('記事は公開日の新しい順・同日は識別の昇順（正本が逆順でも同じ）。先頭2件は手で書いた値', () => {
    const rev = sourceArticles().reverse();
    const { roster } = buildRoster(input({ articles: rev }));
    expect(roster.articles.map((a) => a.id)).toEqual(sortedIds(base().articles));
    expect(roster.articles[0].id).toBe('n9b94d881407f'); // 12-16 の2本のうち識別が小さいほう
    expect(roster.articles[1].id).toBe('neae4a039c065');
    expect(roster.articles[34].publishedOn <= roster.articles[33].publishedOn).toBe(true);
  });
  test('枝・取り組み・ほかの読みものは structure.json の順のまま', () => {
    const r = base();
    const structure = { branches: [...r.branches].reverse(), units: [...r.units].reverse(), magazines: r.others.map((o) => ({ id: o.id, name: o.name, line: o.line, url: o.url })).reverse() };
    const out = buildRoster(input({ structure, others: okOthers(r) })).roster;
    expect(out.branches.map((b) => b.id)).toEqual(r.branches.map((b) => b.id).reverse());
    expect(out.units.map((u) => u.id)).toEqual(r.units.map((u) => u.id).reverse());
    expect(out.others.map((o) => o.id)).toEqual(r.others.map((o) => o.id).reverse());
  });
});

describe('B1 同じ入力で同じ', () => {
  test('同じ入力を2回：generatedAt を除いてバイト同一。generatedAt を1分ずらしても generatedAt の行だけが違う', () => {
    const a = serializeRoster(buildRoster(input()).roster);
    const b = serializeRoster(buildRoster(input({ generatedAt: '2026-12-18T06:01:00+09:00' })).roster);
    expect(JSON.parse(a).articles).toHaveLength(35); // 空の名簿で2回同じになって緑にならない
    expect(a).not.toBe(b);
    expect(a.replace(/"generatedAt": "[^"]*"/, '')).toBe(b.replace(/"generatedAt": "[^"]*"/, ''));
    expect(serializeRoster(buildRoster(input()).roster)).toBe(a);
  });
  test('1回目の出力を前回にして2回目：同じ（新着の引き継ぎ・ほかの読みものがあっても）', () => {
    const feed = [feedItem('n111111111111', { publishedOn: '2026-12-17' })];
    const first = buildRoster(input({ agriItems: feed })).roster;
    const second = buildRoster(input({ agriItems: feed, previous: first })).roster;
    expect(first.articles).toHaveLength(36); // 空の名簿で2回同じになって緑にならない
    expect(serializeRoster(second)).toBe(serializeRoster(first));
  });
});

describe('B2 正本が勝つ・B26 公開日の食い違い', () => {
  test('識別が同じ・題が違う：1件・placed・題は正本・警告なし', () => {
    const { roster, warnings } = buildRoster(input({ agriItems: [feedItem(ID.measure1, { title: '配信の別の題', publishedOn: art(base(), ID.measure1).publishedOn })] }));
    const got = byId(roster, ID.measure1);
    expect(got).toHaveLength(1);
    expect(got[0].state).toBe('placed');
    expect(got[0].title).toBe(art(base(), ID.measure1).title);
    expect(warnings).toEqual({});
  });
  test('B26 公開日が違う：正本の日付が勝ち、警告の数に出る（止まらない）。2件なら2', () => {
    const a = art(base(), ID.measure1);
    const b = art(base(), ID.giji1);
    const { roster, warnings } = buildRoster(input({ agriItems: [feedItem(a.id, { publishedOn: '2026-01-01' }), feedItem(b.id, { publishedOn: '2026-01-02' })] }));
    expect(byId(roster, a.id)[0].publishedOn).toBe(a.publishedOn);
    expect(warnings).toEqual({ published_mismatch: 2 });
  });
});

describe('B3 正本に無く配信にある記事は new', () => {
  test('項目は題・URL・公開日だけ。ほかは全部 null・1件', () => {
    const { roster } = buildRoster(input({ agriItems: [feedItem('n111111111111', { title: '新着の題', publishedOn: '2026-12-16' })] }));
    expect(roster.articles).toHaveLength(36);
    expect(byId(roster, 'n111111111111')).toEqual([
      {
        id: 'n111111111111',
        url: 'https://note.com/farm_eolica/n/n111111111111',
        title: '新着の題',
        publishedOn: '2026-12-16',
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
      },
    ]);
    expect(validateRoster(roster)).toEqual({ ok: true });
  });
  test('公開日が asOf より先：外さず new で通し、警告 feed_item_date_future。asOf と同じ日は警告なし（境目）', () => {
    const { roster, warnings } = buildRoster(input({ agriItems: [feedItem('n111111111111', { publishedOn: '2026-12-19' }), feedItem('n222222222222', { publishedOn: '2026-12-18' })] }));
    expect(byId(roster, 'n111111111111')[0].state).toBe('new');
    expect(byId(roster, 'n222222222222')[0].state).toBe('new');
    expect(warnings).toEqual({ feed_item_date_future: 1 });
  });
});

describe('B4・B5 new の引き継ぎと placed への切り替わり', () => {
  const X = 'n111111111111';
  const prevWithNew = (over = {}) => {
    const p = previousWith();
    p.articles.push(newArticle(X, { title: '前回の新着', publishedOn: '2026-12-16', ...over }));
    return p;
  };
  test('B4 前回 new で、今日の配信にも正本にも無い：そのまま残る（黙って消えない）', () => {
    const { roster } = buildRoster(input({ previous: prevWithNew() }));
    expect(byId(roster, X)).toEqual([newArticle(X, { title: '前回の新着', publishedOn: '2026-12-16' })]);
    expect(roster.articles).toHaveLength(36);
  });
  test('B5 正本に入った：placed に変わり、new 版は残らない（1件・置き場所が入る）。配信にまだあっても二重にならない', () => {
    const articles = [...sourceArticles(), placedExtra(X, { publishedOn: '2026-12-16' })];
    for (const agriItems of [[], [feedItem(X, { publishedOn: '2026-12-16' })]]) {
      const { roster } = buildRoster(input({ previous: prevWithNew(), articles, agriItems }));
      const got = byId(roster, X);
      expect(got).toHaveLength(1);
      expect(got[0].state).toBe('placed');
      expect(got[0].branch).toBe(art(base(), ID.measure1).branch);
      expect(got[0].unit).toBe(art(base(), ID.measure1).unit);
      expect(roster.articles).toHaveLength(36);
    }
  });
  test('B17 置き場所が付かないまま：前回 new ＋今日の配信にもある → new のまま1件（除外リストなし）', () => {
    const { roster } = buildRoster(input({ previous: prevWithNew(), agriItems: [feedItem(X, { title: '前回の新着', publishedOn: '2026-12-16' })] }));
    expect(byId(roster, X)).toHaveLength(1);
    expect(byId(roster, X)[0].state).toBe('new');
  });
});

describe('B6 正本の識別の重複', () => {
  test('同じ識別が2行：duplicate_id で止まる（1件にまとめない）', () => {
    const articles = [...sourceArticles(), { ...sourceArticles()[0], title: '別の題' }];
    expect(stopReason(() => buildRoster(input({ articles })))).toBe('duplicate_id');
  });
});

describe('B28 消す識別の指定（組み立て側）', () => {
  const T = ID.measure1;
  test('指定した識別は、正本・配信・前回の引き継ぎのどこにあっても名簿に入らない', () => {
    const p = previousWith();
    p.articles.push(newArticle('n111111111111', { publishedOn: '2026-12-16' }));
    const inp = input({
      previous: p,
      agriItems: [feedItem(T, { publishedOn: art(base(), T).publishedOn }), feedItem('n111111111111', { publishedOn: '2026-12-16' })],
      removeIds: [T, 'n111111111111'],
    });
    const { roster } = buildRoster(inp);
    expect(byId(roster, T)).toEqual([]);
    expect(byId(roster, 'n111111111111')).toEqual([]);
    expect(roster.articles).toHaveLength(34);
  });
  test('相方：指定しなければ両方入る', () => {
    const p = previousWith();
    p.articles.push(newArticle('n111111111111', { publishedOn: '2026-12-16' }));
    const { roster } = buildRoster(input({ previous: p }));
    expect(byId(roster, T)).toHaveLength(1);
    expect(byId(roster, 'n111111111111')).toHaveLength(1);
  });
});

describe('B18 木に入る記事は DX の配信から選ぶ（ほかの読みものは new にならない）', () => {
  test('ほかの読みものの項目の識別が正本に無くても、記事にも new にもならない', () => {
    const { roster } = buildRoster(input());
    expect(roster.articles).toHaveLength(35);
    expect(roster.articles.filter((a) => a.state === 'new')).toEqual([]);
    const ids = new Set(roster.articles.map((a) => a.id));
    for (const o of roster.others) expect(ids.has(o.latest.url.split('/n/')[1])).toBe(false);
  });
});

describe('B22・B10・B11 ほかの読みもの', () => {
  const pubAt = (day, hh) => Date.parse(`${day}T${hh}:00+09:00`);
  test('B22 新しい順でない項目の中から公開時刻の一番新しい1本。fetchedOn は asOf・題・URL・日付は項目のとおり', () => {
    const items = [
      feedItem('naaaaaaaaaaaa', { title: '古い', publishedOn: '2026-12-01', publishedAt: pubAt('2026-12-01', '10:00') }),
      feedItem('nbbbbbbbbbbbb', { title: '一番新しい', publishedOn: '2026-12-12', publishedAt: pubAt('2026-12-12', '10:00') }),
      feedItem('ncccccccccccc', { title: '中', publishedOn: '2026-12-05', publishedAt: pubAt('2026-12-05', '10:00') }),
    ];
    const r = base();
    const { roster } = buildRoster(input({ others: okOthers(r, { podcast: { ok: true, items } }) }));
    const p = roster.others.find((o) => o.id === 'podcast');
    expect(p.latest).toEqual({ title: '一番新しい', url: 'https://note.com/farm_eolica/n/nbbbbbbbbbbbb', publishedOn: '2026-12-12' });
    expect(p.fetchedOn).toBe(ASOF);
  });
  test('B22 同じ公開時刻なら識別の昇順で先のもの。同じ日でも時刻が新しいほうが勝つ', () => {
    const t = pubAt('2026-12-12', '10:00');
    const tie = [feedItem('nbbbbbbbbbbbb', { title: 'b', publishedOn: '2026-12-12', publishedAt: t }), feedItem('naaaaaaaaaaaa', { title: 'a', publishedOn: '2026-12-12', publishedAt: t })];
    const sameDay = [feedItem('nbbbbbbbbbbbb', { title: '朝', publishedOn: '2026-12-12', publishedAt: pubAt('2026-12-12', '06:00') }), feedItem('naaaaaaaaaaaa', { title: '夕', publishedOn: '2026-12-12', publishedAt: pubAt('2026-12-12', '18:00') })];
    const r = base();
    const get = (items) => buildRoster(input({ others: okOthers(r, { honne: { ok: true, items } }) })).roster.others.find((o) => o.id === 'honne').latest.title;
    expect(get(tie)).toBe('a');
    expect(get(sameDay)).toBe('夕');
  });

  const failing = (id, extra = {}) => okOthers(base(), { [id]: { ok: false, items: [], ...extra } });
  test('B10 取れない1つ：前回の fetchedOn が asOf の3日前＝前回値を保つ（警告 others_kept:1）。他の4つは今日の値', () => {
    const prev = previousWith({ 'weekly-diary': '2026-12-15' });
    const { roster, warnings } = buildRoster(input({ previous: prev, others: failing('weekly-diary') }));
    const w = roster.others.find((o) => o.id === 'weekly-diary');
    expect(w.latest).toEqual(prev.others.find((o) => o.id === 'weekly-diary').latest);
    expect(w.fetchedOn).toBe('2026-12-15'); // 失敗した日は前回の値を持ち越す
    expect(warnings).toEqual({ others_kept: 1 });
    const rest = roster.others.filter((o) => o.id !== 'weekly-diary');
    expect(rest).toHaveLength(4);
    expect(rest.every((o) => o.fetchedOn === ASOF)).toBe(true);
    expect(rest.every((o) => o.latest.title.endsWith('の最新'))).toBe(true);
  });
  test('B10 4日前＝others_stale で止まる／保てる前回値が無い（B11）＝others_unavailable', () => {
    expect(stopReason(() => buildRoster(input({ previous: previousWith({ 'weekly-diary': '2026-12-14' }), others: failing('weekly-diary') })))).toBe(SR.othersStale);
    expect(stopReason(() => buildRoster(input({ previous: null, others: failing('weekly-diary') })))).toBe(SR.othersUnavailable);
    const prevNoEntry = previousWith();
    prevNoEntry.others = prevNoEntry.others.filter((o) => o.id !== 'weekly-diary');
    expect(stopReason(() => buildRoster(input({ previous: prevNoEntry, others: failing('weekly-diary') })))).toBe(SR.othersUnavailable);
  });
  test('B10 月またぎ・年またぎ（asOf 2027-01-02）：12-30＝保つ・12-29＝止まる', () => {
    const keep = buildRoster(input({ asOf: '2027-01-02', generatedAt: '2027-01-02T06:00:00+09:00', previous: previousWith({ podcast: '2026-12-30' }), others: failing('podcast') }));
    expect(keep.warnings).toEqual({ others_kept: 1 });
    expect(stopReason(() => buildRoster(input({ asOf: '2027-01-02', generatedAt: '2027-01-02T06:00:00+09:00', previous: previousWith({ podcast: '2026-12-29' }), others: failing('podcast') })))).toBe(SR.othersStale);
  });
  test('B22 取れても項目が0件の配信は取れない扱い（前回値を保つ）。ok なのに items が空', () => {
    const prev = previousWith({ honne: '2026-12-16' });
    const { roster, warnings } = buildRoster(input({ previous: prev, others: okOthers(base(), { honne: { ok: true, items: [] } }) }));
    expect(roster.others.find((o) => o.id === 'honne').fetchedOn).toBe('2026-12-16');
    expect(warnings).toEqual({ others_kept: 1 });
  });
  test('取れて前回値があるときは今日の値に更新する（前回値で上書きしない）', () => {
    const prev = previousWith({ podcast: '2026-12-17' });
    const { roster, warnings } = buildRoster(input({ previous: prev }));
    expect(roster.others).toHaveLength(5); // 0件で緑にならない
    expect(roster.others.every((o) => o.fetchedOn === ASOF)).toBe(true);
    expect(warnings).toEqual({});
  });
});

describe('B24 見出し画像の付け方（thumb の付与）', () => {
  test('thumbIds にある識別だけ /images/note-map/<識別>.webp。外れた記事は null。関係ない識別は無視', () => {
    const withThumb = buildRoster(input({ thumbIds: new Set([ID.measure1, ID.giji1, 'n999999999999']) })).roster;
    expect(art(withThumb, ID.measure1).thumb).toBe(`/images/note-map/${ID.measure1}.webp`);
    expect(art(withThumb, ID.giji1).thumb).toBe(`/images/note-map/${ID.giji1}.webp`);
    expect(withThumb.articles.filter((a) => a.thumb !== null)).toHaveLength(2);
    expect(validateRoster(withThumb)).toEqual({ ok: true });
    const without = buildRoster(input({ thumbIds: new Set([ID.giji1]) })).roster;
    expect(art(without, ID.measure1).thumb).toBeNull(); // 画像が消えた
    expect(art(without, ID.giji1).thumb).toMatch(/n[0-9a-f]{12}\.webp$/);
  });
  test('new の記事には thumb を付けない（置き場所の付く前）', () => {
    const { roster } = buildRoster(input({ agriItems: [feedItem('n111111111111')], thumbIds: new Set(['n111111111111']) }));
    expect(byId(roster, 'n111111111111')[0].thumb).toBeNull();
  });
});

describe('§2-2 serializeRoster：項目の順を固定（2スペース字下げ・末尾改行）', () => {
  const built = () => buildRoster(input({ agriItems: [feedItem('n111111111111', { publishedOn: '2026-12-17' })], thumbIds: new Set([ID.measure1]) })).roster;
  test('名簿・枝・取り組み・記事・ほかの読みもの（latest も）の項目の順', () => {
    const text = serializeRoster(built());
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.startsWith('{\n  "schemaVersion": 1,\n  "asOf"')).toBe(true);
    const j = JSON.parse(text);
    expect(Object.keys(j)).toEqual(['schemaVersion', 'asOf', 'generatedAt', 'branches', 'units', 'articles', 'others']);
    expect(Object.keys(j.branches[0])).toEqual(['id', 'order', 'name', 'treeName', 'short', 'line']);
    expect(Object.keys(j.units[0])).toEqual(['id', 'branch', 'order', 'name', 'short', 'line', 'worksKeys']);
    const keys = ['id', 'url', 'title', 'publishedOn', 'paid', 'price', 'state', 'branch', 'unit', 'label', 'series', 'from', 'fork', 'articleId', 'thumb'];
    for (const a of j.articles) expect(Object.keys(a)).toEqual(keys);
    expect(j.articles.some((a) => a.state === 'new')).toBe(true); // new の記事も同じ順
    expect(Object.keys(j.others[0])).toEqual(['id', 'name', 'line', 'url', 'latest', 'fetchedOn']);
    expect(Object.keys(j.others[0].latest)).toEqual(['title', 'url', 'publishedOn']);
  });
  test('入力の項目の順が違っても、出力の順は同じ。日本語は \\u エスケープにしない', () => {
    const r = built();
    expect(r.articles).toHaveLength(36); // 0件で緑にならない
    expect(r.others).toHaveLength(5);
    const scrambled = structuredClone(r);
    scrambled.articles = scrambled.articles.map((a) => Object.fromEntries(Object.entries(a).reverse()));
    scrambled.others = scrambled.others.map((o) => Object.fromEntries(Object.entries(o).reverse()));
    expect(serializeRoster(scrambled)).toBe(serializeRoster(r));
    expect(serializeRoster(r)).toContain('まず全体像から');
    expect(serializeRoster(r)).not.toContain('\\u');
  });
  test('読み戻すと元の名簿と同じ（検査も通る）', () => {
    const r = built();
    expect(r.articles).toHaveLength(36); // 0件で緑にならない
    expect(JSON.parse(serializeRoster(r))).toEqual(r);
    expect(validateRoster(JSON.parse(serializeRoster(r)))).toEqual({ ok: true });
  });
});

describe('B12 findUnplacedStale（置き場所なしの新着の見張り）', () => {
  const rosterAt = (asOf, publishedOn, state = 'new') => {
    const r = base();
    r.asOf = asOf;
    r.articles.push(state === 'new' ? newArticle('n111111111111', { publishedOn }) : { ...art(base(), ID.measure1), id: 'n111111111111', url: 'https://note.com/farm_eolica/n/n111111111111', publishedOn });
    return r;
  };
  tzTest('差3日（asOf 2026-12-18・公開 12-15）＝入らない／差4日（12-14）＝入る', () => {
    expect(findUnplacedStale(rosterAt('2026-12-18', '2026-12-15'))).toEqual([]);
    expect(findUnplacedStale(rosterAt('2026-12-18', '2026-12-14'))).toEqual(['n111111111111']);
  });
  tzTest('月またぎ・年またぎ（asOf 2027-01-02）：12-30＝通る・12-29＝入る', () => {
    expect(findUnplacedStale(rosterAt('2027-01-02', '2026-12-30'))).toEqual([]);
    expect(findUnplacedStale(rosterAt('2027-01-02', '2026-12-29'))).toEqual(['n111111111111']);
  });
  tzTest('先の日付（差が負）は入らない', () => {
    expect(findUnplacedStale(rosterAt('2026-12-18', '2026-12-25'))).toEqual([]);
  });
  tzTest('相方：同じ4日前でも placed なら入らない。placed の古い記事（35本）は入らない', () => {
    expect(findUnplacedStale(rosterAt('2026-12-18', '2026-12-14', 'placed'))).toEqual([]);
    expect(findUnplacedStale(base())).toEqual([]);
  });
  test('複数なら全部の識別（順は問わない）', () => {
    const r = rosterAt('2026-12-18', '2026-12-14');
    r.articles.push(newArticle('n222222222222', { publishedOn: '2026-12-01' }), newArticle('n333333333333', { publishedOn: '2026-12-17' }));
    expect(findUnplacedStale(r).sort()).toEqual(['n111111111111', 'n222222222222']);
  });
});
