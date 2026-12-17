// 知識の木 段1：名簿の検査（あらすじ §6 V1〜V20）
// 止まるテストは「止まった」だけでなく狙いの理由の種類まで確かめる。期待はあらすじの表から手で書いた
import { describe, expect, test } from 'vitest';
import { NOTE_MAP_STOP_REASONS, NoteMapStop } from '../../scripts/note_map/errors.mjs';
import { validateRoster, validateStructure } from '../../scripts/note_map/validate.mjs';
import { ID, art, base, newArticle, structureOf } from './helpers/roster.mjs';
import { ALL_REASONS, R } from './helpers/reasons.mjs';
import { STOP_CASES, buildCase } from './helpers/stop_cases.mjs';
import { tzTest } from './helpers/tz.mjs';

const ok = (r, opts) => expect(validateRoster(r, opts)).toEqual({ ok: true });
function stops(r, reason, opts) {
  const out = validateRoster(r, opts);
  expect(out.ok).toBe(false);
  expect(out.reason).toBe(reason);
  expect(typeof out.message).toBe('string');
  expect(out.message.length).toBeGreaterThan(0);
}

describe('R0 理由の種類の一覧', () => {
  test('R0 実装の一覧が手書きの一覧と同じ（過不足なし・値は英小文字と _）', () => {
    expect(Object.values(NOTE_MAP_STOP_REASONS).sort()).toEqual([...ALL_REASONS].sort());
    for (const v of ALL_REASONS) expect(v).toMatch(/^[a-z_]+$/);
    expect(new NoteMapStop('x_y', 'm').reason).toBe('x_y');
  });
  test('R1 手書きの一覧の全部の理由が、どれかの「止まる」入力の狙いになっている（粒度の確認）', () => {
    const covered = new Set(STOP_CASES.map((c) => c.reason));
    expect([...ALL_REASONS].filter((x) => !covered.has(x))).toEqual([]);
  });
});

describe('V1 正しい名簿が通る（基準）', () => {
  test('V1 最初の35本の名簿が通る', () => ok(base()));
  test('V1 材料が実物の35本の形（枝 3/3/9/8/6/4/2・取り組み15・有料8・from 9・fork 5・全部 placed）', () => {
    const r = base();
    const count = {};
    for (const a of r.articles) count[a.branch] = (count[a.branch] ?? 0) + 1;
    expect(count).toEqual({ root: 3, house: 3, voice: 9, think: 8, base: 6, cms: 4, photo: 2 });
    expect(r.articles).toHaveLength(35);
    expect(r.units).toHaveLength(15);
    expect(r.articles.filter((a) => a.paid === true)).toHaveLength(8);
    expect(r.articles.filter((a) => a.from !== null)).toHaveLength(9);
    expect(r.articles.filter((a) => a.fork !== null)).toHaveLength(5);
    expect(r.articles.every((a) => a.state === 'placed' && a.articleId === null && a.thumb === null)).toBe(true);
    expect(r.asOf).toBe('2026-12-18');
  });
  test('V1 検査は入力を書き換えない', () => {
    const r = base();
    const copy = structuredClone(r);
    validateRoster(r, { previous: base(), removeIds: [] });
    expect(r).toEqual(copy);
  });
  test('V1 空振り防止：止まる入力の一覧は全部、正しい名簿とは別の名簿', () => {
    for (const c of STOP_CASES) if (!c.sameRoster) expect(buildCase(c)).not.toEqual(base());
  });
});

describe('V2〜V20 止まる（1か所だけ壊した名簿）', () => {
  for (const c of STOP_CASES) {
    test(`${c.id} ${c.name} → ${c.reason}`, () => {
      const opts = c.prev ? { previous: base(), ...(c.opts ?? {}) } : c.opts;
      stops(buildCase(c), c.reason, opts);
    });
  }
});

