import React, { useState, useEffect, useMemo } from 'react';
import { SITE_CONFIG } from '../config/site';
import { PREFECTURES } from '../data/shipping';
import {
  PURPOSES,
  buildCandleMessage,
  isMessageTooLong,
  makeWish,
  parseCandleParam,
  summarizeProductInfo,
  type CandleCandidate,
} from '../lib/contact/candle';
import { formatYen as formatCandleYen } from '../lib/candle/price';

type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

interface FormData {
  name: string;
  email: string;
  inquiryType: string;
  message: string;
  productInfo: string;
  desiredDate: string;
  prefecture: string; // お住まいの地域（商品購入・見積もりで必須）
  purpose: string; // ご用途（気になる物の箱があるとき必須）
  _honeypot: string;
}

type ErrorKey = keyof FormData | 'candle';

// 地域を必須にする種別（設計書5章）
const PREFECTURE_REQUIRED_TYPES = ['purchase', 'estimate'];

// 「購入のお申し込みではありません」の表記（設計書5章のそのまま。表示だけで送る内容には入れない）
const NOT_AN_ORDER_NOTICE =
  'このお問い合わせは、購入のお申し込みではありません。在庫があるか、送料を含めたお見積もりの金額、そのほか必要なことを確かめたうえで、メールでやり取りをさせていただきます。送信後に farmeolica@gmail.com からメールが届きますので、受け取れるよう設定をご確認ください。';

const UNAVAILABLE_TEXT = 'この物は現在選べません';

const initialFormData: FormData = {
  name: '',
  email: '',
  inquiryType: '',
  message: '',
  productInfo: '',
  desiredDate: '',
  prefecture: '',
  purpose: '',
  _honeypot: '',
};

// 商品ページの見積もり計算機から引き継ぐ情報（読み取り専用）
// フィールド名は contact_form.gs の FIELD_LABEL_MAP と揃えてあるため、
// そのままサブミット時のキーとして使用する
interface EstimateInfo {
  productUrl?: string;
  boxSize?: string;
  quantity?: string;
  unitPrice?: string;
  shippingMode?: string;
  prefecture?: string;
  coolOption?: string;
  productSubtotal?: number;
  shippingFee?: number;
  coolFee?: number;
  totalEstimate?: number;
}

const formatYen = (n: number) => `${n.toLocaleString()}円`;

interface ContactFormProps {
  /** 気になる物の候補一覧（contact.astro がビルドで作る）。無ければ箱は出せない */
  candles?: CandleCandidate[];
}

