import React, { useState } from 'react';
// 送り先は英語ページから props で受け取る（site.ts をここで読み込むと、日本語フォームと共通の部品として切り出され、
// 日本語のお問い合わせページの JS の束まで作り替わるため。2026-12-01 段3 の T-4 で実測）
import {
  EN_INQUIRY_TYPES,
  EN_TEXT,
  buildEnContactPayload,
  validateEnContact,
  type EnFieldErrors,
} from '../lib/contact/en';

// 英語版のお問い合わせフォーム。日本語の ContactForm.tsx には手を入れず別ファイルにしてある。
// 見積もりの引き継ぎ・希望商品・希望日は無い（URL の ?product= なども読まない）。
type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

const initialFormData = { name: '', email: '', inquiryType: '', message: '', honeypot: '' };

export default function ContactFormEn({ endpoint }: { endpoint: string }) {
  const [formData, setFormData] = useState(initialFormData);
  const [status, setStatus] = useState<FormStatus>('idle');
  const [errors, setErrors] = useState<EnFieldErrors>({});

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name as keyof EnFieldErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Honeypot: bot fills hidden field -> silently "succeed"
    if (formData.honeypot) {
      setStatus('success');
      return;
    }

    const found = validateEnContact(formData);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setStatus('submitting');

    try {
      await fetch(endpoint, {
        method: 'POST',
        mode: 'no-cors',
        body: new URLSearchParams(buildEnContactPayload(formData)),
      });

      // no-cors: response is opaque, treat as success if no network error
      setStatus('success');
      const sentType = formData.inquiryType;
      setFormData(initialFormData);

      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'contact_form_submit', {
          inquiry_type: sentType,
          lang: 'en',
        });
      }
    } catch {
      setStatus('error');
    }
  };

  const handleReset = () => {
    setStatus('idle');
    setFormData(initialFormData);
    setErrors({});
  };

  if (status === 'success') {
    return (
      <div>
        <div className="bg-eolica-green/10 border border-eolica-green/30 p-6 text-center">
          <svg
            className="w-12 h-12 mx-auto mb-4 text-eolica-green"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
          </svg>
          <h3 className="font-serif text-xl text-wet-soil mb-2">{EN_TEXT.status.successTitle}</h3>
          <p className="text-warm-gray-600 text-sm font-serif mb-6">{EN_TEXT.status.successBody}</p>
          <button
            onClick={handleReset}
            className="inline-block px-8 py-3 text-sm font-serif border border-old-copper rounded text-old-copper hover:bg-old-copper hover:text-white transition-colors duration-300"
          >
            {EN_TEXT.status.again}
          </button>
        </div>
      </div>
    );
  }

  const inputClass =
    'w-full bg-white border px-4 py-3 rounded-none font-serif text-base text-dark-slate focus:outline-none focus:border-eolica-green transition-colors';
  const labelClass = 'block font-serif text-sm text-[#33291F] mb-2';
  const errorClass = 'text-xs text-red-600 mt-1 font-serif';

  return (
    <div>
      {status === 'error' && (
        <div className="bg-red-50 border border-red-200 p-4 mb-6">
          <p className="text-sm text-red-700 font-serif">{EN_TEXT.status.failed}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="space-y-1">
            <label htmlFor="contact-name" className={labelClass}>
              {EN_TEXT.labels.name} <span className="text-old-copper">*</span>
            </label>
            <input
              id="contact-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder={EN_TEXT.placeholders.name}
              className={`${inputClass} ${errors.name ? 'border-red-400' : 'border-warm-gray-200'}`}
            />
            {errors.name && <p className={errorClass}>{errors.name}</p>}
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-email" className={labelClass}>
              {EN_TEXT.labels.email} <span className="text-old-copper">*</span>
            </label>
            <input
              id="contact-email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder={EN_TEXT.placeholders.email}
              className={`${inputClass} ${errors.email ? 'border-red-400' : 'border-warm-gray-200'}`}
            />
            {errors.email && <p className={errorClass}>{errors.email}</p>}
          </div>
        </div>

        <div className="space-y-1 mb-6">
          <label htmlFor="contact-type" className={labelClass}>
            {EN_TEXT.labels.inquiryType} <span className="text-old-copper">*</span>
          </label>
          <div className="relative">
            <select
              id="contact-type"
              name="inquiryType"
              value={formData.inquiryType}
              onChange={handleChange}
              className={`${inputClass} appearance-none pr-8 cursor-pointer ${errors.inquiryType ? 'border-red-400' : 'border-warm-gray-200'}`}
            >
              <option value="">{EN_TEXT.placeholders.inquiryTypeChoose}</option>
              {EN_INQUIRY_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-warm-gray-500">
              <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
              </svg>
            </div>
          </div>
          {errors.inquiryType && <p className={errorClass}>{errors.inquiryType}</p>}
        </div>

        <div className="space-y-1 mb-8">
          <label htmlFor="contact-message" className={labelClass}>
            {EN_TEXT.labels.message} <span className="text-old-copper">*</span>
          </label>
          <textarea
            id="contact-message"
            name="message"
            value={formData.message}
            onChange={handleChange}
            rows={5}
            placeholder={EN_TEXT.placeholders.message}
            className={`${inputClass} resize-y min-h-[120px] ${errors.message ? 'border-red-400' : 'border-warm-gray-200'}`}
          />
          {errors.message && <p className={errorClass}>{errors.message}</p>}
        </div>

        {/* Honeypot (hidden from humans, bots fill it) */}
        <div className="absolute opacity-0 h-0 w-0 overflow-hidden" aria-hidden="true">
          <input
            type="text"
            name="honeypot"
            value={formData.honeypot}
            onChange={handleChange}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        <div className="bg-warm-gray-50 border border-warm-gray-200 p-4 mb-6 text-sm font-serif text-warm-gray-600 leading-relaxed">
          <p className="mb-2">{EN_TEXT.replyNotice.first}</p>
          <p className="mb-2">{EN_TEXT.replyNotice.second}</p>
          <p>{EN_TEXT.replyNotice.domesticOnly}</p>
        </div>

        <div>
          <button
            type="submit"
            disabled={status === 'submitting'}
            className={`inline-block w-full sm:w-auto px-12 py-3 text-base font-serif rounded bg-eolica-green text-white transition-opacity duration-300 ${
              status === 'submitting' ? 'opacity-70 cursor-not-allowed' : 'hover:opacity-90'
            }`}
          >
            {status === 'submitting' ? (
              <span className="flex items-center gap-2">
                <svg
                  className="animate-spin h-4 w-4"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                {EN_TEXT.status.submitting}
              </span>
            ) : (
              EN_TEXT.status.submit
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
