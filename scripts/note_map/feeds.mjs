// 配信（RSS）を取る既定の実装。通信の例外・時間切れは投げる（呼ぶ側が「取れない」と扱う）。中身は読まずに返すだけ
import { FETCH_TIMEOUT_MS } from './config.mjs';

export async function fetchFeed(url, { fetchImpl = globalThis.fetch, timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctl.signal, headers: { 'User-Agent': 'farm-eolica-note-map-sync' } });
    const text = await res.text();
    return { status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}