export default function ContactForm({ candles = [] }: ContactFormProps) {
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [estimateInfo, setEstimateInfo] = useState<EstimateInfo | null>(null);
  const [status, setStatus] = useState<FormStatus>('idle');
  const [errors, setErrors] = useState<Partial<Record<ErrorKey, string>>>({});
  const [boxNos, setBoxNos] = useState<string[]>([]); // 気になる物の箱（住所の ?candle= から）
  const [wishNos, setWishNos] = useState<string[]>([]); // 「気になる」の保持（箱に足せる候補）

  // 「気になる」の保持。保存が使えない環境でも、そのページの間は動く
  const wish = useMemo(() => {
    let storage: Storage | null = null;
    try {
      storage = typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      storage = null;
    }
    return makeWish(storage);
  }, []);

  // 箱の1件ずつ（候補に無い番号は「選べない」として残す＝黙って落とさない）
  const boxRows = boxNos.map((no) => {
    const c = candles.find((x) => x.no === no);
    return c ? { ...c, missing: false } : { no, title: '', yen: 0, selectable: false, missing: true };
  });
  const hasBox = boxRows.length > 0;
  const needsPrefecture = PREFECTURE_REQUIRED_TYPES.includes(formData.inquiryType);
  const addableWish = wishNos.filter((no) => !boxNos.includes(no) && candles.some((c) => c.no === no && c.selectable));

  const inquiryTypes = SITE_CONFIG.contactForm.inquiryTypes;

  // URLパラメータから見積もり情報を取り込む（見積もり計算機からの遷移）
  // - 商品名は productInfo（編集可能）にプリフィル
  // - 価格内訳・箱サイズ等は estimateInfo（読み取り専用表示 + 隠しフィールドとしてサブミット）
  // - メッセージ欄は顧客の自由入力用としてプレースホルダのみ表示
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const product = params.get('product');
    const productType = params.get('type');

    const candleNos = parseCandleParam(window.location.search);
    if (candleNos.length > 0) setBoxNos(candleNos);
    setWishNos(wish.list());

    if (!product && !productType) return;

    const num = (key: string) => {
      const v = params.get(key);
      if (!v) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const str = (key: string) => params.get(key) || undefined;

    const info: EstimateInfo = {
      productUrl: str('productUrl'),
      boxSize: str('boxSize'),
      quantity: str('quantity'),
      unitPrice: str('unitPrice'),
      shippingMode: str('shippingMode'),
      prefecture: str('prefecture'),
      coolOption: str('coolOption'),
      productSubtotal: num('productSubtotal'),
      shippingFee: num('shippingFee'),
      coolFee: num('coolFee'),
      totalEstimate: num('totalEstimate'),
    };
    const hasAnyInfo = Object.values(info).some((v) => v !== undefined && v !== '');

    setFormData((prev) => ({
      ...prev,
      inquiryType:
        productType === 'estimate' ? 'estimate' : productType === 'purchase' ? 'purchase' : prev.inquiryType,
      productInfo: product || prev.productInfo,
      // 見積もり計算機から来たときは、渡された地域をそのまま選んでおく（二重に聞かない）
      prefecture: info.prefecture && PREFECTURES.includes(info.prefecture) ? info.prefecture : prev.prefecture,
    }));
    if (hasAnyInfo) setEstimateInfo(info);
  }, []);

  // 送る本文。箱があるときは箱に出ている物から組み立てる（画面の一覧＝送る一覧）。組み立てられなければ理由を返す
  const composeMessage = (): { message: string; problem?: string } => {
    if (!hasBox) return { message: formData.message.trim() };
    try {
      const message = buildCandleMessage({
        items: boxRows,
        purpose: formData.purpose,
        prefecture: needsPrefecture ? formData.prefecture : '',
        desiredDate: formData.desiredDate,
        request: formData.message,
      });
      return { message };
    } catch (e) {
      return { message: '', problem: e instanceof Error ? e.message : String(e) };
    }
  };

  const validate = (): boolean => {
    const newErrors: Partial<Record<ErrorKey, string>> = {};

    if (!formData.name.trim()) {
      newErrors.name = 'お名前を入力してください';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'メールアドレスを入力してください';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      newErrors.email = '正しいメールアドレスを入力してください';
    }

    if (!formData.inquiryType) {
      newErrors.inquiryType = 'お問い合わせ種別を選択してください';
    }

    if (!hasBox && !formData.message.trim()) {
      newErrors.message = 'メッセージを入力してください';
    }

    if (needsPrefecture && !formData.prefecture) {
      newErrors.prefecture = 'お住まいの地域を選んでください（送料の計算に必要です）';
    }

    if (hasBox) {
      if (!formData.purpose) newErrors.purpose = 'ご用途を選んでください';
      if (boxRows.some((r) => !r.selectable)) {
        newErrors.candle = `${UNAVAILABLE_TEXT}。箱の「外す」で外してから送ってください`;
      } else if (formData.purpose) {
        const composed = composeMessage();
        if (composed.problem) newErrors.candle = `気になる物の一覧を作れませんでした（${composed.problem}）`;
      }
    }

    // 受け口は本文5,000字を超えると黙って受け付けない（送りっぱなしなので画面は成功に見える）。送る前に止める
    if (!newErrors.message && !newErrors.candle && !newErrors.purpose) {
      const composed = composeMessage();
      if (!composed.problem && isMessageTooLong(composed.message)) {
        newErrors.message = `文章が長すぎて送れません（${composed.message.length}字。5,000字までです）。内容を短くしてください`;
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name as ErrorKey]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Honeypot: bot fills hidden field -> silently "succeed"
    if (formData._honeypot) {
      setStatus('success');
      return;
    }

    if (!validate()) return;

    setStatus('submitting');

    try {
      const submitParams: Record<string, string> = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        inquiryType: formData.inquiryType,
        message: composeMessage().message,
      };

      // 気になる物の箱があるときは、番号の要約（500字以内）と届けてほしい日を追加欄にも送る（全文は本文に入っている）
      if (hasBox) {
        submitParams.productInfo = summarizeProductInfo(boxRows.map((r) => r.no));
        if (formData.desiredDate) submitParams.desiredDate = formData.desiredDate;
      }

      if (formData.inquiryType === 'estimate') {
        if (!hasBox) {
          if (formData.productInfo.trim()) submitParams.productInfo = formData.productInfo.trim();
          if (formData.desiredDate) submitParams.desiredDate = formData.desiredDate;
        }

        // 見積もり計算機から引き継いだ価格内訳をフィールド化して送信
        // → GAS 側 (contact_form.gs) で FIELD_LABEL_MAP により日本語ラベル化される
        if (estimateInfo) {
          if (estimateInfo.productUrl) submitParams.productUrl = estimateInfo.productUrl;
          if (estimateInfo.quantity) submitParams.quantity = estimateInfo.quantity;
          if (estimateInfo.unitPrice) submitParams.unitPrice = estimateInfo.unitPrice;
          if (estimateInfo.boxSize) submitParams.boxSize = estimateInfo.boxSize;
          if (estimateInfo.prefecture) submitParams.prefecture = formData.prefecture || estimateInfo.prefecture;
          if (estimateInfo.shippingMode) submitParams.shippingMode = estimateInfo.shippingMode;
          if (estimateInfo.coolOption) submitParams.coolOption = estimateInfo.coolOption;
          if (estimateInfo.productSubtotal !== undefined) {
            submitParams.productSubtotal = formatYen(estimateInfo.productSubtotal);
          }
          if (estimateInfo.shippingFee !== undefined) {
            submitParams.shippingFee = formatYen(estimateInfo.shippingFee);
          }
          if (estimateInfo.coolFee !== undefined) {
            submitParams.coolFee = formatYen(estimateInfo.coolFee);
          }
          if (estimateInfo.totalEstimate !== undefined) {
            submitParams.totalEstimate = `${formatYen(estimateInfo.totalEstimate)}（税込・送料込）`;
          }
        }
      }

      // 地域が必須の種別では、地域を追加欄（お届け先）に送る（計算機から渡された分は上で入っている）
      if (needsPrefecture && submitParams.prefecture === undefined && formData.prefecture) {
        submitParams.prefecture = formData.prefecture;
      }

      await fetch(SITE_CONFIG.contactForm.endpoint, {
        method: 'POST',
        mode: 'no-cors',
        body: new URLSearchParams(submitParams),
      });

      // no-cors: response is opaque, treat as success if no network error
      setStatus('success');
      setFormData(initialFormData);

      // 送れたので「気になる」を空にする。消せなくても送れた事実は隠さない
      try {
        wish.clear();
      } catch {
        /* 保存が使えない環境。成功の表示はそのまま */
      }
      setBoxNos([]);
      setWishNos([]);

      // GA4: contact form submit event
      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'contact_form_submit', {
          inquiry_type: formData.inquiryType,
        });
      }
    } catch {
      setStatus('error');
    }
  };

  const handleReset = () => {
    setStatus('idle');
    setFormData(initialFormData);
    setEstimateInfo(null);
    setErrors({});
    setBoxNos([]);
  };

  // Success state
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
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M5 13l4 4L19 7"
            />
          </svg>
          <h3 className="font-serif text-xl text-wet-soil mb-2">
            お問い合わせを受け付けました
          </h3>
          <p className="text-warm-gray-600 text-sm font-serif mb-6">
            内容を確認の上、折り返しご連絡いたします。
          </p>
          <button
            onClick={handleReset}
            className="inline-block px-8 py-3 text-sm font-serif border border-old-copper rounded text-old-copper hover:bg-old-copper hover:text-white transition-colors duration-300"
          >
            続けて問い合わせる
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
      {/* Error banner */}
      {status === 'error' && (
        <div className="bg-red-50 border border-red-200 p-4 mb-6">
          <p className="text-sm text-red-700 font-serif">
            送信に失敗しました。時間をおいて再度お試しください。
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {/* Name */}
          <div className="space-y-1">
            <label htmlFor="contact-name" className={labelClass}>
              お名前 <span className="text-old-copper">*</span>
            </label>
            <input
              id="contact-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="山田 太郎"
              className={`${inputClass} ${errors.name ? 'border-red-400' : 'border-warm-gray-200'}`}
            />
            {errors.name && <p className={errorClass}>{errors.name}</p>}
          </div>

          {/* Email */}
          <div className="space-y-1">
            <label htmlFor="contact-email" className={labelClass}>
              メールアドレス <span className="text-old-copper">*</span>
            </label>
            <input
              id="contact-email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="example@mail.com"
              className={`${inputClass} ${errors.email ? 'border-red-400' : 'border-warm-gray-200'}`}
            />
            {errors.email && <p className={errorClass}>{errors.email}</p>}
          </div>
        </div>

        {/* Inquiry Type */}
        <div className="space-y-1 mb-6">
          <label htmlFor="contact-type" className={labelClass}>
            お問い合わせ種別 <span className="text-old-copper">*</span>
          </label>
          <div className="relative">
            <select
              id="contact-type"
              name="inquiryType"
              value={formData.inquiryType}
              onChange={handleChange}
              className={`${inputClass} appearance-none pr-8 cursor-pointer ${errors.inquiryType ? 'border-red-400' : 'border-warm-gray-200'}`}
            >
              <option value="">選択してください</option>
              {inquiryTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-warm-gray-500">
              <svg
                className="fill-current h-4 w-4"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
              >
                <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
              </svg>
            </div>
          </div>
          {errors.inquiryType && <p className={errorClass}>{errors.inquiryType}</p>}
        </div>

        {/* 気になる物の箱（キャンドルのページから ?candle= で来たとき） */}
        {hasBox && (
          <div data-candle-box className="mb-6 bg-warm-gray-50 border border-warm-gray-200 p-5">
            <h3 data-candle-box-heading className="font-serif text-base text-wet-soil mb-3">
              気になる物 {boxRows.length}点
            </h3>
            <ul className="space-y-2">
              {boxRows.map((r) => (
                <li
                  key={r.no}
                  data-candle-item={r.no}
                  data-candle-unavailable={r.selectable ? undefined : 'true'}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm font-serif text-warm-gray-700"
                >
                  <span>
                    {r.title && <span className="mr-2">{r.title}</span>}
                    <span className="font-mono text-xs mr-2">{r.no}</span>
                    {!r.missing && <span>{formatCandleYen(r.yen)}</span>}
                    {!r.selectable && <span className="ml-3 text-red-600">{UNAVAILABLE_TEXT}</span>}
                  </span>
                  <button
                    type="button"
                    data-candle-remove={r.no}
                    onClick={() => setBoxNos((prev) => prev.filter((n) => n !== r.no))}
                    className="text-xs underline text-old-copper"
                  >
                    外す
                  </button>
                </li>
              ))}
            </ul>
            {addableWish.length > 0 && (
              <div className="mt-4 pt-3 border-t border-warm-gray-200">
                <p className="text-xs text-warm-gray-500 mb-2">ほかに気になっている物を足せます</p>
                <ul className="space-y-1">
                  {addableWish.map((no) => {
                    const c = candles.find((x) => x.no === no);
                    return (
                      <li key={no}>
                        <button
                          type="button"
                          data-candle-add={no}
                          onClick={() => setBoxNos((prev) => (prev.includes(no) ? prev : [...prev, no]))}
                          className="text-sm font-serif underline text-old-copper"
                        >
                          {c?.title} {no} を足す
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {errors.candle && (
              <p data-error="candle" className={errorClass}>
                {errors.candle}
              </p>
            )}
          </div>
        )}

        {/* ご用途（気になる物の箱があるとき） */}
        {hasBox && (
          <div className="space-y-1 mb-6">
            <label htmlFor="contact-purpose" className={labelClass}>
              ご用途 <span className="text-old-copper">*</span>
            </label>
            <select
              id="contact-purpose"
              name="purpose"
              value={formData.purpose}
              onChange={handleChange}
              className={`${inputClass} cursor-pointer ${errors.purpose ? 'border-red-400' : 'border-warm-gray-200'}`}
            >
              <option value="">選択してください</option>
              {PURPOSES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            {errors.purpose && (
              <p data-error="purpose" className={errorClass}>
                {errors.purpose}
              </p>
            )}
          </div>
        )}

        {/* お住まいの地域（商品購入・見積もり・大容量で必須。送料の計算に使う） */}
        {needsPrefecture && (
          <div className="space-y-1 mb-6">
            <label htmlFor="contact-prefecture" className={labelClass}>
              お住まいの地域（都道府県） <span className="text-old-copper">*</span>
            </label>
            <select
              id="contact-prefecture"
              name="prefecture"
              value={formData.prefecture}
              onChange={handleChange}
              className={`${inputClass} cursor-pointer ${errors.prefecture ? 'border-red-400' : 'border-warm-gray-200'}`}
            >
              <option value="">選択してください</option>
              {PREFECTURES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <p className="text-xs text-warm-gray-500 font-serif">送料の計算に必要です</p>
            {errors.prefecture && (
              <p data-error="prefecture" className={errorClass}>
                {errors.prefecture}
              </p>
            )}
          </div>
        )}

        {/* Estimate-specific fields */}
        {formData.inquiryType === 'estimate' && (
          <>
            {!hasBox && (
            <div className="space-y-1 mb-6">
              <label htmlFor="productInfo" className="block text-sm font-serif text-wet-soil mb-2">
                ご希望商品
              </label>
              <input
                type="text"
                id="productInfo"
                name="productInfo"
                value={formData.productInfo}
                onChange={handleChange}
                className="w-full px-4 py-3 bg-stone-white border border-warm-gray-200 text-base font-serif text-wet-soil focus:outline-none focus:border-old-copper transition-colors"
                placeholder="例: カンパニュラのドライフラワー（ヘッド）30個"
              />
            </div>
            )}

            {/* 見積もり計算機から引き継いだ内容（読み取り専用） */}
            {estimateInfo && (
              <div className="mb-6 bg-warm-gray-50/70 border border-warm-gray-200 p-5">
                <p className="font-mono text-xs tracking-widest text-eolica-green mb-3">
                  ESTIMATE CARRIED OVER <span className="font-serif text-warm-gray-500">ー商品ページから見積もり内容を引き継いでいます ー</span>
                </p>
                <dl className="text-xs font-serif text-warm-gray-700 space-y-1.5">
                  {estimateInfo.boxSize && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-warm-gray-500">箱サイズ</dt>
                      <dd className="text-right">{estimateInfo.boxSize}</dd>
                    </div>
                  )}
                  {estimateInfo.quantity && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-warm-gray-500">数量</dt>
                      <dd className="text-right">
                        {estimateInfo.quantity}
                        {estimateInfo.unitPrice && (
                          <span className="text-warm-gray-400 ml-2">（単価 {estimateInfo.unitPrice}）</span>
                        )}
                      </dd>
                    </div>
                  )}
                  {estimateInfo.prefecture && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-warm-gray-500">お届け先</dt>
                      <dd className="text-right">{estimateInfo.prefecture}</dd>
                    </div>
                  )}
                  {estimateInfo.coolOption && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-warm-gray-500">クール便</dt>
                      <dd className="text-right">{estimateInfo.coolOption}</dd>
                    </div>
                  )}
                  {estimateInfo.shippingMode && !estimateInfo.prefecture && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-warm-gray-500">発送方法</dt>
                      <dd className="text-right">{estimateInfo.shippingMode}</dd>
                    </div>
                  )}

                  {(estimateInfo.productSubtotal !== undefined ||
                    estimateInfo.shippingFee !== undefined ||
                    estimateInfo.coolFee !== undefined ||
                    estimateInfo.totalEstimate !== undefined) && (
                    <div className="pt-3 mt-2 border-t border-warm-gray-200 space-y-1.5">
                      {estimateInfo.productSubtotal !== undefined && (
                        <div className="flex justify-between gap-4">
                          <dt className="text-warm-gray-500">商品代金</dt>
                          <dd className="text-right font-mono">{formatYen(estimateInfo.productSubtotal)}</dd>
                        </div>
                      )}
                      {estimateInfo.shippingFee !== undefined && (
                        <div className="flex justify-between gap-4">
                          <dt className="text-warm-gray-500">送料</dt>
                          <dd className="text-right font-mono">{formatYen(estimateInfo.shippingFee)}</dd>
                        </div>
                      )}
                      {estimateInfo.coolFee !== undefined && (
                        <div className="flex justify-between gap-4 text-old-copper">
                          <dt>クール便加算</dt>
                          <dd className="text-right font-mono">+{formatYen(estimateInfo.coolFee)}</dd>
                        </div>
                      )}
                      {estimateInfo.totalEstimate !== undefined && (
                        <div className="flex justify-between gap-4 pt-1 mt-1 border-t border-warm-gray-200 items-baseline">
                          <dt className="font-mono tracking-widest text-warm-gray-500">合計</dt>
                          <dd className="text-right font-mono text-eolica-green text-base">
                            {formatYen(estimateInfo.totalEstimate)}
                            <span className="text-[10px] text-warm-gray-400 ml-1">(税込・送料込)</span>
                          </dd>
                        </div>
                      )}
                    </div>
                  )}
                </dl>
                <p className="text-[10px] text-warm-gray-400 mt-3">
                  ※この内容は送信時に自動で添付されます。条件を変更したい場合は下記メッセージ欄にご記入ください。
                </p>
              </div>
            )}

            {!hasBox && (
            <div className="space-y-1 mb-6">
              <label htmlFor="desiredDate" className="block text-sm font-serif text-wet-soil mb-2">
                到着希望日
              </label>
              <input
                type="date"
                id="desiredDate"
                name="desiredDate"
                value={formData.desiredDate}
                onChange={handleChange}
                className="w-full px-4 py-3 bg-stone-white border border-warm-gray-200 text-base font-serif text-wet-soil focus:outline-none focus:border-old-copper transition-colors"
              />
            </div>
            )}
          </>
        )}

        {/* 届けてほしい日（気になる物の箱があるとき。任意） */}
        {hasBox && (
          <div className="space-y-1 mb-6">
            <label htmlFor="desiredDate" className={labelClass}>
              届けてほしい日（任意）
            </label>
            <input
              type="date"
              id="desiredDate"
              name="desiredDate"
              value={formData.desiredDate}
              onChange={handleChange}
              className={`${inputClass} border-warm-gray-200`}
            />
          </div>
        )}

        {/* Message */}
        <div className="space-y-1 mb-8">
          <label htmlFor="contact-message" className={labelClass}>
            {hasBox ? (
              'ご要望（任意）'
            ) : (
              <>
                メッセージ <span className="text-old-copper">*</span>
              </>
            )}
          </label>
          <textarea
            id="contact-message"
            name="message"
            value={formData.message}
            onChange={handleChange}
            rows={5}
            placeholder={hasBox ? 'ご要望があればご記入ください' : 'お問い合わせ内容をご記入ください'}
            className={`${inputClass} resize-y min-h-[120px] ${errors.message ? 'border-red-400' : 'border-warm-gray-200'}`}
          />
          {errors.message && (
            <p data-error="message" className={errorClass}>
              {errors.message}
            </p>
          )}
        </div>

        {/* Honeypot (hidden from humans, bots fill it) */}
        <div className="absolute opacity-0 h-0 w-0 overflow-hidden" aria-hidden="true">
          <input
            type="text"
            name="_honeypot"
            value={formData._honeypot}
            onChange={handleChange}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        {/* 返信についてのご案内 */}
        <div className="bg-warm-gray-50 border border-warm-gray-200 p-4 mb-6 text-sm font-serif text-warm-gray-600 leading-relaxed">
          <p className="mb-2">
            送信後、自動返信メールをお届けします。その後3日以内に{' '}
            <span className="font-semibold text-wet-soil">farmeolica@gmail.com</span>{' '}
            よりご返信いたします。
          </p>
          <p>
            3日を過ぎてもご返信が届かない場合は、システム不具合や迷惑メールへの振り分けの可能性がございます。
            迷惑メールフォルダをご確認いただくか、InstagramなどSNSのDMよりご連絡いただけると助かります。
          </p>
        </div>

        {/* 購入のお申し込みではないことの表記（商品購入・見積もりのときだけ。表示だけで送る内容には入れない） */}
        {needsPrefecture && (
          <p
            data-candle-notice
            className="bg-warm-gray-50 border border-warm-gray-200 p-4 mb-6 text-sm font-serif text-warm-gray-600 leading-relaxed"
          >
            {NOT_AN_ORDER_NOTICE}
          </p>
        )}

        {/* Submit */}
        <div>
          <button
            type="submit"
            disabled={status === 'submitting'}
            className={`inline-block w-full sm:w-auto px-12 py-3 text-base font-serif rounded bg-eolica-green text-white transition-opacity duration-300 ${
              status === 'submitting'
                ? 'opacity-70 cursor-not-allowed'
                : 'hover:opacity-90'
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
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                送信中…
              </span>
            ) : (
              '送信する'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
