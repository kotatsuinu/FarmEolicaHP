// 合成の画像（実物ではなく、先頭の印と長さだけを本物に合わせた中身）
// webp：先頭が RIFF＋4バイト（長さ）＋WEBP。n は全体のバイト数（12 以上）
export function webp(n) {
  if (n < 12) throw new Error('テスト側の誤り：webp は12バイト以上');
  const b = Buffer.alloc(n, 0x20);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(n - 8, 4);
  b.write('WEBP', 8, 'latin1');
  return b;
}
// 拡張子だけ webp の偽装：PNG の先頭8バイト＋詰め物
export function fakePng(n = 100) {
  const b = Buffer.alloc(n, 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  return b;
}
