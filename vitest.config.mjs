// テストの設定。3つの層に分ける（2026-11-25）。
//  candle     : キャンドル掲載の純関数。速い
//  candle-ui  : 問い合わせ画面の部品を jsdom で動かす（段3）。速い
//  scripts    : 出荷予報の書き出し部品（段1）。速い
//  page       : 出荷予報の画面の部品（段2）。速い（Astro の Container API）
//  page-build : 本物のビルドを回す層（段2）。遅い・重い。`npm run test:build` で単独に流す
//  en-build   : 英語版の本物のビルド（groupOrder 1）
//  candle-build : キャンドルの詳しいページの本物のビルド（段4・groupOrder 2。英語版の後）。遅い・重い
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'scripts',
          include: ['tests/shipment_forecast/**/*.test.mjs'],
          environment: 'node',
        },
      },
      // candle : キャンドル掲載の純関数（番号の検査・並び・絞り込み・値段）。速い（2026-12-10）
      {
        test: {
          name: 'candle',
          include: ['tests/candle/**/*.test.mjs'],
          environment: 'node',
        },
      },
      // candle-ui : 問い合わせ画面（ContactForm）を jsdom で動かし、送る通信の中身を見る（2026-12-10）
      {
        test: {
          name: 'candle-ui',
          include: ['tests/candle-ui/**/*.test.mjs'],
          environment: 'jsdom',
          environmentOptions: { jsdom: { url: 'http://localhost/contact' } },
          setupFiles: ['tests/candle-ui/setup.mjs'],
        },
      },
      {
        test: {
          name: 'page',
          include: ['tests/shipment_forecast_page/**/*.test.mjs'],
          exclude: ['tests/shipment_forecast_page/build.test.mjs', '**/node_modules/**'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'page-build',
          include: ['tests/shipment_forecast_page/build.test.mjs'],
          environment: 'node',
          fileParallelism: false,
          testTimeout: 600000,
          hookTimeout: 600000,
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
      // candle-build : キャンドルの詳しいページ（段4・2026-12-12）。作業用コピーで本物のビルドを5回回し、出来上がりを開いて数える。
      //                groupOrder 2 で英語版の後に回し、ビルドを同時に走らせない。遅い・重い
      {
        test: {
          name: 'candle-build',
          include: ['tests/candle-build/**/*.test.mjs'],
          environment: 'node',
          fileParallelism: false,
          testTimeout: 900000,
          hookTimeout: 900000,
          sequence: { groupOrder: 2 },
        },
      },
    ],
  },
});
