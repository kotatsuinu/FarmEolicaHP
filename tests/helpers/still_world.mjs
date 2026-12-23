// 本物の組み立てを、いつ・どこで流しても同じ結果にする（node --import で先に読み込む。本番の組み立てでは使わない）。
// ・時計：起動したときを 2026-12-24 12:00（日本時間）とみなして進む。
//   トップ・商品ページの「これから出る花」（今の月より後だけ出す）と、全ページの下の年号が、組み立てた日で変わるため
// ・通信：必ず失敗させる。園主のデジタル名刺（/sekiguchi/）が note の最新記事を取りに行くため（失敗すると決まった2件が出る）
const START = Date.UTC(2026, 11, 24, 3, 0, 0);
const RealDate = Date;
const shift = START - RealDate.now();
class StillDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(RealDate.now() + shift);
    else super(...args);
  }
  static now() {
    return RealDate.now() + shift;
  }
}
globalThis.Date = StillDate;
globalThis.fetch = async () => {
  throw new Error('試しの組み立てなので通信しない（tests/helpers/still_world.mjs）');
};
