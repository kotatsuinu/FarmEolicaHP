// 商品の英語名の辞書（キーは slug＝`カテゴリフォルダ/商品フォルダ`）。商品が増えたらここに足す（無いと組み立て時に警告が出る）。
// 訳語は hp_english_translations/glossary.md に従う。作付番号は No. の形で残す
export const PRODUCTS_EN: Record<string, { name: string; flowerType?: string }> = {
  'bouquet/01_table-flower': { name: 'Table flowers', flowerType: 'Seasonal flowers (our selection)' },
  'bouquet/02_bouquet-s': { name: 'Bouquet S', flowerType: 'Seasonal flowers (our selection)' },
  'bouquet/03_bouquet-l': { name: 'Bouquet L', flowerType: 'Seasonal flowers (our selection)' },

  'dry-flower/01_202603-campanula-heads': { name: 'Dried campanula (heads)', flowerType: 'Campanula' },
  'dry-flower/02_202604-stock-heads': { name: 'Dried stock (heads)', flowerType: 'Stock' },
  'dry-flower/03_202603-campanula-longstem': { name: 'Dried campanula (long stems)', flowerType: 'Campanula' },

  'imperfect/01_2026-winter-stock': { name: 'Stock', flowerType: 'Stock' },
  'imperfect/02_2026-spring-campanula': { name: 'Campanula', flowerType: 'Campanula' },
  'imperfect/03_2026-spring-eustoma': { name: 'Lisianthus, spring-blooming slim box', flowerType: 'Lisianthus' },
  'imperfect/04_2026-summer-sunflower': { name: 'Sunflowers', flowerType: 'Sunflowers' },
  'imperfect/05_202605-eustoma-summer': { name: 'Summer lisianthus (in season)', flowerType: 'Lisianthus (Eustoma)' },
  'imperfect/06_202614-sunflower': { name: 'Sunflowers', flowerType: 'Sunflowers' },
  'imperfect/07_202607-spray-mum': { name: 'Spray chrysanthemums', flowerType: 'Spray chrysanthemums' },
  'imperfect/08_202701-spray-stock': { name: 'Spray stock (Hi-Quartet)', flowerType: 'Spray stock' },

  'loss-flower/01_2025-07-lisianthus': { name: 'Lisianthus (Loss Flower)', flowerType: 'Lisianthus' },
  'loss-flower/02_2025-10-stock': { name: 'Spray stock (Loss Flower)', flowerType: 'Spray stock' },
  'loss-flower/03_2026-02-stock': { name: 'Spray stock (Loss Flower)', flowerType: 'Spray stock' },
  'loss-flower/04_202602-eustoma-loss': { name: 'Lisianthus (Loss Flower)', flowerType: 'Lisianthus' },
  'loss-flower/05_202605-eustoma-summer': { name: 'Summer lisianthus, in season (Loss Flower)', flowerType: 'Lisianthus (Eustoma)' },

  'market/01_2026-spring-campanula': { name: 'Campanula, spring 2026, No. 202603', flowerType: 'Campanula medium' },
  'market/02_202602-eustoma': { name: 'Lisianthus, spring-blooming 2026 (planting No. 202602)', flowerType: 'Lisianthus' },
  'market/03_202606-sunflower': { name: 'Sunflowers, summer 2026, No. 202606', flowerType: 'Sunflowers' },
  'market/04_202605-eustoma-summer': { name: 'Summer lisianthus (in season)', flowerType: 'Lisianthus (Eustoma)' },
  'market/05_202614-sunflower': { name: 'Sunflowers, autumn 2026, No. 202614', flowerType: 'Sunflowers' },
  'market/06_202607-spray-mum': { name: 'Spray chrysanthemums, autumn 2026, No. 202607', flowerType: 'Spray chrysanthemums' },
  'market/07_202701-spray-stock': { name: 'Spray stock (Hi-Quartet), winter 2026, No. 202701', flowerType: 'Spray stock' },
};
