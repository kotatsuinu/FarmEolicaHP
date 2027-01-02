// テストの設定。3つの層に分ける（2026-11-25）。
//  scripts    : 出荷予報の書き出し部品（段1）。速い
//  page       : 出荷予報の画面の部品（段2）。速い（Astro の Container API）
//  note_map   : 知識の木の名簿の検査・組み立て・本番への入れ方（段1〜3）。段3 は一時フォルダの本物の git を使うので少し遅い
//  page-build : 本物のビルドを回す層（段2）。遅い・重い。`npm run test:build` で単独に流す
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'scripts',
          include: ['tests/shipment_forecast/**/*.test.mjs'],
          environment: 'node',
          testTimeout: 30000, // 知識の木の git の試しと同時に流れると、78入力を回す GK1 が既定の5秒を超えることがある（2026-12-18）
        },
      },
      {
        test: {
          name: 'page',
          include: ['tests/shipment_forecast_page/**/*.test.mjs'],
          exclude: ['tests/shipment_forecast_page/{build,site_build}.test.mjs', '**/node_modules/**'],
          environment: 'node',
        },
      },
      // note_map : 知識の木の名簿の検査・組み立て・本番への入れ方（外へ出ない。段3 は一時フォルダの本物の git）
      {
        test: {
          name: 'note_map',
          include: ['tests/note_map/**/*.test.mjs'],
          environment: 'node',
          testTimeout: 60000, // 段2 の「止まる入力の一覧」（49入力）は、git の試しと同時に流れると既定の5秒を超えることがある（2026-12-18）
        },
      },
      // site-images : 参照先の無い写真の見張り（2026-12-14）。本物のビルドを1回回して全ページの写真の参照先を数える。遅い・重い。
      //               `npm run test:build` に入れ、groupOrder -1 で最初に回す（同じフォルダで同時に組み立てると .astro を取り合って落ちる。page-build が通信の時間切れで終わると後の層は流れないため先頭に置く）
      {
        test: {
          name: 'site-images',
          include: ['tests/site_images/**/*.test.mjs'],
          environment: 'node',
          fileParallelism: false,
          testTimeout: 600000,
          hookTimeout: 600000,
          sequence: { groupOrder: -1 },
        },
      },
      {
        test: {
          name: 'page-build',
          include: ['tests/shipment_forecast_page/{build,site_build}.test.mjs'],
          environment: 'node',
          fileParallelism: false,
          testTimeout: 600000,
          hookTimeout: 600000,
        },
      },
      // note-map-build : 知識の木（2026-12-24）。サイトの写しを一時フォルダに作り、名簿あり・なし・壊れた名簿で本物のビルドを回す。遅い・重い。
      //            本体のフォルダでは組み立てないが、メモリのため groupOrder で最後に回す
      {
        test: {
          name: 'note-map-build',
          include: ['tests/note_map_build/**/*.test.mjs'],
          environment: 'node',
          fileParallelism: false,
          testTimeout: 600000,
          hookTimeout: 600000,
          sequence: { groupOrder: 2 },
        },
      },
      // en-build : 英語版（2026-11-27）。本物のビルドを1回回して日本語ページを段0の写しと突き合わせる。遅い・重い。
      //            page-build と同じ `npm run test:build` で流す。groupOrder で page-build の後に回し、2つのビルドを同時に走らせない
      {
        test: {
          name: 'en-build',
          include: ['tests/english_version/**/*.test.mjs'],
          environment: 'node',
          fileParallelism: false,
          testTimeout: 600000,
          hookTimeout: 600000,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
