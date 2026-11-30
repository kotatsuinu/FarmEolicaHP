// 英語お問い合わせフォームの純粋な部分（段3-B）。いまは中身が空の入れ物（テストが先・実装は後半）。
export type EnInquiryType = { value: string; label: string };

export const EN_INQUIRY_TYPES: EnInquiryType[] = [];

export const EN_TEXT: Record<string, unknown> = {};

export type EnContactInput = {
  name: string;
  email: string;
  inquiryType: string;
  message: string;
  honeypot?: string;
};

export function buildEnContactPayload(_input: EnContactInput): Record<string, string> {
  throw new Error('not implemented');
}
