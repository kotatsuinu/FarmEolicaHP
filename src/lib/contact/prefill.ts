// お問い合わせフォーム（日本語版）が、アドレスから受け取る中身。画面にもファイルにも触らない純粋な関数。
// 来る元は3つ：商品ページの見積もり・出荷予報の「○月の花を問い合わせる」・来季のリクエスト。
// 出荷予報のリンクを作る側（forecastContactUrl）も、読む側と食い違わないようにここに置く。
// 設計: farm-eolica-docs/03_system/official_website/shipment_log_brushup_design.md §7.1

/** 商品ページの見積もり計算機から引き継ぐ情報（読み取り専用）。名前は contact_form.gs の FIELD_LABEL_MAP と同じ */
export interface EstimateInfo {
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

export interface ContactPrefill {
  inquiryType?: string;
  productInfo?: string;
  message?: string;
  estimateInfo?: EstimateInfo;
}

const FROM_FORECAST = 'forecast';
/** これより長い花の名前は、出荷予報のリンクではないとみなして使わない */
const MAX_ITEMS_LENGTH = 200;

/** 出荷予報から、その月と花の名前を持って問い合わせフォームを開くアドレス */
export function forecastContactUrl({ ym, flowers }: { ym: string; flowers: string[] }): string {
  return `/contact/?${new URLSearchParams({ from: FROM_FORECAST, month: ym, items: flowers.join('、') })}`;
}

/** 本文の書き出し。月も花も読めなければ空 */
function forecastMessage(params: URLSearchParams): string {
  const ym = params.get('month')?.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  const month = ym ? `${ym[1]}年${Number(ym[2])}月の` : '';
  const items = params.get('items')?.trim() ?? '';
  const flowers = items !== '' && items.length <= MAX_ITEMS_LENGTH ? `（${items}）` : '';
  return month || flowers ? `【出荷予報から】${month}花について${flowers}\n` : '';
}

function readEstimateInfo(params: URLSearchParams): EstimateInfo | undefined {
  const str = (key: string) => params.get(key) || undefined;
  const num = (key: string) => {
    const n = Number(str(key) ?? NaN);
    return Number.isFinite(n) ? n : undefined;
  };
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
  return Object.values(info).some((v) => v !== undefined) ? info : undefined;
}

/** アドレスの ? から後ろを読む。受け取るものが無ければ null */
export function readContactPrefill(search: string): ContactPrefill | null {
  const params = new URLSearchParams(search);
  const product = params.get('product');
  const type = params.get('type');
  if (product || type) {
    return {
      inquiryType: type === 'estimate' || type === 'cultivation-request' ? type : undefined,
      productInfo: product || undefined,
      estimateInfo: readEstimateInfo(params),
    };
  }
  if (params.get('from') === FROM_FORECAST) return { inquiryType: 'purchase', message: forecastMessage(params) };
  return null;
}

/** 受け取った中身を欄に入れる。お客さんが先に選んだ種別・書いた本文は変えない（見積もりの種別だけは、今までどおり必ず選ぶ） */
export function applyContactPrefill<T extends { inquiryType: string; productInfo: string; message: string }>(
  fields: T,
  { inquiryType, productInfo, message }: ContactPrefill,
): T {
  return {
    ...fields,
    inquiryType: inquiryType === 'estimate' ? inquiryType : fields.inquiryType || inquiryType || '',
    productInfo: productInfo || fields.productInfo,
    message: fields.message.trim() === '' ? message || fields.message : fields.message,
  };
}
