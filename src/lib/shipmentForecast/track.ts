// 出荷予報から、商品ページ・公式LINE・問い合わせへ進んだ回数を数える（GA4 の forecast_action）。
// リンクに印を付ける側（trackAttrs）と、押されたときに印を読んで送る側（countForecastClicks）。
// 設計: farm-eolica-docs/03_system/official_website/shipment_log_brushup_design.md §7.2

/** month は 2026-12 の形。いまの花＝今月、月ごとのリンク＝その月、いちばん下＝空 */
export function trackAttrs(to: 'product' | 'line' | 'contact', at: 'now' | 'month' | 'footer', month = '') {
  return { 'data-track-to': to, 'data-track-at': at, 'data-track-month': month };
}

/**
 * GA4 の順番待ちの列に入れる。window.gtag は使わない：Layout.astro の gtag は組み立てると関数の中に包まれ、外から見えないため。
 * 計測の道具が読み込めないときは、列にたまるだけでリンクは動く。GA4 は配列でなく arguments の形だけを命令として読む
 */
function gtag(..._command: unknown[]): void {
  const w = window as unknown as { dataLayer?: unknown[] };
  (w.dataLayer ??= []).push(arguments);
}

export function countForecastClicks(): void {
  document.addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest<HTMLElement>('a[data-track-to]') : null;
    if (!link) return;
    const { trackTo, trackAt, trackMonth } = link.dataset;
    gtag('event', 'forecast_action', { destination: trackTo, placement: trackAt, month: trackMonth });
  });
}
