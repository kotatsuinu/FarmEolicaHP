import { defineCollection, z } from 'astro:content';

/**
 * 商品情報コレクション
 * 販売する花卉の情報
 *
 * テンプレートベース管理:
 * - 1商品 = 1フォルダ（例: imperfect/01_2026-summer-lisianthus/）
 * - フォルダ内にindex.md + 画像を配置
 * - _templateフォルダをコピーして新商品追加
 */
const productsCollection = defineCollection({
  type: 'content',
  schema: ({ image }) => z.object({
    // 基本情報
    name: z.string(),                     // 商品名
    description: z.string(),              // 商品説明
    flowerType: z.string().optional(),    // 花の種類（トルコギキョウ、ストック等。キャンドル等は無し）
    varieties: z.array(z.string()).optional(), // 品種名（例: ["チャンピオンiQ ピンク", "チャンピオン スカイブルー"]）

    // カテゴリ・分類
    category: z.enum([
      'loss_flower',   // ロスフラワー（花頭のみ）
      'imperfect',     // 規格外切り花（茎付き）
      'craft',         // クラフト用（ドライフラワー向け等）
      'dried_flower',  // ドライフラワー（ヘッド・ロングステム）
      'aroma',         // アロマ・香り用
      'bouquet',       // 花束・テーブルフラワー（個人向け生花）
      'market',        // 市場出荷品（展示のみ）
      'experience'     // 体験コンテンツ
    ]),

    // 販売時期・ステータス
    availableSeason: z.string(),          // 販売時期（例: "2026年夏", "2026年冬"）
    saleStatus: z.enum([
      'available',      // 販売中
      'out_of_stock',   // 在庫切れ
      'seasonal',       // 季節限定（時期外）
      'preparing',      // 出荷準備中（育成中・出荷開始前）
      'discontinued'    // 販売終了
    ]).default('available'),

    // 価格情報
    // ロスフラワー: 価格一律のためpriceは不要（ページレベルで固定表示）
    // 規格外品: 本数ベースの単価ティア制 → priceTiers + boxCapacity で管理
    price: z.number().positive().optional(),  // 単品価格（任意）
    unit: z.string().default('本'),           // 単位

    // 本数ベース単価ティア（規格外品用）
    // 本数が増えるほど単価が下がるボリュームディスカウント
    priceTiers: z.array(z.object({
      minQuantity: z.number(),       // このティアの最小本数（例: 1, 26, 51）
      unitPrice: z.number(),         // 1本あたりの単価（税込）
    })).optional(),

    // ダンボールサイズ別の容量ガイド（規格外品用）
    // サイズは送料と容量上限のみに影響。単価には影響しない
    boxCapacity: z.array(z.object({
      size: z.string(),              // "80サイズ"
      boxSize: z.number(),           // 80（送料計算用）
      maxStems: z.number(),          // 推奨上限本数
      maxLength: z.number().optional(), // 切花長の上限（cm）
    })).optional(),

    // 新しい送料表を使う（2026-12-06 決定）。true の商品だけ shippingNew.ts の送料（契約の金額×1.1＋梱包資材費（箱の大きさ別））を出す。
    // 書かない商品は従来どおり shipping.ts（定価ベース）
    shippingNew: z.boolean().optional(),

    // レガシー: 旧サイズベース価格表（ロスフラワー等で使用）
    priceTable: z.array(z.object({
      size: z.string(),
      stemLength: z.string().optional(),
      quantity: z.string(),
      price: z.number(),
      note: z.string().optional(),
    })).optional(),

    // メディア
    image: image().optional(),            // メイン商品画像（相対パス対応、オプショナル）
    gallery: z.array(image()).optional(), // ギャラリー画像（相対パス対応）
    snsPopImages: z.array(z.string()).optional(), // SNSキャンペーン用ポップ画像（商品ディレクトリ内の相対パス。仕様: campaign_v2_spec.md §4-1）

    // 旬の季節（表示用）
    season: z.array(z.enum([
      'spring', 'summer', 'autumn', 'winter'
    ])).optional(),

    // 販売期間
    availableFrom: z.date().optional(),   // 販売開始日
    availableUntil: z.date().optional(),  // 販売終了日

    // 鮮度シグナル（P2-I / structured data用）— git初出日・最終更新日の実値
    datePublished: z.date().optional(),   // 商品ページ初出日（index.md の git初出日）
    dateModified: z.date().optional(),    // 商品ページ最終更新日（index.md の git最終更新日）

    // 後方互換性（既存データ用）
    inStock: z.boolean().default(true),   // → saleStatusに移行予定

    // 花の特徴（規格外品用）
    features: z.array(z.string()).optional(),     // 花の特徴リスト
    imperfectReasons: z.array(z.string()).optional(), // 規格外となる理由

    // 作付番号（市場出荷品用） — Cultivation Managerのcultivation_noを参照
    cultivationNo: z.string().optional(),          // 作付番号（例: "202603"）YYYYNN形式

    // 独自品質規格（市場出荷品用）
    // 作付けごとに品質分布に応じて定義する独自等級
    qualityGrades: z.array(z.object({
      code: z.string(),                           // "shu-a", "shu-b", "yu"
      label: z.string(),                          // "秀A", "秀B", "優"
      description: z.string(),                    // 等級の概要説明
      criteria: z.array(z.object({
        item: z.string(),                         // "茎の硬さ", "頂花" 等
        value: z.string(),                        // "しっかりしている" 等
      })),
      samples: z.array(image()),                  // ランダムサンプリング写真（複数枚）
      options: z.array(z.object({                 // オプション区分（やや先進み等）
        label: z.string(),                        // "やや先進み"
        description: z.string(),
        samples: z.array(image()),
      })).optional(),
    })).optional(),

    // タグ・その他
    tags: z.array(z.string()).optional(),

    // 切花長（表示・外部参照用の自由記述）
    // 「10〜20cm（花首付き）」「花首はほとんど無し」のように、数値で表せない実態があるため文字列。
    // 数値で確定している場合は spec.length を併用する。
    // 出典が無い商品には書かない（書いていないこと自体が「未記載」の意味を持つ）
    stemLength: z.string().optional(),

    // スペック情報
    spec: z.object({
      length: z.number().optional(),      // 長さ（cm）
      headSize: z.number().optional(),    // 花径（cm）
      color: z.string().optional(),       // 色
      fragrance: z.boolean().optional(),  // 香りの有無
    }).optional(),

    // 表示設定
    featured: z.boolean().default(false), // おすすめ商品
    order: z.number().optional(),         // 表示順（連番から自動取得も可）
  }),
});

