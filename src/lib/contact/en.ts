// 英語お問い合わせフォームの純粋な部分（段3-B）。画面（ContactFormEn.tsx）から使う。
// 受け口（apps_script/contact_form.gs）の INQUIRY_TYPE_MAP・LIMITS・EMAIL_PATTERN と揃えてある。
export type EnInquiryType = { value: string; label: string };

/** 英語フォームが送る種類。値は受け口の INQUIRY_TYPE_MAP に同じ文字列がある */
export const EN_INQUIRY_TYPES: EnInquiryType[] = [
  { value: 'visit', label: 'Farm visit' },
  { value: 'media-research', label: 'Press, research or site visit' },
  { value: 'purchase-domestic', label: 'Buying flowers (delivery within Japan only)' },
  { value: 'other', label: 'Other' },
];

/** 画面に出す文言の一覧（すべて英語） */
export const EN_TEXT = {
  labels: {
    name: 'Name',
    email: 'Email address',
    inquiryType: 'Type of inquiry',
    message: 'Message',
  },
  placeholders: {
    name: 'Jane Doe',
    email: 'example@mail.com',
    inquiryTypeChoose: 'Please choose',
    message: 'Please write your inquiry here',
  },
  errors: {
    name: 'Please enter your name.',
    nameTooLong: 'Please keep your name within 100 characters.',
    email: 'Please enter your email address.',
    emailInvalid: 'Please enter a valid email address.',
    inquiryType: 'Please choose a type of inquiry.',
    message: 'Please enter your message.',
    messageTooLong: 'Please keep your message within 5,000 characters.',
  },
  status: {
    submitting: 'Sending…',
    submit: 'Send',
    successTitle: 'We have received your inquiry',
    successBody: 'We will check your message and get back to you.',
    again: 'Send another inquiry',
    failed: 'We could not send your message. Please wait a moment and try again.',
  },
  replyNotice: {
    first:
      'After you send this form, you will receive an automatic reply by email. We will then reply from farmeolica@gmail.com within a few days.',
    second:
      'If you do not hear from us after a few days, the reply may have gone to your spam folder. Please check it, or send us a direct message on Instagram.',
    domesticOnly: 'We deliver flowers within Japan only.',
  },
} as const;

// 受け口の LIMITS と同じ値
export const EN_LIMITS = { NAME_MAX: 100, EMAIL_MAX: 254, MESSAGE_MAX: 5000 } as const;
// 受け口の EMAIL_PATTERN と同じ形
const EMAIL_PATTERN = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/;

export type EnContactInput = {
  name: string;
  email: string;
  inquiryType: string;
  message: string;
  honeypot?: string;
};

export type EnFieldErrors = Partial<Record<'name' | 'email' | 'inquiryType' | 'message', string>>;

/** 入力を確かめ、受け口が弾く入力は送らない。誤りの知らせ（英語）を欄ごとに返す */
export function validateEnContact(input: EnContactInput): EnFieldErrors {
  const e: EnFieldErrors = {};
  const name = input.name.trim();
  const email = input.email.trim();
  if (!name) e.name = EN_TEXT.errors.name;
  else if (name.length > EN_LIMITS.NAME_MAX) e.name = EN_TEXT.errors.nameTooLong;
  if (!email) e.email = EN_TEXT.errors.email;
  else if (email.length > EN_LIMITS.EMAIL_MAX || !EMAIL_PATTERN.test(email)) e.email = EN_TEXT.errors.emailInvalid;
  if (!EN_INQUIRY_TYPES.some((t) => t.value === input.inquiryType)) e.inquiryType = EN_TEXT.errors.inquiryType;
  const message = input.message.trim();
  if (!message) e.message = EN_TEXT.errors.message;
  else if (input.message.length > EN_LIMITS.MESSAGE_MAX) e.message = EN_TEXT.errors.messageTooLong;
  return e;
}

/** 受け口へ送る中身。見積もり・希望商品・希望日は出さない（入力に紛れていても無視） */
export function buildEnContactPayload(input: EnContactInput): Record<string, string> {
  return {
    name: input.name.trim(),
    email: input.email.trim(),
    inquiryType: input.inquiryType,
    message: input.message.trim(),
    _honeypot: input.honeypot ?? '',
    lang: 'en',
  };
}