describe('V2〜V20 通る側（相方）', () => {
  test('V2 schemaVersion 1 だけ通る', () => ok({ ...base(), schemaVersion: 1 }));
  test('V8 直線 A→B→C は通る（議事録 ①→②→③）', () => {
    const r = base();
    expect(art(r, ID.giji3).from).toBe(ID.giji2);
    expect(art(r, ID.giji2).from).toBe(ID.giji1);
    expect(art(r, ID.giji1).from).toBeNull();
    ok(r);
  });
  test('V9 同じ取り組みの記事への from は通る（測る① の from を開発記に）', () => {
    const r = base();
    art(r, ID.measure1).from = ID.eolicaDev;
    ok(r);
  });
  test('V10 note.com/farm_eolica/n/<識別> は通る', () => {
    const r = base();
    expect(art(r, ID.measure1).url).toBe(`https://note.com/farm_eolica/n/${ID.measure1}`);
    ok(r);
  });
  test('V12 閏日 2028-02-29 は通る', () => {
    const r = base();
    art(r, ID.measure1).publishedOn = '2028-02-29';
    ok(r);
  });
  tzTest('V12 実在しない日は時刻帯に依らず止まる（2026-02-30・2026-13-01）・実在の日は通る', () => {
    for (const d of ['2026-02-30', '2026-13-01', '2026-04-31']) {
      const r = base();
      art(r, ID.measure1).publishedOn = d;
      stops(r, R.date);
    }
    for (const d of ['2026-12-16', '2026-12-31', '2026-01-01', '2026-02-28']) {
      const r = base();
      art(r, ID.measure1).publishedOn = d;
      ok(r);
    }
  });
  test('V13 題が200字ちょうどは通る（201字は止まる）', () => {
    const r = base();
    art(r, ID.measure1).title = '字'.repeat(200);
    ok(r);
  });
  test('V13 実物の最長の題（62字）より上限に余裕がある', () => {
    const longest = Math.max(...base().articles.map((a) => [...a.title].length));
    expect(longest).toBeLessThan(100);
  });
  test('V13 絵文字など2コードユニットの字も1字と数える（200個は通る）', () => {
    const r = base();
    art(r, ID.measure1).title = '🌸'.repeat(200);
    ok(r);
  });
  describe('V14 前回の名簿との比べ', () => {
    test('V14 同じ35本は通る', () => ok(base(), { previous: base() }));
    test('V14 消す識別を指定して1本消えたら通る', () => {
      const r = base();
      r.articles = r.articles.filter((a) => a.id !== ID.phonte2);
      ok(r, { previous: base(), removeIds: [ID.phonte2] });
    });
    test('V14 前回に無い識別が増えても通る', () => {
      const r = base();
      r.articles.push(newArticle('n111111111111'));
      ok(r, { previous: base() });
    });
    test('V14 前回の名簿が無い（初回）ときは比べない', () => {
      const r = base();
      r.articles = r.articles.filter((a) => a.id !== ID.phonte2 && a.id !== ID.cms4);
      ok(r, { previous: null });
      ok(r);
    });
    test('V14 前回が new だった記事が placed に変わっても識別が同じなら通る', () => {
      const prev = base();
      prev.articles.push(newArticle('n111111111111'));
      const cur = base();
      cur.articles.push({ ...art(cur, ID.cms4), id: 'n111111111111', url: 'https://note.com/farm_eolica/n/n111111111111', from: null, fork: null, label: null });
      ok(cur, { previous: prev });
    });
    test('V14 前回の名簿の形が違うと止まる', () => stops(base(), R.shape, { previous: { articles: 5 } }));
    test('V14 removeIds が配列でないと止まる', () => stops(base(), R.removeId, { previous: base(), removeIds: 'n1' }));
    test('V14 前回が無いのに消す指定があると止まる', () => stops(base(), R.removeId, { previous: null, removeIds: [ID.phonte2] }));
  });
  test('V15 有料：980・金額 null（不明）・new の不明 null は通る', () => {
    for (const o of [{ paid: true, price: 980 }, { paid: true, price: null }]) {
      const r = base();
      Object.assign(art(r, ID.measure1), o);
      ok(r);
    }
    const r = base();
    r.articles.push(newArticle('n111111111111'));
    ok(r);
  });
  test('V16 new（置き場所なし・paid null）は通る', () => {
    const r = base();
    r.articles.push(newArticle('n111111111111'));
    ok(r);
  });
  test('V17 thumb：自分の識別の webp は通る', () => {
    const r = base();
    art(r, ID.measure1).thumb = `/images/note-map/${ID.measure1}.webp`;
    ok(r);
  });
  test('V18 枝・取り組みの id が小文字と数字と - なら通る（house・eolica-system・root）', () => {
    const r = base();
    expect(r.branches.map((b) => b.id)).toContain('house');
    expect(r.units.map((u) => u.id)).toContain('eolica-system');
    ok(r);
  });
  test('V19 マガジンの URL が /m/m＋16進12桁・latest が /n/ 形なら通る', () => {
    const r = base();
    r.others[0].url = 'https://note.com/farm_eolica/m/m55c7e4d169fb';
    ok(r);
  });
});

describe('V20 構造の検査（structure.json 側）', () => {
  test('V20 正しい構造が通る', () => expect(validateStructure(structureOf(base()))).toEqual({ ok: true }));
  test('V20 枝 id の重複 → structure_invalid', () => {
    const s = structureOf(base());
    s.branches.push({ ...structuredClone(s.branches[1]), name: '別名' });
    const out = validateStructure(s);
    expect(out).toMatchObject({ ok: false, reason: R.structure });
  });
  test('V20 取り組みの branch が無い → structure_invalid', () => {
    const s = structureOf(base());
    s.units[0].branch = 'nowhere';
    expect(validateStructure(s)).toMatchObject({ ok: false, reason: R.structure });
  });
  test('V20 worksKeys が別の取り組みと重複 → structure_invalid', () => {
    const s = structureOf(base());
    s.units[3].worksKeys = ['eolica-system'];
    expect(validateStructure(s)).toMatchObject({ ok: false, reason: R.structure });
  });
  test('V18 枝の id が大文字・空白・引用符 → id_invalid', () => {
    for (const bad of ['House', 'a b', 'x"y', '']) {
      const s = structureOf(base());
      s.branches[1].id = bad;
      expect(validateStructure(s)).toMatchObject({ ok: false, reason: R.idInvalid });
    }
  });
  test('V19 マガジンの URL が /m/ 形でない → structure_invalid', () => {
    const s = structureOf(base());
    s.magazines[0].url = `https://note.com/farm_eolica/n/${ID.measure1}`;
    expect(validateStructure(s)).toMatchObject({ ok: false, reason: R.structure });
  });
  test('V20 構造が null・branches が配列でない → shape_invalid', () => {
    expect(validateStructure(null)).toMatchObject({ ok: false, reason: R.shape });
    expect(validateStructure({ branches: {}, units: [] })).toMatchObject({ ok: false, reason: R.shape });
  });
  test('V20 magazines が無くても（名簿の branches・units の検査として）通る', () => {
    const s = structureOf(base());
    delete s.magazines;
    expect(validateStructure(s)).toEqual({ ok: true });
  });
});
