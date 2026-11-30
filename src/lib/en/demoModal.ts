/**
 * 英語のデモの窓（DemoModalEn.tsx）の文言。単体テストで一覧を見られるよう、部品の外に出してある。
 * デモの中身は日本語なので、その旨を注意書きに入れる。
 */
export const DEMO_MODAL_EN = {
  /** 押したボタンに題が無いときの題 */
  defaultTitle: 'Demo',
  label: 'Demo',
  openInNewTab: 'Open in a new tab',
  closeAria: 'Close demo',
  loading: 'Loading',
  notice: 'This demo runs on sample data and is not connected to real data. The demo itself is in Japanese.',
  iframeTitle: (title: string): string => `${title} demo`,
};
