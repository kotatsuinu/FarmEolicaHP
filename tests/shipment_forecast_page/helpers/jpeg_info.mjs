// JPEG の大きさと付帯情報（位置情報・機種など）を、ファイルの中身から読む。
// 画像の道具（sharp）の読み取りは使わない（見本を作る側と確かめる側を別の作りにするため）
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** 見本の JPEG を作るときだけ使う（Astro が持っている sharp） */
export const sharp = createRequire(req.resolve('astro/package.json'))('sharp');

/** Exif の中の「位置情報の欄」に、実際に何件入っているか。欄だけあって中身が空なら0（商品ページの写真がこの形） */
function gpsEntries(buf, tiff) {
  const le = buf.toString('latin1', tiff, tiff + 2) === 'II';
  const u16 = (o) => (le ? buf.readUInt16LE(tiff + o) : buf.readUInt16BE(tiff + o));
  const u32 = (o) => (le ? buf.readUInt32LE(tiff + o) : buf.readUInt32BE(tiff + o));
  const ifd = u32(4);
  for (let i = 0; i < u16(ifd); i++) {
    const at = ifd + 2 + i * 12;
    if (u16(at) === 0x8825) return u16(u32(at + 8));
  }
  return 0;
}

export function jpegInfo(buf) {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xffd8) throw new Error('JPEG ではない');
  const out = { width: 0, height: 0, extras: [], hasLocation: /GPSL(at|ong)itude/.test(buf.toString('latin1')) };
  for (let at = buf.indexOf('Exif\0\0', 0, 'latin1'); at >= 0; at = buf.indexOf('Exif\0\0', at + 6, 'latin1')) if (gpsEntries(buf, at + 6) > 0) out.hasLocation = true;
  for (let i = 2; buf[i] === 0xff && buf[i + 1] !== 0xda; i += 2 + buf.readUInt16BE(i + 2)) {
    const m = buf[i + 1];
    const head = buf.toString('latin1', i + 4, i + 16);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) [out.height, out.width] = [buf.readUInt16BE(i + 5), buf.readUInt16BE(i + 7)];
    // 絵そのものに要るもの（JFIF・色の決まり・Adobe の色の印）のほかは、すべて付帯情報とみなす
    const needed = m === 0xe0 || m === 0xee || (m === 0xe2 && head.startsWith('ICC_PROFILE'));
    if (((m >= 0xe0 && m <= 0xef) || m === 0xfe) && !needed) out.extras.push(`${m.toString(16)}:${head.replace(/[^\x20-\x7e].*$/s, '')}`);
  }
  if (!out.width) throw new Error('大きさが読めない');
  return out;
}

const MAX_SIDE = 1200;
/** 園主が選んだ写真（公開のリポジトリに置く）の決まり：付帯情報なし・長い辺 1200px 以下 */
export function selectedPhotoProblems(buf) {
  const info = jpegInfo(buf);
  const bad = info.extras.map((x) => `付帯情報 ${x}`);
  if (info.hasLocation) bad.push('位置情報');
  if (Math.max(info.width, info.height) > MAX_SIDE) bad.push(`長い辺 ${Math.max(info.width, info.height)}px`);
  return bad;
}
