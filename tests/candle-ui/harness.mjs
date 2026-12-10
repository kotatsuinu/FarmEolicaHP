// 画面の層の道具。問い合わせ画面（ContactForm）を jsdom で動かし、送る通信を偽物に差し替えて「送った中身そのもの」を取り出す。
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { vi } from 'vitest';
import ContactForm from '../../src/components/ContactForm.tsx';

export const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

/** 住所の ? 以降を差し替える（実物の部品は window.location.search を直接読む） */
export function setSearch(search) {
  window.history.pushState({}, '', '/contact' + (search || ''));
}

export function installFetch(impl) {
  const fn = vi.fn(impl ?? (async () => ({})));
  globalThis.fetch = fn;
  window.fetch = fn;
  return fn;
}

export function change(el, value) {
  fireEvent.change(el, { target: { value } });
}

/** 部品を出して、効果が済むまで待つ */
export async function mount(search = '', props = {}) {
  setSearch(search);
  const fetchMock = installFetch(props.__fetch);
  const view = render(React.createElement(ContactForm, props));
  await flush();
  const $ = (sel) => view.container.querySelector(sel);
  return { view, $, fetchMock, container: view.container };
}

/** 入力して送る。prefecture は「地域を選ぶ欄があるとき」だけ使う */
export async function fillAndSubmit(m, sc, { prefecture } = {}) {
  const { $ } = m;
  if (sc.type) change($('#contact-type'), sc.type);
  change($('#contact-name'), sc.name);
  change($('#contact-email'), sc.email);
  if (sc.productInfo !== undefined) change($('#productInfo'), sc.productInfo);
  if (sc.desiredDate !== undefined) change($('#desiredDate'), sc.desiredDate);
  if (sc.message !== undefined) change($('#contact-message'), sc.message);
  if (sc.honeypot) change($('input[name="_honeypot"]'), sc.honeypot);
  if (prefecture) {
    const sel = $('#contact-prefecture');
    if (!sel) throw new Error('地域の欄が出ていません（#contact-prefecture）');
    change(sel, prefecture);
  }
  await act(async () => {
    fireEvent.submit($('form'));
  });
  await flush();
}

/** 送った通信の中身（URLSearchParams の文字列）。送っていなければ null */
export function sentBody(fetchMock, n = 0) {
  const call = fetchMock.mock.calls[n];
  return call ? call[1].body.toString() : null;
}

export { cleanup };