/**
 * キャンドルの記録（1点＝1フォルダ。src/content/candles/<番号>/index.md ＋ 写真3枚）
 * 花の商品（products）とは別のコレクション。番号の形・3枚ちょうど・状態の組み合わせ・台帳などの
 * 厳しい検査は src/lib/candle/validate.ts でやる（日本語1行のメッセージを出すため）。ここは型の確かめだけ。
 */
const candlesCollection = defineCollection({
  type: 'content',
  schema: ({ image }) => z.object({
    no: z.string(),
    series: z.string(),
    form: z.string(),
    size: z.string().optional(),
    colors: z.array(z.string()),
    kind: z.string(),
    state: z.enum(['available', 'sold', 'ok', 'few', 'none']),
    photos: z.array(image()),
    alt: z.string().optional(),
    order: z.number().optional(),
  }),
});

/** キャンドルのシリーズ（色と世界観）。src/content/candle-series/<id>/index.md ＋ cover.jpg */
const candleSeriesCollection = defineCollection({
  type: 'content',
  schema: ({ image }) => z.object({
    name: z.string(),
    yomi: z.string(),
    head: z.string(),
    desc: z.string(),
    order: z.number().optional(),
    rep: z.boolean().default(false),
    cover: image(),
  }),
});

export const collections = {
  products: productsCollection,
  candles: candlesCollection,
  'candle-series': candleSeriesCollection,
};
