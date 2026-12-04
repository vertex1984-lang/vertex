// 运营后台新增商品合并：admin-products.json 由 makimoo-admin 发布时写入（空数组 = 无影响）。
// 命名空间导入：webpack（Next 构建）与纯 transpile 加载器两种环境下都直接拿到 JSON 本体。
// 兼容两种加载环境：Next/webpack（JSON 有 default 导出）与 build 脚本 CJS 直载（module.exports 即 JSON 本体）。
import * as adminProductsNs from './admin-products.json';
// 运营字段覆盖（批次 3 任务 3.3 接入，此前待做）：admin-overrides.json 由 makimoo-admin 变更发布写入
// （titles/prices/compareAtPrices/statuses 原有字段 vertex 仍不消费；本批次消费 descriptions/featuredImage——
// 描述覆盖 PDP About 区与 JSON-LD，主图覆盖进 featuredImage 优先级链）。
import * as adminOverridesNs from './admin-overrides.json';

type AdminProductsFile = { products?: MakimooProduct[] };
const adminProductsFile: AdminProductsFile =
  (adminProductsNs as unknown as { default?: AdminProductsFile }).default ??
  (adminProductsNs as unknown as AdminProductsFile);

type AdminOverridesFile = {
  descriptions?: Record<string, string>;
  featuredImage?: Record<string, string>;
};
const ADMIN_OVERRIDES: AdminOverridesFile =
  (adminOverridesNs as unknown as { default?: AdminOverridesFile }).default ??
  (adminOverridesNs as unknown as AdminOverridesFile);
const adminProducts = (adminProductsFile.products ?? []).map((pp) => ({
  ...pp,
  // 上货向导允许先不发图（Coming Soon 阶段）：补空占位图，保证下游 images[0].url 取值不炸
  images: pp.images && pp.images.length > 0 ? pp.images : [{ url: '', altText: pp.title, width: 0, height: 0 }],
}));

export interface MakimooProduct {
  id: string;
  asin: string;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  productType: string;
  tags: string[];
  availableForSale: boolean;
  images: { url: string; altText: string; width: number; height: number }[];
  priceRange: { minVariantPrice: { amount: string; currencyCode: string } };
  variants: { id: string; title: string; price: { amount: string; currencyCode: string }; availableForSale: boolean; selectedOptions: { name: string; value: string }[] }[];
  amazonUrl: string;
  // Shopify integration fields (populated at runtime)
  shopifyVariantId?: string;
  shopifyAvailable?: boolean;
  shopifyPrice?: string;
  shopifyCurrencyCode?: string;
  shopifyImages?: string[];
  hasShopifyData?: boolean;
  /** Shopify variant 重量（当前单位统一 KILOGRAMS；0/undefined = 未设置，前台不展示） */
  shopifyWeight?: number;
  shopifyWeightUnit?: string;
  // Featured image override (optional)
  featuredImage?: string;
  // 与素材图对齐的白底标记（true = 白底图，展示时加内边距缩小产品占比）
  imageWhiteBg?: boolean[];
  // PDP 图集区宽高比覆盖（可选；如 '3/4'，见 image-aspect-overrides.ts，无则默认 1:1.05/方图）
  imageAspect?: string;
  // 详情页附图（可选；来自素材条目 detailImages，有才渲染，无则不显示）
  detailImages?: string[];
  // 五点卖点缩写（素材库 short-bullets；详情页卖点列表优先使用，无则回退描述切分）
  featureBullets?: string[];
  // 真实评价数据（可选；用户整理数据时填入即自动显示，无则不渲染评分区）
  rating?: number;
  reviewCount?: number;
  // 真实原价（可选；填入且高于现价时才显示划线价和 Save 徽章）
  compareAtPrice?: string;
  // 二级分类 key（enrich 时按 subcategories.ts 规则写入；仅 Cushions/Pillows/Towels/Mats 有）
  subcategory?: string;
}

const BASE_PRODUCTS: MakimooProduct[] = [
  {
    "id": "makimoo-B098F1BKJQ",
    "asin": "B098F1BKJQ",
    "title": "Makimoo Bike Basket for Women's Beach Cruiser or Scooter The Original Wicker Bicycle Baskets with Built in Cup Holder for Front Handlebar-Classic Vintage Style Handmade Natural Rattan Wicker",
    "handle": "bike-basket-for-women-s-beach-cruiser-or-scooter-the-origina-b098f1bkjq",
    "description": "Replicas of the Lightship baskets first produced during the whaling era of the 1800s.. Our baskets are made from finely woven rattan cane: the outer skin of the natural rattan vine.. Attaches to handlebars with 2 adjustable leather straps, designed especially for children's bicycles.",
    "descriptionHtml": "<p>Replicas of the Lightship baskets first produced during the whaling era of the 1800s.</p><p>Our baskets are made from finely woven rattan cane: the outer skin of the natural rattan vine.</p><p>Attaches to handlebars with 2 adjustable leather straps, designed especially for children's bicycles.</p>",
    "productType": "Others",
    "tags": [
      "Others"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B098F1BKJQ/1.webp",
        "altText": "Bike Basket for Women's Beach Cruiser or Scooter The Original Wicker Bicycle Baskets with Built in Cup Holder for Front Handlebar-Classic Vintage Style Handmade Natural Rattan Wicker",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B098F1BKJQ/2.webp",
        "altText": "Bike Basket for Women's Beach Cruiser or Scooter The Original Wicker Bicycle Baskets with Built in Cup Holder for Front Handlebar-Classic Vintage Style Handmade Natural Rattan Wicker",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B098F1BKJQ/3.webp",
        "altText": "Bike Basket for Women's Beach Cruiser or Scooter The Original Wicker Bicycle Baskets with Built in Cup Holder for Front Handlebar-Classic Vintage Style Handmade Natural Rattan Wicker",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B098F1BKJQ/4.webp",
        "altText": "Bike Basket for Women's Beach Cruiser or Scooter The Original Wicker Bicycle Baskets with Built in Cup Holder for Front Handlebar-Classic Vintage Style Handmade Natural Rattan Wicker",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B098F1BKJQ/5.webp",
        "altText": "Bike Basket for Women's Beach Cruiser or Scooter The Original Wicker Bicycle Baskets with Built in Cup Holder for Front Handlebar-Classic Vintage Style Handmade Natural Rattan Wicker",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B098F1BKJQ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B098F1BKJQ"
  },
{
    "id": "makimoo-B0BCJQYYL1",
    "asin": "B0BCJQYYL1",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0bcjqyyl1",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0BCJQYYL1/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/Gemini_Generated_Image_33x07833x07833x0.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/Gemini_Generated_Image_9fu9q69fu9q69fu9.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/nano-banana-pro-1776261559346.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/nano-banana-pro-1776261903394.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/nano-banana-pro-1776262660713.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/nano-banana-pro-1776263205260.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BCJQYYL1/nano-banana-pro-1776263350652.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral Essence",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0BCJQYYL1",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0BCJQYYL1"
  },
{
    "id": "makimoo-B0CQC6H9MZ",
    "asin": "B0CQC6H9MZ",
    "title": "Makimoo Throw Pillow Inserts 45cm x 45cm (18\" x 18\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
    "handle": "throw-pillow-inserts-45cm-x-45cm-18-x-18-cushion-inserts-hol-b0cqc6h9mz",
    "description": "PACKAGE CONTENTS: You will recPIeive a package containing two 18x18 Inch Throw Pillow inserts .. GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.. VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.. EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.. CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.",
    "descriptionHtml": "<p>PACKAGE CONTENTS: You will recPIeive a package containing two 18x18 Inch Throw Pillow inserts .</p><p>GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.</p><p>VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.</p><p>EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.</p><p>CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CQC6H9MZ/studio-main.webp",
        "altText": "Throw Pillow Inserts 45cm x 45cm (18\" x 18\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0CQC6H9MZ/scene.webp",
        "altText": "Throw Pillow Inserts 45cm x 45cm (18\" x 18\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0CQC6H9MZ/studio-side.webp",
        "altText": "Throw Pillow Inserts 45cm x 45cm (18\" x 18\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0CQC6H9MZ/studio-filling.webp",
        "altText": "Throw Pillow Inserts 45cm x 45cm (18\" x 18\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CQC6H9MZ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CQC6H9MZ"
  },
{
    "id": "makimoo-B0C33LFHN1",
    "asin": "B0C33LFHN1",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0c33lfhn1",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C33LFHN1/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LFHN1/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LFHN1/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LFHN1/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LFHN1/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LFHN1/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C33LFHN1",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C33LFHN1"
  },
{
    "id": "makimoo-B0C33LPY5G",
    "asin": "B0C33LPY5G",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0c33lpy5g",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C33LPY5G/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LPY5G/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LPY5G/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LPY5G/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LPY5G/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LPY5G/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LPY5G/7.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
{
        "url": "/images/products/B0C33LPY5G/Seeany.com_万能改图_520044.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Blue and Red Leaves)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C33LPY5G",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C33LPY5G"
  },
{
    "id": "makimoo-B0C33LXRVK",
    "asin": "B0C33LXRVK",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0c33lxrvk",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C33LXRVK/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LXRVK/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LXRVK/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LXRVK/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LXRVK/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LXRVK/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LXRVK/7.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C33LXRVK",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C33LXRVK"
  },
{
    "id": "makimoo-B0C33LZ5PW",
    "asin": "B0C33LZ5PW",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0c33lz5pw",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C33LZ5PW/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LZ5PW/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LZ5PW/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LZ5PW/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LZ5PW/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LZ5PW/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33LZ5PW/7.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (Orange and Red Stripes, 4)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C33LZ5PW",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C33LZ5PW"
  },
{
    "id": "makimoo-B0C33M24L3",
    "asin": "B0C33M24L3",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0c33m24l3",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C33M24L3/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/7.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-02-2666-Photorealistic commercial product photog....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-02-4992-Photorealistic commercial product photog....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-02-8138-Photorealistic commercial product photog....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-02-8366-Photorealistic commercial product photog....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-04-1414-Hyper-realistic commercial lifestyle pho....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-04-7544-Warm lifestyle commercial photography, b....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C33M24L3/jimeng-2026-04-04-8131-Hyper-realistic commercial lifestyle pho....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C33M24L3",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C33M24L3"
  },
{
    "id": "makimoo-B0C39ZMK7H",
    "asin": "B0C39ZMK7H",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0c39zmk7h",
    "description": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
    "descriptionHtml": "<p>Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C39ZMK7H/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZMK7H/8.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue and Red Leaves",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C39ZMK7H",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C39ZMK7H"
  },
{
    "id": "makimoo-B0C39ZSD3Q",
    "asin": "B0C39ZSD3Q",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0c39zsd3q",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C39ZSD3Q/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZSD3Q/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZSD3Q/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZSD3Q/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZSD3Q/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZSD3Q/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C39ZSD3Q/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Khaki Floral",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C39ZSD3Q",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C39ZSD3Q"
  },
{
    "id": "makimoo-B0C3B12DL7",
    "asin": "B0C3B12DL7",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0c3b12dl7",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture.. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors.. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric.. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern.. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand.",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture.</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors.</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric.</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern.</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand.</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C3B12DL7/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514628.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514643.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514667.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514779.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514797.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514802.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514853.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B12DL7/Seeany.com_万能改图_514864.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Orange and Red Stripes",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C3B12DL7",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C3B12DL7"
  },
{
    "id": "makimoo-B0C3B13N8Z",
    "asin": "B0C3B13N8Z",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0c3b13n8z",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C3B13N8Z/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514887.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514899.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514911.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514923.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514928.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514942.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_514957.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B13N8Z/Seeany.com_万能改图_515008.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Blue Trumpet Flowers",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C3B13N8Z",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C3B13N8Z"
  },
{
    "id": "makimoo-B0C3B16L6R",
    "asin": "B0C3B16L6R",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0c3b16l6r",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture.. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors.. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric.. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern.. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand.",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture.</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors.</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric.</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern.</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand.</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C3B16L6R/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/Seeany.com_万能改图_515950.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/Seeany.com_万能改图_515959.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/Seeany.com_万能改图_515962.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/Seeany.com_万能改图_515976.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/Seeany.com_万能改图_515993.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B16L6R/Seeany.com_万能改图_519872.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Green Plaid",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C3B16L6R",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C3B16L6R"
  },
{
    "id": "makimoo-B0C3B265XJ",
    "asin": "B0C3B265XJ",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0c3b265xj",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C3B265XJ/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/7.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_519876.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_519882.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_519883.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_519885.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_519901.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_519986.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C3B265XJ/Seeany.com_万能改图_520027.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, Watercolor Flowers",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C3B265XJ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C3B265XJ"
  },
{
    "id": "makimoo-B0C6H5XZMZ",
    "asin": "B0C6H5XZMZ",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0c6h5xzmz",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture.. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors.. It is overstuffed for added comfort and long-lasting use, with filling made of 100% outdoor polyester fabric.. Suitable for both indoor and outdoor settings, it can be spot cleaned. Available in various color/pattern options.. Measures 44 x 21 x 4.50 inches (LxWxH). Allow up to 72 hours for the cushion to fully expand.",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture.</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors.</p><p>It is overstuffed for added comfort and long-lasting use, with filling made of 100% outdoor polyester fabric.</p><p>Suitable for both indoor and outdoor settings, it can be spot cleaned. Available in various color/pattern options.</p><p>Measures 44 x 21 x 4.50 inches (LxWxH). Allow up to 72 hours for the cushion to fully expand.</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0C6H5XZMZ/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C6H5XZMZ/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C6H5XZMZ/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C6H5XZMZ/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C6H5XZMZ/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0C6H5XZMZ/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper,",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0C6H5XZMZ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0C6H5XZMZ"
  },
{
    "id": "makimoo-B0CBT7B1TY",
    "asin": "B0CBT7B1TY",
    "title": "Makimoo Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Blue)",
    "handle": "outdoor-patio-cushion-rocking-chair-cushion-tufted-pads-set--b0cbt7b1ty",
    "description": "Outdoor/patio cushion made of durable 100% polyester with ties for attaching to garden/patio furniture. Durable, easy to care: Strength and durability and built into every inch. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure：Back 20\"×17\", Seat 17\"×17\" ; Allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester with ties for attaching to garden/patio furniture</p><p>Durable, easy to care: Strength and durability and built into every inch</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure：Back 20\"×17\", Seat 17\"×17\" ; Allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CBT7B1TY/1.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7B1TY/3.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7B1TY/4.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7B1TY/5.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7B1TY/6.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Blue)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CBT7B1TY",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CBT7B1TY"
  },
{
    "id": "makimoo-B0CBT7R7NN",
    "asin": "B0CBT7R7NN",
    "title": "Makimoo Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
    "handle": "outdoor-patio-cushion-rocking-chair-cushion-tufted-pads-set--b0cbt7r7nn",
    "description": "Outdoor/patio cushion made of durable 100% polyester with ties for attaching to garden/patio furniture. Durable, easy to care: Strength and durability and built into every inch. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure：Back 20\"×17\", Seat 17\"×17\" ; Allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester with ties for attaching to garden/patio furniture</p><p>Durable, easy to care: Strength and durability and built into every inch</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure：Back 20\"×17\", Seat 17\"×17\" ; Allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CBT7R7NN/1.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7R7NN/3.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7R7NN/4.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7R7NN/5.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7R7NN/6.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7R7NN/nano-banana-pro-1776232286608.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Grey)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CBT7R7NN",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CBT7R7NN"
  },
{
    "id": "makimoo-B0CBT7RFK2",
    "asin": "B0CBT7RFK2",
    "title": "Makimoo Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Brown)",
    "handle": "outdoor-patio-cushion-rocking-chair-cushion-tufted-pads-set--b0cbt7rfk2",
    "description": "Outdoor/patio cushion made of durable 100% polyester with ties for attaching to garden/patio furniture. Durable, easy to care: Strength and durability and built into every inch. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure：Back 20\"×17\", Seat 17\"×17\" ; Allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester with ties for attaching to garden/patio furniture</p><p>Durable, easy to care: Strength and durability and built into every inch</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure：Back 20\"×17\", Seat 17\"×17\" ; Allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CBT7RFK2/1.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7RFK2/3.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7RFK2/4.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7RFK2/5.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CBT7RFK2/6.webp",
        "altText": "Outdoor Patio Cushion, Rocking Chair Cushion, Tufted Pads, Set of Upper and Lower with Ties Pack of 2 (2 Sets) - Back 20\"×17\", Seat 17\"×17\" (Brown)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CBT7RFK2",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CBT7RFK2"
  },
{
    "id": "makimoo-B0CC5RGRPS",
    "asin": "B0CC5RGRPS",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
    "handle": "set-of-2-outdoor-dining-chair-cushions-patio-seating-cushion-b0cc5rgrps",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CC5RGRPS/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5RGRPS/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5RGRPS/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5RGRPS/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5RGRPS/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5RGRPS/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Blue Monet Garden)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CC5RGRPS",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CC5RGRPS"
  },
{
    "id": "makimoo-B0CC5TLWFS",
    "asin": "B0CC5TLWFS",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Red-Green Geometry)",
    "handle": "set-of-2-outdoor-dining-chair-cushions-patio-seating-cushion-b0cc5tlwfs",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CC5TLWFS/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Red-Green Geometry)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5TLWFS/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Red-Green Geometry)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5TLWFS/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Red-Green Geometry)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5TLWFS/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Red-Green Geometry)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5TLWFS/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Red-Green Geometry)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CC5TLWFS",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CC5TLWFS"
  },
{
    "id": "makimoo-B0CC5VNQY3",
    "asin": "B0CC5VNQY3",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Tulip)",
    "handle": "set-of-2-outdoor-dining-chair-cushions-patio-seating-cushion-b0cc5vnqy3",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CC5VNQY3/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Tulip)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5VNQY3/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Tulip)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5VNQY3/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Tulip)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5VNQY3/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Tulip)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5VNQY3/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Tulip)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CC5VNQY3",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CC5VNQY3"
  },
{
    "id": "makimoo-B0CC5WN6JJ",
    "asin": "B0CC5WN6JJ",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
    "handle": "set-of-2-outdoor-dining-chair-cushions-patio-seating-cushion-b0cc5wn6jj",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CC5WN6JJ/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-1885-Warm cozy indoor-outdoor lifestyle shot,....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-2189-Photorealistic lifestyle product shot, 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-2441-Commercial product photography, set of 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-3493-Commercial product photography, set of 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-3503-Lifestyle product photography, set of 2 ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-4145-Photorealistic lifestyle product shot, 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-4164-High-end cinematic product photography, ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-4400-Warm cozy indoor-outdoor lifestyle shot,....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-4890-Warm cozy indoor-outdoor lifestyle shot,....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-4937-Elegant French country garden lifestyle ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-6232-Lifestyle product photography, set of 2 ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-6375-Elegant French country garden lifestyle ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-6523-Photorealistic lifestyle product shot, 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-6656-High-end cinematic product photography, ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-7306-Commercial product photography, set of 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-7338-Elegant French country garden lifestyle ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-7479-Warm cozy indoor-outdoor lifestyle shot,....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-7751-Lifestyle product photography, set of 2 ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-8666-Elegant French country garden lifestyle ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-8747-High-end cinematic product photography, ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-8817-High-end cinematic product photography, ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-9053-Lifestyle product photography, set of 2 ....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-9485-Commercial product photography, set of 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5WN6JJ/jimeng-2026-04-04-9713-Photorealistic lifestyle product shot, 2....webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Jungle Leopard)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CC5WN6JJ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CC5WN6JJ"
  },
{
    "id": "makimoo-B0CC5Y77DC",
    "asin": "B0CC5Y77DC",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Butterfly)",
    "handle": "set-of-2-outdoor-dining-chair-cushions-patio-seating-cushion-b0cc5y77dc",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 38 x18x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CC5Y77DC/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Butterfly)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5Y77DC/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Butterfly)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5Y77DC/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Butterfly)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CC5Y77DC/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Patio Seating Cushions, 38x18x4.5 inch, for Garden Patio Furniture (Butterfly)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CC5Y77DC",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CC5Y77DC"
  },
{
    "id": "makimoo-B0CQBZM49V",
    "asin": "B0CQBZM49V",
    "title": "Makimoo Throw Pillow Inserts 30 x 50cm (12\" x 20\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
    "handle": "throw-pillow-inserts-30-x-50cm-12-x-20-cushion-inserts-hollo-b0cqbzm49v",
    "description": "PACKAGE CONTENTS: You will receive a package containing two 12x20-inch Throw Pillow inserts .. GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.. VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.. EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.. CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.",
    "descriptionHtml": "<p>PACKAGE CONTENTS: You will receive a package containing two 12x20-inch Throw Pillow inserts .</p><p>GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.</p><p>VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.</p><p>EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.</p><p>CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CQBZM49V/studio-main.webp",
        "altText": "Throw Pillow Inserts 30 x 50cm (12\" x 20\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0CQBZM49V/scene.webp",
        "altText": "Throw Pillow Inserts 30 x 50cm (12\" x 20\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0CQBZM49V/studio-side.webp",
        "altText": "Throw Pillow Inserts 30 x 50cm (12\" x 20\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0CQBZM49V/studio-filling.webp",
        "altText": "Throw Pillow Inserts 30 x 50cm (12\" x 20\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CQBZM49V",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CQBZM49V"
  },
{
    "id": "makimoo-B0CQC5QJFJ",
    "asin": "B0CQC5QJFJ",
    "title": "Makimoo Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
    "handle": "throw-pillow-inserts-40cm-x-40cm-16-x-16-cushion-inserts-hol-b0cqc5qjfj",
    "description": "PACKAGE CONTENTS: You will recPIeive a package containing two 16x16-inch Throw Pillow inserts .. GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.. VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.. EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.. CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.",
    "descriptionHtml": "<p>PACKAGE CONTENTS: You will recPIeive a package containing two 16x16-inch Throw Pillow inserts .</p><p>GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.</p><p>VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.</p><p>EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.</p><p>CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CQC5QJFJ/1.webp",
        "altText": "Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CQC5QJFJ/2.webp",
        "altText": "Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CQC5QJFJ/3.webp",
        "altText": "Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CQC5QJFJ/4.webp",
        "altText": "Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CQC5QJFJ/5.webp",
        "altText": "Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CQC5QJFJ/6.webp",
        "altText": "Throw Pillow Inserts 40cm x 40cm (16\" x 16\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CQC5QJFJ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CQC5QJFJ"
  },
{
    "id": "makimoo-B0BY8LY757",
    "asin": "B0BY8LY757",
    "title": "Makimoo Hanging Pagan Cauldron Oil Burner, Black Wax Warmer Aroma Diffuser, with Handle, for Essential Fragrance Wax Melts, Enchanting Witches' Home Decor Element.",
    "handle": "hanging-pagan-cauldron-oil-burner-black-wax-warmer-aroma-dif-b0by8ly757",
    "description": "【Practical and Efficient Design】: The Halloween Cauldron Oil Diffuser is ideal for burning fragrance oil and aroma wax tarts, ensuring longer burn times and enhancing the ambience of your room.. 【High-quality Materials】: The Cauldron Wax Melt Burner, crafted from top-notch ceramic materials with a sleek matte finish, boasts a unique cauldron pot design and is straightforward to use.. 【Stylish Room Decor】: The Hanging Cauldron Wax Burner, with its ample capacity and well-designed opening, adds an elegant and appealing touch, perfect for enhancing your living space.. 【Excellent Gift Choice】: The Witch Cauldron Wax Warmer is a superb gift option for occasions like weddings, housewarmings, birthdays, Mother's Day, Halloween, and more.. 【Versatile Use】: The Witch Cauldron Oil Burner is designed to diffuse a refreshing aroma throughout your space. It's perfect for storing essential oils and can be heated using a standard tea light.",
    "descriptionHtml": "<p>【Practical and Efficient Design】: The Halloween Cauldron Oil Diffuser is ideal for burning fragrance oil and aroma wax tarts, ensuring longer burn times and enhancing the ambience of your room.</p><p>【High-quality Materials】: The Cauldron Wax Melt Burner, crafted from top-notch ceramic materials with a sleek matte finish, boasts a unique cauldron pot design and is straightforward to use.</p><p>【Stylish Room Decor】: The Hanging Cauldron Wax Burner, with its ample capacity and well-designed opening, adds an elegant and appealing touch, perfect for enhancing your living space.</p><p>【Excellent Gift Choice】: The Witch Cauldron Wax Warmer is a superb gift option for occasions like weddings, housewarmings, birthdays, Mother's Day, Halloween, and more.</p><p>【Versatile Use】: The Witch Cauldron Oil Burner is designed to diffuse a refreshing aroma throughout your space. It's perfect for storing essential oils and can be heated using a standard tea light.</p>",
    "productType": "Home Fragrance",
    "tags": [
      "Home Fragrance"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0BY8LY757/1.webp",
        "altText": "Hanging Pagan Cauldron Oil Burner, Black Wax Warmer Aroma Diffuser, with Handle, for Essential Fragrance Wax Melts, Enchanting Witches' Home Decor Element.",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BY8LY757/2.webp",
        "altText": "Hanging Pagan Cauldron Oil Burner, Black Wax Warmer Aroma Diffuser, with Handle, for Essential Fragrance Wax Melts, Enchanting Witches' Home Decor Element.",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BY8LY757/3.webp",
        "altText": "Hanging Pagan Cauldron Oil Burner, Black Wax Warmer Aroma Diffuser, with Handle, for Essential Fragrance Wax Melts, Enchanting Witches' Home Decor Element.",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BY8LY757/4.webp",
        "altText": "Hanging Pagan Cauldron Oil Burner, Black Wax Warmer Aroma Diffuser, with Handle, for Essential Fragrance Wax Melts, Enchanting Witches' Home Decor Element.",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0BY8LY757/5.webp",
        "altText": "Hanging Pagan Cauldron Oil Burner, Black Wax Warmer Aroma Diffuser, with Handle, for Essential Fragrance Wax Melts, Enchanting Witches' Home Decor Element.",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0BY8LY757",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0BY8LY757"
  },
{
    "id": "makimoo-B0CXDZF2WQ",
    "asin": "B0CXDZF2WQ",
    "title": "Makimoo Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
    "handle": "set-of-4-outdoor-dining-chair-cushions-comfort-patio-seating-b0cxdzf2wq",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching. Specially treated fabric: water repellent, oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching</p><p>Specially treated fabric: water repellent, oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.50 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0CXDZF2WQ/1.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/2.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/3.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/4.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/5.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/6.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/7.webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-1464-Commercial lifestyle product photography....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-3315-Editorial lifestyle product image, set o....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-3427-Warm homely lifestyle photograph, 2 oran....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-3473-Editorial lifestyle product image, set o....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-3850-Commercial lifestyle product photography....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-4818-Editorial lifestyle product image, set o....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-5057-Warm homely lifestyle photograph, 2 oran....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-5645-Editorial lifestyle product image, set o....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-7671-Commercial lifestyle product photography....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-8340-Warm homely lifestyle photograph, 2 oran....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-8424-Warm homely lifestyle photograph, 2 oran....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-04-9090-Commercial lifestyle product photography....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-1025-Aesthetic lifestyle commercial photograp....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-4529-Lifestyle product photography, set of 4 ....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-5075-Commercial product photography, set of 4....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-5319-Commercial product photography, set of 4....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-5926-Aesthetic lifestyle commercial photograp....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-6913-Lifestyle product photography, set of 4 ....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-6914-Commercial product photography, set of 4....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-7817-Lifestyle product photography, set of 4 ....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-8460-Commercial product photography, set of 4....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0CXDZF2WQ/jimeng-2026-04-06-8564-Lifestyle product photography, set of 4 ....webp",
        "altText": "Set of 4 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper, (4, Orange)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0CXDZF2WQ",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0CXDZF2WQ"
  },
{
    "id": "makimoo-B0D5DNWX8J",
    "asin": "B0D5DNWX8J",
    "title": "Makimoo Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
    "handle": "set-of-2-outdoor-dining-chair-cushions-comfort-patio-seating-b0d5dnwx8j",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Effortlessly enhancing the looks of your home/garden, our cushions for outdoor furniture come in a range of simple yet vibrant colors</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0D5DNWX8J/1.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D5DNWX8J/2.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D5DNWX8J/3.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D5DNWX8J/4.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D5DNWX8J/5.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D5DNWX8J/6.webp",
        "altText": "Set of 2 Outdoor Dining Chair Cushions, Comfort Patio Seating Cushions, 44 x21x4.5 inch, Single Welt and Zipper (Blue and Red Leaves)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0D5DNWX8J",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0D5DNWX8J"
  },
{
    "id": "makimoo-B0D9LH1Y55",
    "asin": "B0D9LH1Y55",
    "title": "Makimoo Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
    "handle": "original-greek-pepper-mill-european-style-salt-and-pepper-gr-b0d9lh1y55",
    "description": "European Artisanal Design: Inspired by the coffee mills used by Greek soldiers in the early 20th century, this pepper mill boasts a stable flanged base and a robust all-metal body. It serves as both a functional and aesthetically pleasing addition to your collection of seasoning and spice tools.. Elevated Flavor and Aroma: The pepper mill grinder is designed to meticulously break down each peppercorn, unlocking their fullest flavor and aroma potential. You can customize your preferred texture, whether coarse or fine, thanks to the adjustable steel grinding mechanism.. Specifications: Crafted by hand, this salt grinder stands at a height of 9 inches, with a maximum base width of 2.25 inches.. Simple Assembly: Assembling your new peppercorn grinder is a straightforward process. Begin by unscrewing the nut located at the top of the mill to remove the lid. Next, extract the handle, reattach the lid, position the handle on top, and securely fasten the nut.. Hand Made: This high-quality piece is handmade and crafted with precision. It is an authentic embodiment of European style that will enhance the aesthetic of your kitchen.",
    "descriptionHtml": "<p>European Artisanal Design: Inspired by the coffee mills used by Greek soldiers in the early 20th century, this pepper mill boasts a stable flanged base and a robust all-metal body. It serves as both a functional and aesthetically pleasing addition to your collection of seasoning and spice tools.</p><p>Elevated Flavor and Aroma: The pepper mill grinder is designed to meticulously break down each peppercorn, unlocking their fullest flavor and aroma potential. You can customize your preferred texture, whether coarse or fine, thanks to the adjustable steel grinding mechanism.</p><p>Specifications: Crafted by hand, this salt grinder stands at a height of 9 inches, with a maximum base width of 2.25 inches.</p><p>Simple Assembly: Assembling your new peppercorn grinder is a straightforward process. Begin by unscrewing the nut located at the top of the mill to remove the lid. Next, extract the handle, reattach the lid, position the handle on top, and securely fasten the nut.</p><p>Hand Made: This high-quality piece is handmade and crafted with precision. It is an authentic embodiment of European style that will enhance the aesthetic of your kitchen.</p>",
    "productType": "Others",
    "tags": [
      "Others"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0D9LH1Y55/1.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D9LH1Y55/2.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D9LH1Y55/3.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D9LH1Y55/4.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D9LH1Y55/5.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D9LH1Y55/6.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0D9LH1Y55/7.webp",
        "altText": "Original Greek Pepper Mill, European Style Salt and Pepper Grinder, 9-Inch (Brass)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0D9LH1Y55",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0D9LH1Y55"
  },
{
    "id": "makimoo-B0F1XFWZVY",
    "asin": "B0F1XFWZVY",
    "title": "Makimoo Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
    "handle": "set-of-2-high-back-tufted-outdoor-chair-cushion-44-x-21-inch-b0f1xfwzvy",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F1XFWZVY/1.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/2.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/3.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/4.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/5.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/6.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/jimeng-2026-04-02-1642-Photorealistic commercial product photog....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/jimeng-2026-04-02-2138-Photorealistic lifestyle commercial phot....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/jimeng-2026-04-02-6642-Photorealistic lifestyle product photogr....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/jimeng-2026-04-02-6913-Photorealistic lifestyle commercial phot....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XFWZVY/jimeng-2026-04-02-9328-Photorealistic lifestyle commercial phot....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Navy Blue)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F1XFWZVY",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F1XFWZVY"
  },
{
    "id": "makimoo-B0F1XMTYNC",
    "asin": "B0F1XMTYNC",
    "title": "Makimoo Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
    "handle": "set-of-2-high-back-tufted-outdoor-chair-cushion-44-x-21-inch-b0f1xmtync",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F1XMTYNC/1.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/2.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/3.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/4.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/5.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/6.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-1883-Warm lifestyle commercial product shot, ....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-2400-Cinematic commercial product photography....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-2946-Cinematic commercial product photography....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-5495-Photorealistic commercial product photog....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-5684-Photorealistic commercial product photog....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-6399-Cinematic commercial product photography....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-7442-Photorealistic commercial product photog....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-7612-Photorealistic commercial product photog....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-8196-Cinematic commercial product photography....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XMTYNC/jimeng-2026-04-02-8227-Warm lifestyle commercial product shot, ....webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Dark Green)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F1XMTYNC",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F1XMTYNC"
  },
{
    "id": "makimoo-B0F1XS27XS",
    "asin": "B0F1XS27XS",
    "title": "Makimoo Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
    "handle": "set-of-2-high-back-tufted-outdoor-chair-cushion-44-x-21-inch-b0f1xs27xs",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F1XS27XS/1.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/2.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/3.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/4.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/5.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/6.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/7.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/8.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS27XS/9.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Angola Red)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F1XS27XS",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F1XS27XS"
  },
{
    "id": "makimoo-B0F1XS7VKY",
    "asin": "B0F1XS7VKY",
    "title": "Makimoo Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Coffee Brown)",
    "handle": "set-of-2-high-back-tufted-outdoor-chair-cushion-44-x-21-inch-b0f1xs7vky",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 44 x 21x4.5 inch ( (LxWxH); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F1XS7VKY/1.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Coffee Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS7VKY/2.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Coffee Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS7VKY/3.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Coffee Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS7VKY/5.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Coffee Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1XS7VKY/6.webp",
        "altText": "Set of 2 High Back Tufted Outdoor Chair Cushion, 44 x 21 Inch, Water Repellent, Outdoor Dining Chair Cushions with Ties, Patio Seating Cushions for Garden Patio Furniture (Coffee Brown)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F1XS7VKY",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F1XS7VKY"
  },
{
    "id": "makimoo-B0F1Y4J48T",
    "asin": "B0F1Y4J48T",
    "title": "Makimoo 2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Green & Brown)",
    "handle": "2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-water-re-b0f1y4j48t",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 17 x17 Inch ( (LxW); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 17 x17 Inch ( (LxW); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F1Y4J48T/1.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Green & Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y4J48T/2.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Green & Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y4J48T/3.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Green & Brown)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y4J48T/4.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Green & Brown)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F1Y4J48T",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F1Y4J48T"
  },
{
    "id": "makimoo-B0F1Y91HPR",
    "asin": "B0F1Y91HPR",
    "title": "Makimoo 2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
    "handle": "2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-water-re-b0f1y91hpr",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas for garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 18.5 Inch in diameters; allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas for garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 18.5 Inch in diameters; allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F1Y91HPR/1.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y91HPR/2.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y91HPR/3.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y91HPR/4.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y91HPR/jimeng-2026-04-02-1125-Warm photorealistic lifestyle product ph....webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0F1Y91HPR/jimeng-2026-04-02-5812-Photorealistic commercial lifestyle prod....webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, 18.5-Inch, Dining Chair Cushion, Set of 2 (Dark Green)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F1Y91HPR",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F1Y91HPR"
  },
{
    "id": "makimoo-B0F62XRB55",
    "asin": "B0F62XRB55",
    "title": "Makimoo Throw Pillow Inserts 35 x 35cm (14\" x 14\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
    "handle": "throw-pillow-inserts-35-x-35cm-14-x-14-cushion-inserts-hollo-b0f62xrb55",
    "description": "PACKAGE CONTENTS: You will recPIeive a package containing two 14x14 Inch Throw Pillow inserts .. GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.. VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.. EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.. CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.",
    "descriptionHtml": "<p>PACKAGE CONTENTS: You will recPIeive a package containing two 14x14 Inch Throw Pillow inserts .</p><p>GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.</p><p>VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.</p><p>EASY WASHING: Hand wash the cover or using a gentle cycle for machine washing, followed by low tumble dry. Please avoid ironing the cover.</p><p>CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0F62XRB55/studio-main.webp",
        "altText": "Throw Pillow Inserts 35 x 35cm (14\" x 14\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0F62XRB55/scene.webp",
        "altText": "Throw Pillow Inserts 35 x 35cm (14\" x 14\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0F62XRB55/studio-side.webp",
        "altText": "Throw Pillow Inserts 35 x 35cm (14\" x 14\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/B0F62XRB55/studio-filling.webp",
        "altText": "Throw Pillow Inserts 35 x 35cm (14\" x 14\"), Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (Pack of 2)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0F62XRB55",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0F62XRB55"
  },
{
    "id": "makimoo-B0FNQRRV78",
    "asin": "B0FNQRRV78",
    "title": "Makimoo 2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
    "handle": "2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-water-re-b0fnqrrv78",
    "description": "Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture. Specially treated fabric: Water repellent,oil repellent, UV resistant. Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric. Suitable for indoor or outdoor use; spot clean only; choice of color/pattern. Measure 17 x17 Inch ( (LxW); allow up to 72 hours for cushion to fully expand",
    "descriptionHtml": "<p>Outdoor/patio cushion made of durable 100% polyester canvas with ties for attaching to garden/patio furniture</p><p>Specially treated fabric: Water repellent,oil repellent, UV resistant</p><p>Overstuffed for extra comfort and longevity; filling material uses 100% outdoor polyester fabric</p><p>Suitable for indoor or outdoor use; spot clean only; choice of color/pattern</p><p>Measure 17 x17 Inch ( (LxW); allow up to 72 hours for cushion to fully expand</p>",
    "productType": "Dining",
    "tags": [
      "Dining"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0FNQRRV78/1.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/2.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/3.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/4.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/5.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/6.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/7.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0FNQRRV78/8.webp",
        "altText": "2-Pack Outdoor/Indoor Wicker Patio Seat Cushion Pad, Water Repellent, Dining Chair Cushion, with Ties 17 x 17, Set of 2 (Blue & Red)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0FNQRRV78",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0FNQRRV78"
  },
{
    "id": "makimoo-B0G6M3F7CY",
    "asin": "B0G6M3F7CY",
    "title": "Makimoo Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (12x20 Inch)",
    "handle": "throw-pillow-inserts-pack-of-2-cushion-inserts-hollowfibre-f-b0g6m3f7cy",
    "description": "PACKAGE CONTENTS: You will receive a package containing two 12x20 Inch Throw Pillow inserts .. GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.. VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.. CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use. Report an issue with this product",
    "descriptionHtml": "<p>PACKAGE CONTENTS: You will receive a package containing two 12x20 Inch Throw Pillow inserts .</p><p>GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.</p><p>VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.</p><p>CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use. Report an issue with this product</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0G6M3F7CY/jimeng-2026-03-18-9847-【跨境爆款首选·热带风户外庭院场景】 Commercial e-commerce....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (12x20 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6M3F7CY/jimeng-2026-03-18-9988-【跨境爆款首选·热带风户外庭院场景】 Commercial e-commerce....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (12x20 Inch)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0G6M3F7CY",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0G6M3F7CY"
  },
{
    "id": "makimoo-B0G6MPTVFD",
    "asin": "B0G6MPTVFD",
    "title": "Makimoo Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
    "handle": "throw-pillow-inserts-pack-of-2-cushion-inserts-hollowfibre-f-b0g6mptvfd",
    "description": "PACKAGE CONTENTS: You will receive a package containing two 18x18 Inch Throw Pillow inserts .. GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.. VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.. CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use. Report an issue with this product",
    "descriptionHtml": "<p>PACKAGE CONTENTS: You will receive a package containing two 18x18 Inch Throw Pillow inserts .</p><p>GREAT QUALITY: Our Throw Pillow inserts are made of soft and comfortable fabric with hollowfibre filling.</p><p>VERSATILE USAGE：Our Throw Pillow inserts are suitable for a variety of settings, including sofas, beds, couches, cars, chairs, and bay windows.</p><p>CARE INSTRUCTIONS: Take out the Throw Pillow inserts gently from the package, do not pull forcefully. Pad the inserts repeatly until they bounce back to original form before use. Report an issue with this product</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/B0G6MPTVFD/1.webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/2.webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/4.webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-2037-Warm home aesthetic photography, main su....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-3365-Warm home aesthetic photography, main su....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-3997-提示词 3：【高级感种草・侘寂风书房场景 _ 极简高级英文描述】 Premium....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-4435-Warm home aesthetic photography, main su....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-4528-Warm home aesthetic photography, main su....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-5831-Commercial e-commerce product photograph....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-7104-Warm home aesthetic photography, main su....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-7939-提示词 3：【高级感种草・侘寂风书房场景 _ 极简高级英文描述】 Premium....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-17-8695-提示词 3：【高级感种草・侘寂风书房场景 _ 极简高级英文描述】 Premium....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-18-3610-【跨境爆款首选·热带风户外庭院场景】 Commercial e-commerce....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-18-5290-【跨境爆款首选·热带风户外庭院场景】 Commercial e-commerce....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-18-7632-【氛围感种草·度假风卧室床头场景】 Premium warm lifestyle....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-1297-Commercial lifestyle photography, photor....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-2290-Commercial lifestyle photography, photor....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-2352-Lifestyle product photography, ultra-rea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-2671-Commercial product photography, photorea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-4302-Commercial product photography, photorea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-4416-Lifestyle product photography, ultra-rea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-4726-Commercial product photography, photorea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-5158-Commercial product photography, photorea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-5278-Commercial lifestyle photography, photor....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-5503-2 pieces of plump white rectangular diam....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-6098-Lifestyle product photography, ultra-rea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-21-8741-Lifestyle product photography, ultra-rea....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-1726-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-2240-Ultra-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-2489-Ultra-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-3081-Warm photorealistic lifestyle shot, 2 wh....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-4001-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-4075-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-4079-Warm photorealistic lifestyle shot, 2 wh....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-5714-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-7029-Ultra-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-7148-Ultra-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-7785-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-9232-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-9330-Photorealistic commercial product photog....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-22-9924-Warm photorealistic lifestyle shot, 2 wh....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-1276-Hyper-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-4564-Photorealistic professional commercial p....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-5427-Hyper-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-6175-Photorealistic professional commercial p....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-6849-Hyper-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-9076-Photorealistic professional commercial p....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      },
      {
        "url": "/images/products/B0G6MPTVFD/jimeng-2026-03-26-9965-Hyper-realistic commercial product photo....webp",
        "altText": "Throw Pillow Inserts Pack of 2, Cushion Inserts, Hollowfibre Filling for Sofa, Bedding Cushion Pads (18x18 Inch)",
        "width": 800,
        "height": 800
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "49.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-B0G6MPTVFD",
        "title": "Default Title",
        "price": {
          "amount": "49.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": []
      }
    ],
    "amazonUrl": "https://www.amazon.com/dp/B0G6MPTVFD"
  },
{
    "id": "makimoo-MK-PC-CORD-CARAMEL",
    "asin": "MK-PC-CORD-CARAMEL",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Caramel)",
    "handle": "corduroy-pillow-covers-caramel-40x40-mk-pc-cord-caramel",
    "description": "Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Caramel, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Caramel tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Caramel, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Caramel tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-CARAMEL/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Caramel)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CARAMEL/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Caramel)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CARAMEL/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Caramel)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-CARAMEL",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-CARAMEL-45",
    "asin": "MK-PC-CORD-CARAMEL-45",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Caramel)",
    "handle": "corduroy-pillow-covers-caramel-45x45-mk-pc-cord-caramel-45",
    "description": "Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Caramel, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Caramel tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Caramel, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Caramel tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-CARAMEL-45/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Caramel)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CARAMEL-45/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Caramel)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CARAMEL-45/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Caramel)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-CARAMEL-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-DUSTYROSE",
    "asin": "MK-PC-CORD-DUSTYROSE",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
    "handle": "corduroy-pillow-covers-dustyrose-40x40-mk-pc-cord-dustyrose",
    "description": "Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-DUSTYROSE/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYROSE/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYROSE/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-DUSTYROSE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-DUSTYROSE-45",
    "asin": "MK-PC-CORD-DUSTYROSE-45",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
    "handle": "corduroy-pillow-covers-dustyrose-45x45-mk-pc-cord-dustyrose-45",
    "description": "Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-DUSTYROSE-45/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYROSE-45/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYROSE-45/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-DUSTYROSE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-OLIVE",
    "asin": "MK-PC-CORD-OLIVE",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Olive)",
    "handle": "corduroy-pillow-covers-olive-40x40-mk-pc-cord-olive",
    "description": "Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Olive, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Olive tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Olive, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Olive tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-OLIVE/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Olive)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-OLIVE/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Olive)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-OLIVE/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Olive)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-OLIVE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-OLIVE-45",
    "asin": "MK-PC-CORD-OLIVE-45",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Olive)",
    "handle": "corduroy-pillow-covers-olive-45x45-mk-pc-cord-olive-45",
    "description": "Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Olive, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Olive tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Olive, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Olive tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-OLIVE-45/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Olive)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-OLIVE-45/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Olive)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-OLIVE-45/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Olive)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-OLIVE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-DUSTYBLUE",
    "asin": "MK-PC-CORD-DUSTYBLUE",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
    "handle": "corduroy-pillow-covers-dustyblue-40x40-mk-pc-cord-dustyblue",
    "description": "Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-DUSTYBLUE/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYBLUE/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYBLUE/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-DUSTYBLUE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-DUSTYBLUE-45",
    "asin": "MK-PC-CORD-DUSTYBLUE-45",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
    "handle": "corduroy-pillow-covers-dustyblue-45x45-mk-pc-cord-dustyblue-45",
    "description": "Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-DUSTYBLUE-45/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYBLUE-45/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-DUSTYBLUE-45/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-DUSTYBLUE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-CHARCOAL",
    "asin": "MK-PC-CORD-CHARCOAL",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Charcoal)",
    "handle": "corduroy-pillow-covers-charcoal-40x40-mk-pc-cord-charcoal",
    "description": "Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Charcoal, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Charcoal tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 40 x 40 cm throw pillow covers in Charcoal, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Charcoal tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-CHARCOAL/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Charcoal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CHARCOAL/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Charcoal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CHARCOAL/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Charcoal)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-CHARCOAL",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CORD-CHARCOAL-45",
    "asin": "MK-PC-CORD-CHARCOAL-45",
    "title": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Charcoal)",
    "handle": "corduroy-pillow-covers-charcoal-45x45-mk-pc-cord-charcoal-45",
    "description": "Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Charcoal, ready to refresh your sofa, couch or bed. Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space. Muted Ins-Style Color: A low-saturation Charcoal tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Corduroy Covers: You receive two matching 45 x 45 cm throw pillow covers in Charcoal, ready to refresh your sofa, couch or bed.</p><p>Soft Ribbed Corduroy: The fine-wale corduroy fabric has a velvety matte texture with subtle vertical stripes, adding cozy depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Charcoal tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CORD-CHARCOAL-45/1.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Charcoal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CHARCOAL-45/2.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Charcoal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CORD-CHARCOAL-45/3.webp",
        "altText": "Makimoo Corduroy Throw Pillow Covers Set of 2, Soft Ribbed Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Charcoal)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CORD-CHARCOAL-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-SAGE",
    "asin": "MK-PC-CTN-SAGE",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
    "handle": "cotton-like-pillow-covers-sage-40x40-mk-pc-ctn-sage",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-SAGE/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-SAGE/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-SAGE/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-SAGE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-SAGE-45",
    "asin": "MK-PC-CTN-SAGE-45",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
    "handle": "cotton-like-pillow-covers-sage-45x45-mk-pc-ctn-sage-45",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-SAGE-45/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-SAGE-45/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-SAGE-45/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-SAGE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-CREAM",
    "asin": "MK-PC-CTN-CREAM",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Cream)",
    "handle": "cotton-like-pillow-covers-cream-40x40-mk-pc-ctn-cream",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Cream, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Cream tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Cream, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Cream tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-CREAM/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Cream)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-CREAM/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Cream)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-CREAM/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Cream)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-CREAM",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-CREAM-45",
    "asin": "MK-PC-CTN-CREAM-45",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Cream)",
    "handle": "cotton-like-pillow-covers-cream-45x45-mk-pc-ctn-cream-45",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Cream, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Cream tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Cream, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Cream tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-CREAM-45/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Cream)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-CREAM-45/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Cream)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-CREAM-45/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Cream)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-CREAM-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-BLUSH",
    "asin": "MK-PC-CTN-BLUSH",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Blush)",
    "handle": "cotton-like-pillow-covers-blush-40x40-mk-pc-ctn-blush",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Blush, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Blush tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Blush, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Blush tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-BLUSH/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Blush)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-BLUSH/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Blush)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-BLUSH/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Blush)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-BLUSH",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-BLUSH-45",
    "asin": "MK-PC-CTN-BLUSH-45",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Blush)",
    "handle": "cotton-like-pillow-covers-blush-45x45-mk-pc-ctn-blush-45",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Blush, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Blush tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Blush, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Blush tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-BLUSH-45/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Blush)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-BLUSH-45/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Blush)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-BLUSH-45/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Blush)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-BLUSH-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-DUSTYBLUE",
    "asin": "MK-PC-CTN-DUSTYBLUE",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
    "handle": "cotton-like-pillow-covers-dustyblue-40x40-mk-pc-ctn-dustyblue",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-DUSTYBLUE/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-DUSTYBLUE/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-DUSTYBLUE/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-DUSTYBLUE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-DUSTYBLUE-45",
    "asin": "MK-PC-CTN-DUSTYBLUE-45",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
    "handle": "cotton-like-pillow-covers-dustyblue-45x45-mk-pc-ctn-dustyblue-45",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Blue, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-DUSTYBLUE-45/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-DUSTYBLUE-45/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-DUSTYBLUE-45/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-DUSTYBLUE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-LIGHTGREY",
    "asin": "MK-PC-CTN-LIGHTGREY",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Light Grey)",
    "handle": "cotton-like-pillow-covers-lightgrey-40x40-mk-pc-ctn-lightgrey",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Light Grey, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Light Grey tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 40 x 40 cm throw pillow covers in Light Grey, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Light Grey tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-LIGHTGREY/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Light Grey)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-LIGHTGREY/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Light Grey)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-LIGHTGREY/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Light Grey)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-LIGHTGREY",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-CTN-LIGHTGREY-45",
    "asin": "MK-PC-CTN-LIGHTGREY-45",
    "title": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Light Grey)",
    "handle": "cotton-like-pillow-covers-lightgrey-45x45-mk-pc-ctn-lightgrey-45",
    "description": "Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Light Grey, ready to refresh your sofa, couch or bed. Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin. Muted Ins-Style Color: A low-saturation Light Grey tone that layers beautifully with neutrals like sage, cream and soft grey. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Cotton-Like Covers: You receive two matching 45 x 45 cm throw pillow covers in Light Grey, ready to refresh your sofa, couch or bed.</p><p>Soft Washed Cotton-Like Fabric: A finely woven matte cotton-feel fabric with a relaxed, slightly textured finish that is gentle on skin.</p><p>Muted Ins-Style Color: A low-saturation Light Grey tone that layers beautifully with neutrals like sage, cream and soft grey.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the breathable fabric stays soft wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-CTN-LIGHTGREY-45/1.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Light Grey)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-LIGHTGREY-45/2.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Light Grey)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-CTN-LIGHTGREY-45/3.webp",
        "altText": "Makimoo Cotton-Like Throw Pillow Covers Set of 2, Soft Textured Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Light Grey)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-CTN-LIGHTGREY-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-CUSHION-CORD-CREAM",
    "asin": "MK-CUSHION-CORD-CREAM",
    "title": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Cream)",
    "handle": "corduroy-chair-cushions-cream-95x45-mk-cushion-cord-cream",
    "description": "Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers. Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time. Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place. Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons. Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.",
    "descriptionHtml": "<p>Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers.</p><p>Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time.</p><p>Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place.</p><p>Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons.</p><p>Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-CUSHION-CORD-CREAM/1.webp",
        "altText": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Cream)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "39.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-CUSHION-CORD-CREAM",
        "title": "Default Title",
        "price": {
          "amount": "39.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-CUSHION-CORD-DUSTYROSE",
    "asin": "MK-CUSHION-CORD-DUSTYROSE",
    "title": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Dusty Rose)",
    "handle": "corduroy-chair-cushions-dusty-rose-95x45-mk-cushion-cord-dustyrose",
    "description": "Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers. Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time. Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place. Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons. Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.",
    "descriptionHtml": "<p>Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers.</p><p>Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time.</p><p>Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place.</p><p>Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons.</p><p>Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-CUSHION-CORD-DUSTYROSE/1.webp",
        "altText": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "39.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-CUSHION-CORD-DUSTYROSE",
        "title": "Default Title",
        "price": {
          "amount": "39.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-CUSHION-CORD-OLIVE",
    "asin": "MK-CUSHION-CORD-OLIVE",
    "title": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Olive)",
    "handle": "corduroy-chair-cushions-olive-95x45-mk-cushion-cord-olive",
    "description": "Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers. Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time. Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place. Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons. Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.",
    "descriptionHtml": "<p>Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers.</p><p>Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time.</p><p>Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place.</p><p>Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons.</p><p>Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-CUSHION-CORD-OLIVE/1.webp",
        "altText": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Olive)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "39.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-CUSHION-CORD-OLIVE",
        "title": "Default Title",
        "price": {
          "amount": "39.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-CUSHION-CORD-DUSTYBLUE",
    "asin": "MK-CUSHION-CORD-DUSTYBLUE",
    "title": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Dusty Blue)",
    "handle": "corduroy-chair-cushions-dusty-blue-95x45-mk-cushion-cord-dustyblue",
    "description": "Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers. Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time. Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place. Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons. Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.",
    "descriptionHtml": "<p>Set of 2 High-Back Corduroy Cushions: Two matching chair pads combine a tall backrest with a generously padded seat, offering consistent comfort for dining chairs, patio seating, or garden loungers.</p><p>Thick, Tufted Corduroy Cover: The ribbed corduroy fabric adds subtle texture and a soft hand-feel, while the deep button tufting helps the fill stay evenly distributed across the back and seat over time.</p><p>Secure Ties for a Neat Fit: Four attached fabric ties let you fasten the cushion to the chair frame at the top and sides, helping keep the pad in place.</p><p>Plush Support for Back and Seat: Filled with resilient polyester padding, the cushion cradles your lower back, spine, and hips to reduce pressure during long meals or relaxing afternoons.</p><p>Versatile 95 x 45cm Size: Works well with rattan, wood, and metal high-back chairs; allow up to 72 hours for the cushion to fully expand.</p>",
    "productType": "Cushions",
    "tags": [
      "Cushions"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-CUSHION-CORD-DUSTYBLUE/1.webp",
        "altText": "Makimoo 2 Pack Chair Cushions With Backrest And Seat, Soft Tufted Corduroy High Back Dining Chair Pads With Ties For Indoor Outdoor Patio Garden Use, 95 x 45 cm (Dusty Blue)",
        "width": 1200,
        "height": 1200
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "39.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-CUSHION-CORD-DUSTYBLUE",
        "title": "Default Title",
        "price": {
          "amount": "39.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-WHITE-45",
    "asin": "MK-PC-BOUCLE-WHITE-45",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
    "handle": "boucle-pillow-covers-white-45x45-mk-pc-boucle-white-45",
    "description": "Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in White, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation White tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in White, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation White tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE-45/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (White)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-WHITE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-OATMEAL-45",
    "asin": "MK-PC-BOUCLE-OATMEAL-45",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
    "handle": "boucle-pillow-covers-oatmeal-45x45-mk-pc-boucle-oatmeal-45",
    "description": "Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in Oatmeal, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation Oatmeal tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in Oatmeal, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Oatmeal tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL-45/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-OATMEAL-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-DUSTYROSE-45",
    "asin": "MK-PC-BOUCLE-DUSTYROSE-45",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
    "handle": "boucle-pillow-covers-dustyrose-45x45-mk-pc-boucle-dustyrose-45",
    "description": "Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE-45/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-DUSTYROSE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-SAGE-45",
    "asin": "MK-PC-BOUCLE-SAGE-45",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
    "handle": "boucle-pillow-covers-sage-45x45-mk-pc-boucle-sage-45",
    "description": "Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 45 x 45 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE-45/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 45 x 45 cm (Sage)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-SAGE-45",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-WHITE",
    "asin": "MK-PC-BOUCLE-WHITE",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
    "handle": "boucle-pillow-covers-white-40x40-mk-pc-boucle-white",
    "description": "Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in White, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation White tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in White, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation White tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-WHITE/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (White)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-WHITE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-OATMEAL",
    "asin": "MK-PC-BOUCLE-OATMEAL",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
    "handle": "boucle-pillow-covers-oatmeal-40x40-mk-pc-boucle-oatmeal",
    "description": "Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in Oatmeal, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation Oatmeal tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in Oatmeal, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Oatmeal tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-OATMEAL/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Oatmeal)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-OATMEAL",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-DUSTYROSE",
    "asin": "MK-PC-BOUCLE-DUSTYROSE",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
    "handle": "boucle-pillow-covers-dustyrose-40x40-mk-pc-boucle-dustyrose",
    "description": "Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in Dusty Rose, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-DUSTYROSE/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Dusty Rose)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-DUSTYROSE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-PC-BOUCLE-SAGE",
    "asin": "MK-PC-BOUCLE-SAGE",
    "title": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
    "handle": "boucle-pillow-covers-sage-40x40-mk-pc-boucle-sage",
    "description": "Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed. Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space. Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like cream, beige and warm brown. Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing. Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.",
    "descriptionHtml": "<p>Set of 2 Boucle Covers: You receive two matching 40 x 40 cm throw pillow covers in Sage, ready to refresh your sofa, couch or bed.</p><p>Soft Teddy Boucle Fabric: A plush boucle (teddy fleece) fabric with a cozy curled texture that adds warmth and depth to any space.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers beautifully with neutrals like cream, beige and warm brown.</p><p>Hidden Zipper Closure: A smooth concealed zipper keeps the look clean and makes the covers easy to remove for washing.</p><p>Easy Care: Machine washable on a gentle cycle; the durable fabric keeps its texture and color wash after wash. Inserts not included.</p>",
    "productType": "Pillows",
    "tags": [
      "Pillows"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/1.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      }
    ,
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/2.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/3.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/4.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/5.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/6.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      },
      {
        "url": "/images/products/MK-PC-BOUCLE-SAGE/7.webp",
        "altText": "Makimoo Boucle Throw Pillow Covers Set of 2, Soft Teddy Fleece Square Cushion Cases for Sofa Couch Bed, 40 x 40 cm (Sage)",
        "width": 1200,
        "height": 1200
      }],
    "priceRange": {
      "minVariantPrice": {
        "amount": "19.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-PC-BOUCLE-SAGE",
        "title": "Default Title",
        "price": {
          "amount": "19.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-CREAM-12X12",
    "asin": "MK-TOWEL-LSC-CREAM-12X12",
    "title": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Cream)",
    "handle": "long-staple-cotton-towel-cream-12x12-mk-towel-lsc-cream-12x12",
    "description": "One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Cream — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Cream — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-CREAM-12X12/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Cream)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-CREAM-12X12/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Cream)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "12.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-CREAM-12X12",
        "title": "Default Title",
        "price": {
          "amount": "12.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-CREAM-20X30",
    "asin": "MK-TOWEL-LSC-CREAM-20X30",
    "title": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Cream)",
    "handle": "long-staple-cotton-towel-cream-20x30-mk-towel-lsc-cream-20x30",
    "description": "One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Cream — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Cream — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-CREAM-20X30/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Cream)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-CREAM-20X30/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Cream)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "26.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-CREAM-20X30",
        "title": "Default Title",
        "price": {
          "amount": "26.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-CREAM-30X56",
    "asin": "MK-TOWEL-LSC-CREAM-30X56",
    "title": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Cream)",
    "handle": "long-staple-cotton-towel-cream-30x56-mk-towel-lsc-cream-30x56",
    "description": "One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Cream — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Cream — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-CREAM-30X56/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Cream)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-CREAM-30X56/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Cream)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "44.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-CREAM-30X56",
        "title": "Default Title",
        "price": {
          "amount": "44.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-CREAM-40X70",
    "asin": "MK-TOWEL-LSC-CREAM-40X70",
    "title": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Cream)",
    "handle": "long-staple-cotton-towel-cream-40x70-mk-towel-lsc-cream-40x70",
    "description": "One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Cream — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Cream — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Cream tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-CREAM-40X70/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Cream)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-CREAM-40X70/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Cream)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "69.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-CREAM-40X70",
        "title": "Default Title",
        "price": {
          "amount": "69.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-OATMEAL-12X12",
    "asin": "MK-TOWEL-LSC-OATMEAL-12X12",
    "title": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Oatmeal)",
    "handle": "long-staple-cotton-towel-oatmeal-12x12-mk-towel-lsc-oatmeal-12x12",
    "description": "One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Oatmeal — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Oatmeal — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-OATMEAL-12X12/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-OATMEAL-12X12/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Oatmeal)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "12.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-OATMEAL-12X12",
        "title": "Default Title",
        "price": {
          "amount": "12.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-OATMEAL-20X30",
    "asin": "MK-TOWEL-LSC-OATMEAL-20X30",
    "title": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Oatmeal)",
    "handle": "long-staple-cotton-towel-oatmeal-20x30-mk-towel-lsc-oatmeal-20x30",
    "description": "One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Oatmeal — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Oatmeal — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-OATMEAL-20X30/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-OATMEAL-20X30/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Oatmeal)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "26.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-OATMEAL-20X30",
        "title": "Default Title",
        "price": {
          "amount": "26.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-OATMEAL-30X56",
    "asin": "MK-TOWEL-LSC-OATMEAL-30X56",
    "title": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Oatmeal)",
    "handle": "long-staple-cotton-towel-oatmeal-30x56-mk-towel-lsc-oatmeal-30x56",
    "description": "One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Oatmeal — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Oatmeal — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-OATMEAL-30X56/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-OATMEAL-30X56/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Oatmeal)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "44.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-OATMEAL-30X56",
        "title": "Default Title",
        "price": {
          "amount": "44.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-OATMEAL-40X70",
    "asin": "MK-TOWEL-LSC-OATMEAL-40X70",
    "title": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Oatmeal)",
    "handle": "long-staple-cotton-towel-oatmeal-40x70-mk-towel-lsc-oatmeal-40x70",
    "description": "One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Oatmeal — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Oatmeal — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Oatmeal tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-OATMEAL-40X70/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Oatmeal)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-OATMEAL-40X70/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Oatmeal)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "69.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-OATMEAL-40X70",
        "title": "Default Title",
        "price": {
          "amount": "69.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-SAGE-12X12",
    "asin": "MK-TOWEL-LSC-SAGE-12X12",
    "title": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Sage)",
    "handle": "long-staple-cotton-towel-sage-12x12-mk-towel-lsc-sage-12x12",
    "description": "One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Sage — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Sage — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-SAGE-12X12/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Sage)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-SAGE-12X12/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Sage)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "12.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-SAGE-12X12",
        "title": "Default Title",
        "price": {
          "amount": "12.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-SAGE-20X30",
    "asin": "MK-TOWEL-LSC-SAGE-20X30",
    "title": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Sage)",
    "handle": "long-staple-cotton-towel-sage-20x30-mk-towel-lsc-sage-20x30",
    "description": "One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Sage — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Sage — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-SAGE-20X30/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Sage)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-SAGE-20X30/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Sage)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "26.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-SAGE-20X30",
        "title": "Default Title",
        "price": {
          "amount": "26.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-SAGE-30X56",
    "asin": "MK-TOWEL-LSC-SAGE-30X56",
    "title": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Sage)",
    "handle": "long-staple-cotton-towel-sage-30x56-mk-towel-lsc-sage-30x56",
    "description": "One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Sage — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Sage — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-SAGE-30X56/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Sage)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-SAGE-30X56/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Sage)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "44.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-SAGE-30X56",
        "title": "Default Title",
        "price": {
          "amount": "44.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-SAGE-40X70",
    "asin": "MK-TOWEL-LSC-SAGE-40X70",
    "title": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Sage)",
    "handle": "long-staple-cotton-towel-sage-40x70-mk-towel-lsc-sage-40x70",
    "description": "One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Sage — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Sage — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Sage tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-SAGE-40X70/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Sage)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-SAGE-40X70/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Sage)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "69.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-SAGE-40X70",
        "title": "Default Title",
        "price": {
          "amount": "69.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYROSE-12X12",
    "asin": "MK-TOWEL-LSC-DUSTYROSE-12X12",
    "title": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Dusty Rose)",
    "handle": "long-staple-cotton-towel-dustyrose-12x12-mk-towel-lsc-dustyrose-12x12",
    "description": "One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Dusty Rose — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Dusty Rose — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-12X12/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-12X12/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Dusty Rose)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "12.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYROSE-12X12",
        "title": "Default Title",
        "price": {
          "amount": "12.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYROSE-20X30",
    "asin": "MK-TOWEL-LSC-DUSTYROSE-20X30",
    "title": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Dusty Rose)",
    "handle": "long-staple-cotton-towel-dustyrose-20x30-mk-towel-lsc-dustyrose-20x30",
    "description": "One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Dusty Rose — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Dusty Rose — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-20X30/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-20X30/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Dusty Rose)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "26.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYROSE-20X30",
        "title": "Default Title",
        "price": {
          "amount": "26.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYROSE-30X56",
    "asin": "MK-TOWEL-LSC-DUSTYROSE-30X56",
    "title": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Dusty Rose)",
    "handle": "long-staple-cotton-towel-dustyrose-30x56-mk-towel-lsc-dustyrose-30x56",
    "description": "One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Dusty Rose — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Dusty Rose — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-30X56/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-30X56/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Dusty Rose)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "44.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYROSE-30X56",
        "title": "Default Title",
        "price": {
          "amount": "44.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYROSE-40X70",
    "asin": "MK-TOWEL-LSC-DUSTYROSE-40X70",
    "title": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Dusty Rose)",
    "handle": "long-staple-cotton-towel-dustyrose-40x70-mk-towel-lsc-dustyrose-40x70",
    "description": "One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Dusty Rose — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Dusty Rose — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Rose tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-40X70/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Dusty Rose)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYROSE-40X70/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Dusty Rose)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "69.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYROSE-40X70",
        "title": "Default Title",
        "price": {
          "amount": "69.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-LIGHTGREY-12X12",
    "asin": "MK-TOWEL-LSC-LIGHTGREY-12X12",
    "title": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Light Grey)",
    "handle": "long-staple-cotton-towel-lightgrey-12x12-mk-towel-lsc-lightgrey-12x12",
    "description": "One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Light Grey — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Light Grey — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-12X12/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Light Grey)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-12X12/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Light Grey)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "12.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-LIGHTGREY-12X12",
        "title": "Default Title",
        "price": {
          "amount": "12.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-LIGHTGREY-20X30",
    "asin": "MK-TOWEL-LSC-LIGHTGREY-20X30",
    "title": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Light Grey)",
    "handle": "long-staple-cotton-towel-lightgrey-20x30-mk-towel-lsc-lightgrey-20x30",
    "description": "One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Light Grey — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Light Grey — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-20X30/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Light Grey)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-20X30/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Light Grey)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "26.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-LIGHTGREY-20X30",
        "title": "Default Title",
        "price": {
          "amount": "26.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-LIGHTGREY-30X56",
    "asin": "MK-TOWEL-LSC-LIGHTGREY-30X56",
    "title": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Light Grey)",
    "handle": "long-staple-cotton-towel-lightgrey-30x56-mk-towel-lsc-lightgrey-30x56",
    "description": "One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Light Grey — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Light Grey — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-30X56/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Light Grey)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-30X56/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Light Grey)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "44.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-LIGHTGREY-30X56",
        "title": "Default Title",
        "price": {
          "amount": "44.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-LIGHTGREY-40X70",
    "asin": "MK-TOWEL-LSC-LIGHTGREY-40X70",
    "title": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Light Grey)",
    "handle": "long-staple-cotton-towel-lightgrey-40x70-mk-towel-lsc-lightgrey-40x70",
    "description": "One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Light Grey — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Light Grey — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Light Grey tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-40X70/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Light Grey)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-LIGHTGREY-40X70/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Light Grey)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "69.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-LIGHTGREY-40X70",
        "title": "Default Title",
        "price": {
          "amount": "69.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYBLUE-12X12",
    "asin": "MK-TOWEL-LSC-DUSTYBLUE-12X12",
    "title": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Dusty Blue)",
    "handle": "long-staple-cotton-towel-dustyblue-12x12-mk-towel-lsc-dustyblue-12x12",
    "description": "One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Dusty Blue — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Washcloth Per Pack: This listing includes one 12\" x 12\" washcloth in Dusty Blue — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-12X12/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-12X12/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 12\" x 12\" (Dusty Blue)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "12.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYBLUE-12X12",
        "title": "Default Title",
        "price": {
          "amount": "12.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYBLUE-20X30",
    "asin": "MK-TOWEL-LSC-DUSTYBLUE-20X30",
    "title": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Dusty Blue)",
    "handle": "long-staple-cotton-towel-dustyblue-20x30-mk-towel-lsc-dustyblue-20x30",
    "description": "One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Dusty Blue — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Hand towel Per Pack: This listing includes one 20\" x 30\" hand towel in Dusty Blue — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-20X30/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-20X30/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 20\" x 30\" (Dusty Blue)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "26.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYBLUE-20X30",
        "title": "Default Title",
        "price": {
          "amount": "26.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYBLUE-30X56",
    "asin": "MK-TOWEL-LSC-DUSTYBLUE-30X56",
    "title": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Dusty Blue)",
    "handle": "long-staple-cotton-towel-dustyblue-30x56-mk-towel-lsc-dustyblue-30x56",
    "description": "One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Dusty Blue — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath towel Per Pack: This listing includes one 30\" x 56\" bath towel in Dusty Blue — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-30X56/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-30X56/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 30\" x 56\" (Dusty Blue)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "44.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYBLUE-30X56",
        "title": "Default Title",
        "price": {
          "amount": "44.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-MK-TOWEL-LSC-DUSTYBLUE-40X70",
    "asin": "MK-TOWEL-LSC-DUSTYBLUE-40X70",
    "title": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Dusty Blue)",
    "handle": "long-staple-cotton-towel-dustyblue-40x70-mk-towel-lsc-dustyblue-40x70",
    "description": "One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Dusty Blue — a single towel, not a multi-piece set. Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly. Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel. Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor. Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.",
    "descriptionHtml": "<p>One Bath sheet Per Pack: This listing includes one 40\" x 70\" bath sheet in Dusty Blue — a single towel, not a multi-piece set.</p><p>Long-Staple Cotton Terry: Woven from long-staple cotton, the plush looped terry feels soft against the skin and soaks up water quickly.</p><p>Substantial 400 g/m² Weave: The dense 400 grams-per-square-meter terry gives the towel a plush, hotel-like hand feel.</p><p>Muted Ins-Style Color: A low-saturation Dusty Blue tone that layers easily with white, cream and natural bathroom decor.</p><p>Easy Care: Machine washable and tumble dry low; the terry gets softer with every wash. Wash before first use.</p>",
    "productType": "Towels",
    "tags": [
      "Towels"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-40X70/1.webp",
        "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Dusty Blue)",
        "width": 1200,
        "height": 1200
      },
        {
          "url": "/images/products/MK-TOWEL-LSC-DUSTYBLUE-40X70/2.webp",
          "altText": "Makimoo Long-Staple Cotton Towel 40\" x 70\" (Dusty Blue)",
          "width": 1200,
          "height": 1200
        }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "69.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-MK-TOWEL-LSC-DUSTYBLUE-40X70",
        "title": "Default Title",
        "price": {
          "amount": "69.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  },
{
    "id": "makimoo-LINEN3-CARAMEL-QUEEN",
    "asin": "LINEN3-CARAMEL-QUEEN",
    "title": "Makimoo 100% Linen Duvet Cover Set 3 Pieces Queen Size with 1 Duvet Cover and 2 Pillowcases Soft Breathable Bedding 90 x 90 in (Caramel)",
    "handle": "makimoo-100-linen-duvet-cover-set-3-pieces-queen-size-with-linen3-caramel-queen",
    "description": "100% Linen Fabric: Woven from 100% natural linen, this duvet cover set offers a soft, breathable, skin-friendly feel with a naturally slubbed texture that gets softer with every wash. Complete 3-Piece Set: Duvet Cover x 1 (90 x 90 in) + Pillowcases x 2 (20 x 30 in) — a coordinated set that makes refreshing a Queen bed effortless. Warm Caramel Tone: A rich caramel hue that brings earthy warmth to the bedroom; pairs beautifully with cream, beige, walnut wood and neutral decor for a cozy, inviting look. Breathable & Temperature Regulating: Linen naturally wicks moisture and circulates air, keeping you cool in summer and comfortably warm in winter. Easy Care: Machine washable. The fabric resists pilling with proper care, and the characterful linen texture only improves with age.",
    "descriptionHtml": "<p>100% Linen Fabric: Woven from 100% natural linen, this duvet cover set offers a soft, breathable, skin-friendly feel with a naturally slubbed texture that gets softer with every wash.</p><p>Complete 3-Piece Set: Duvet Cover x 1 (90 x 90 in) + Pillowcases x 2 (20 x 30 in) — a coordinated set that makes refreshing a Queen bed effortless.</p><p>Warm Caramel Tone: A rich caramel hue that brings earthy warmth to the bedroom; pairs beautifully with cream, beige, walnut wood and neutral decor for a cozy, inviting look.</p><p>Breathable &amp; Temperature Regulating: Linen naturally wicks moisture and circulates air, keeping you cool in summer and comfortably warm in winter.</p><p>Easy Care: Machine washable. The fabric resists pilling with proper care, and the characterful linen texture only improves with age.</p>",
    "productType": "Bedding",
    "tags": [
      "Bedding"
    ],
    "availableForSale": true,
    "images": [
      {
        "url": "/images/products/LINEN3-CARAMEL-QUEEN/1.webp",
        "altText": "Makimoo 100% Linen Duvet Cover Set 3 Pieces Queen Size with 1 Duvet Cover and 2 Pillowcases Soft Breathable Bedding 90 x 90 in (Caramel)",
        "width": 1600,
        "height": 1600
      }
    ],
    "priceRange": {
      "minVariantPrice": {
        "amount": "129.99",
        "currencyCode": "USD"
      }
    },
    "variants": [
      {
        "id": "variant-LINEN3-CARAMEL-QUEEN",
        "title": "Default Title",
        "price": {
          "amount": "129.99",
          "currencyCode": "USD"
        },
        "availableForSale": true,
        "selectedOptions": [
          {
            "name": "Title",
            "value": "Default Title"
          }
        ]
      }
    ],
    "amazonUrl": ""
  }];

import { SHOPIFY_MAP } from './shopify-map';
import { MATERIALS_MAP, SITE_ONLY_WHITEBG } from './materials-map';
import { MATERIALS_SHORT_BULLETS } from './materials-short-bullets';
import { MATERIALS_PRODUCTS } from './products-materials';
import { PLANNED_PRODUCTS } from './products-planned';
import { PLANNED_BLANKET_PRODUCTS } from './products-blankets-planned';
import { SHORT_TITLES } from './short-titles';
import { DETAIL_IMAGES_OVERRIDES } from './detail-images-overrides';
import { GALLERY_IMAGES_OVERRIDES } from './gallery-images-overrides';
import { IMAGE_ASPECT_OVERRIDES } from './image-aspect-overrides';
import { classifyProduct } from './subcategories';
import { getRealReviewStats } from './real-reviews';

/** 站点基础产品 + 素材库新增产品 */
export const PRODUCTS_DATA: MakimooProduct[] = [...BASE_PRODUCTS, ...MATERIALS_PRODUCTS, ...PLANNED_PRODUCTS, ...PLANNED_BLANKET_PRODUCTS, ...adminProducts];

/** 应用素材库覆盖（标题/五点描述/图片），返回原产品表示该 ASIN 无素材数据 */
function applyMaterialsData(product: MakimooProduct): MakimooProduct {
  const entry = MATERIALS_MAP[product.asin.toLowerCase()];
  if (!entry) {
    // 素材库之外的老产品：仅应用白底图标记
    const whiteBg = SITE_ONLY_WHITEBG[product.asin.toLowerCase()];
    return whiteBg ? { ...product, imageWhiteBg: whiteBg } : product;
  }
  const bullets = entry.bullets.trim();
  return {
    ...product,
    title: entry.title || product.title,
    description: bullets ? bullets.replace(/\n\n+/g, ' ').replace(/\n/g, ' ') : product.description,
    descriptionHtml: bullets
      ? bullets.split(/\n\n+/).map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, ' ')}</p>`).join('')
      : product.descriptionHtml,
    images: entry.images.map((url) => ({ url, altText: entry.title || product.title, width: 800, height: 800 })),
    imageWhiteBg: entry.whiteBg,
    // PDP 图集区宽高比覆盖（可选；独立文件不受 materials-map 再生成影响，2026-10-19 用户定）
    ...(IMAGE_ASPECT_OVERRIDES[product.asin.toLowerCase()] ? { imageAspect: IMAGE_ASPECT_OVERRIDES[product.asin.toLowerCase()] } : {}),
    // 五点卖点缩写（详情页卖点列表优先使用）
    featureBullets: MATERIALS_SHORT_BULLETS[product.asin.toLowerCase()],
    // 详情附图（可选；覆盖表优先——独立文件不受 materials-map 再生成影响）
    ...(DETAIL_IMAGES_OVERRIDES[product.asin.toLowerCase()] || entry.detailImages
      ? { detailImages: DETAIL_IMAGES_OVERRIDES[product.asin.toLowerCase()] || entry.detailImages }
      : {}),
  };
}

/** 无手工精简标题时的自动精简：去品牌词、≤100 字符（在逗号/空格处截断） */
function autoShortenTitle(t: string): string {
  const s = t.replace(/\bmakimoo\b[,\s-]*/i, '').trim();
  if (s.length <= 100) return s;
  const cut = s.slice(0, 100);
  const lastComma = cut.lastIndexOf(',');
  if (lastComma >= 40) return cut.slice(0, lastComma).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace >= 40 ? cut.slice(0, lastSpace) : cut).trim();
}

/** 分类归并：Home Fragrance / Travel → Others，Bath 按标题拆为 Towels / Mats；
 * Dining 按标题拆分：托盘/餐具类 → Decor（2026-10-21 用户定：Dining 类目全站下线，产品并入 Decor），餐椅垫类 → Cushions */
const CATEGORY_MERGE: Record<string, string> = {
  'home fragrance': 'Others',
  travel: 'Others',
};
/** 产品级一级类目覆盖（2026-10-20 用户定，key = 小写 asin；优先于 normalizeCategory 的标题规则）：
 *  藤编贝壳篮 C2（中文标题，DINING_TRAY_RE 匹配不到）与希腊胡椒研磨器 → Decor（Dining 类目 2026-10-21 全站下线）；
 *  挂式香薰炉、藤编自行车篮 → Decor。同日 Others 类目全站下线（CATEGORY_DEFS 移除条目，数据保留） */
const CATEGORY_OVERRIDES: Record<string, string> = {
  '743606980882-c2': 'Decor',
  'b0d9lh1y55': 'Decor',
  'b0by8ly757': 'Decor',
  'b098f1bkjq': 'Decor',
};
const DINING_TRAY_RE = /tray|serving basket|fruit (plate|basket|bowl)|snack (plate|bowl|tray)|platter|bread basket|placemat|coaster/i;
const MATS_RE = /bath ?mats?|bath rug|kitchen (mat|rug)|door mat|entryway|floor mat|area rug|diatom/i;
const TOWELS_RE = /towel/i;
function normalizeCategory(t: string, title = ''): string {
  if (t.toLowerCase() === 'bath') {
    if (MATS_RE.test(title)) return 'Mats';
    if (TOWELS_RE.test(title)) return 'Towels';
    return 'Mats';
  }
  // Dining：托盘/餐具类归 Decor（Dining 类目已下线，2026-10-21 用户定），餐椅垫等其余归 Cushions
  if (t.toLowerCase() === 'dining') return DINING_TRAY_RE.test(title) ? 'Decor' : 'Cushions';
  // 个别椅垫在源数据中被错标为 Pillows，按标题归正（如 B0DSGCLBVW / B0DSGCKWXW）
  if (t.toLowerCase() === 'pillows' && /chair cushion/i.test(title)) return 'Cushions';
  // 枕套/枕芯类按全站规则（classify: pillowcase/insert → Pillows）从 Others 归正（如 B0F62QGV32 / B0GJLVMHT7）
  if (t.toLowerCase() === 'others' && /pillow ?case|(pillow|cushion) insert|pillow stuffer/i.test(title)) return 'Pillows';
  // 颈枕归正到 Pillows（2026-10-08 用户定：Pillows 新增 Neck Pillows 子类目，颈枕从 Others/Travel 移入）
  if ((t.toLowerCase() === 'travel' || t.toLowerCase() === 'others') && /neck pillow/i.test(title)) return 'Pillows';
  return CATEGORY_MERGE[t.toLowerCase()] || t;
}

/** 全站隐藏的产品（2026-09-30 用户定）：
 *  - 4 款天鹅绒充气颈枕不再展示、不放入任何类目（前缀匹配）
 *  - 8 款枕套全站隐藏（Pillow Cases 子类目整体移除；注意同变体族的 3 款 cushion covers
 *    b0gjlsdz52/b0gjldmt57/b0gjlmjws1 三款抱枕套 2026-10-08 起也已隐藏；duvset 标题含 pillowcases
 *    但是床品套装，不在隐藏之列） */
const HIDDEN_HANDLE_PREFIXES = [
  'inflatable-travel-pillow-',
  // 2026-10-16 用户定：916370884976 水洗棉撞色三件套全家族移除（C5–C9 全尺寸）
  'comforter-set-3-pcs-washed-cotton-soft-breathable-skin-916370884976',
];
const HIDDEN_HANDLES = new Set([
  // 2026-10-25 用户定：BEDSET4-WHITE 纯色四件套变体组全站移除（Twin/Full/Queen/King 4 款，PDP 404）
  'makimoo-twin-bedding-set-4-piece-duvet-cover-fitted-sheet-bedset4-white-twin',
  'makimoo-full-bedding-set-4-piece-soft-breathable-bedset4-white-full',
  'makimoo-queen-size-bedding-set-4-pieces-premium-ultra-soft-bedset4-white-queen',
  'king-size-bedding-set-4-pieces-soft-brushed-microfiber-bedset4-white-king',
  // 2026-10-26 用户定：DUVSET Alpine Oat 全家族移除（4 尺寸；同 Butter/Dill 口径整色下架，数据保留）
  'makimoo-twin-duvet-cover-set-3-piece-soft-brushed-duvset-oat-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-duvset-oat-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-duvset-oat-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-duvset-oat-king',
  // 2026-10-26 用户定：BEDSET4-GRAY 灰色四件套全家族移除（4 尺寸）
  'makimoo-twin-bedding-set-4-piece-duvet-cover-set-with-bedset4-gray-twin',
  'makimoo-full-duvet-cover-set-4-pieces-with-fitted-sheet-and-bedset4-gray-full',
  'makimoo-queen-duvet-cover-set-4-pieces-with-fitted-sheet-bedset4-gray-queen',
  'makimoo-king-size-bedding-set-4-piece-duvet-cover-with-bedset4-gray-king',
  // 2026-10-08 用户定：B0H4V662HL（45×45 枕芯）与 B0CQC6H9MZ 重复，全站移除
  'premium-pillow-inserts-45-x-45-cm-set-of-2-decorative-b0h4v662hl',
  // 2026-10-08 用户定：3 款压花枕套全站移除（Pillow Cases 类目将改为 Decorative Pillow Cases 装饰枕套）
  'makimoo-embossed-cushion-covers-set-of-2-soft-microfibre-b0gjlsdz52',
  'makimoo-embossed-cushion-covers-set-of-2-soft-breathable-b0gjldmt57',
  'set-of-2-embossed-geometric-microfiber-cushion-covers-50-x-b0gjlmjws1',
  'textured-geometric-embossed-pillowcases-set-of-2-soft-b0gjlvmht7',
  'makimoo-embossed-microfiber-pillow-covers-50-x-70-cm-set-of-b0gjlp59k1',
  'makimoo-embossed-pillowcases-set-of-2-ultra-soft-breathable-b0gjlnmx2g',
  'makimoo-embossed-microfiber-pillowcases-set-of-2-soft-b0gjlp4pr2',
  'makimoo-embossed-pillowcases-2-pack-soft-textured-pillow-b0gjlmc6z4',
  'makimoo-embossed-microfibre-pillowcases-40-x-80-cm-set-of-2-b0gjlgxtl4',
  'set-of-2-pillowcases-40-x-80-cm-soft-durable-skin-friendly-b0gjlgm6xg',
  'makimoo-embossed-pillow-cases-set-of-2-luxury-soft-brushed-b0gjldwt6x',
  // 2026-10-16 用户定：旧 Amazon 浴巾/手巾全站移除——毛巾类目只留 MK 长绒棉 mk-towel-lsc 族 + 沙滩巾
  'premium-2-pack-cotton-bath-towels-extra-soft-highly-856468238034',
  '2-pack-premium-black-bath-towels-made-of-pure-cotton-21s-856468238034-c4',
  'premium-2-pack-american-style-cotton-bath-towels-extra-743666513356-c4',
  'plush-ring-spun-cotton-bath-towels-2-pack-quick-dry-highly-743666513356-c6',
  'premium-2-pack-cotton-bath-towels-large-80-x-140-cm-hotel-743666513356-c7',
  '2-pack-oversized-bath-towels-100-cotton-hotel-style-highly-1044064113195',
  '2-pack-pure-cotton-bath-towels-oversized-extra-thick-highly-1044064113195-c2',
  '2-pack-luxury-bath-towels-100-cotton-hotel-spa-towel-set-1044064113195-c3',
  '4-pack-100-percent-cotton-hand-towels-hotel-spa-style-40-x-1056325209172-c2',
  '4-pack-luxury-hotel-collection-100-percent-cotton-face-1056325209172',
  // 2026-10-17 用户定：DUVSET 三件套 Butter Yellow / Dill Green 两色下架（数据与图片文件保留）
  'makimoo-twin-duvet-cover-set-3-piece-soft-brushed-duvset-butter-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-duvset-butter-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-duvset-butter-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-duvset-butter-king',
  'makimoo-twin-duvet-cover-set-3-piece-soft-brushed-duvset-dill-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-duvset-dill-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-duvset-dill-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-duvset-dill-king',
  // 2026-10-18 用户定：microfiber 新线（MICROFIBER-PILLOW 族）替代，旧 b0-inserts-rect 两款全站移除
  'makimoo-pillow-inserts-50-x-70-cm-set-of-2-soft-fluffy-b0f62y59cw',
  'premium-rectangular-pillow-inserts-set-of-2-for-sofa-bed-b0grj9sdtf',
  // 2026-10-23 用户定：b0-seat-cushions 变体族（藤编/簇绒花色座垫 12 色）整族全站移除
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0c4b9t6jv',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0c4bbvs53',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0c4bc7q4s',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0c4bcd4dy',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0c4bd7q5x',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0c4bdllfk',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0cjhx7xkl',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0cj8tjl56',
  '2-pack-outdoor-indoor-wicker-patio-seat-cushion-pad-with-tie-b0cjhslcz5',
  'indoor-outdoor-square-tufted-seat-cushions-set-of-2-with-b0gd81wt1b',
  'set-of-2-tufted-outdoor-chair-cushions-with-ties-square-b0gd84d8vc',
  'makimoo-chair-cushions-set-of-2-oil-painting-floral-seat-b0cjhl4lzp',
  // 2026-10-23 用户定：Neck Pillows 子类目整体下架（3 族 13 款：b0-travel-memory / b0-travel-adjustable / NECKPILLOW-EGGCASE），PDP 404
  'memory-foam-travel-pillow-neck-pillow-with-360-degree-head-s-b0bxckknn8',
  'memory-foam-travel-pillow-neck-pillow-with-360-degree-head-s-b0c2z9jrdm',
  'memory-foam-travel-pillow-neck-pillow-with-360-degree-head-s-b0c2z9pffk',
  'memory-foam-travel-pillow-neck-pillow-with-360-degree-head-s-b0c2zcxvx7',
  'travel-neck-pillow-top-memory-foam-pillow-for-head-support-i-b0bzcln57s',
  'travel-neck-pillow-top-memory-foam-pillow-for-head-support-i-b0bzcmdzns',
  'travel-neck-pillow-top-memory-foam-pillow-for-head-support-i-b0c8j237v3',
  'travel-neck-pillow-top-memory-foam-pillow-for-head-support-i-b0c8j292wf',
  'makimoo-memory-foam-travel-neck-pillow-violet-shell-case-913882303732',
  'makimoo-memory-foam-travel-neck-pillow-sage-green-egg-case-913882303732-c3',
  'makimoo-memory-foam-travel-neck-pillow-spring-pink-egg-case-913882303732-c4',
  'makimoo-memory-foam-travel-neck-pillow-obsidian-grey-egg-case-913882303732-c5',
  'makimoo-memory-foam-travel-neck-pillow-ivory-white-egg-case-913882303732-c6',
  // 2026-10-23 用户定：Satin（ice silk 缎面）床品全站移除（2 族 24 款：1061371343572 四件套 22 款 + 1048207560416 双拼 2 款），PDP 404，/bedding/satin/ 面料页同步下线
  'luxurious-silky-cooling-ice-silk-duvet-cover-breathable-1061371343572',
  'luxurious-silky-cooling-duvet-cover-for-hot-sleepers-smooth-1061371343572-c2',
  'cooling-ice-silk-duvet-cover-silky-smooth-soft-breathable-1061371343572-c3',
  'cooling-silk-touch-duvet-cover-breathable-silky-smooth-soft-1061371343572-c4',
  'cooling-ice-silk-duvet-cover-breathable-smooth-solid-color-1061371343572-c5',
  'cooling-ice-silk-duvet-cover-silky-breathable-solid-color-1061371343572-c6',
  'cooling-ice-silk-duvet-cover-200-x-230-cm-silky-breathable-1061371343572-c7',
  'cooling-ice-silk-duvet-cover-silky-breathable-solid-color-1061371343572-c8',
  'cooling-silky-duvet-cover-breathable-smooth-bedding-cover-1061371343572-c9',
  'cooling-ice-silk-duvet-cover-silky-breathable-solid-color-1061371343572-c10',
  'cooling-ice-silk-duvet-cover-silky-breathable-solid-color-1061371343572-c11',
  'luxury-soft-cooling-ice-silk-duvet-cover-silky-breathable-1061371343572-c12',
  'cooling-ice-silk-duvet-cover-breathable-silky-smooth-solid-1061371343572-c13',
  'cooling-ice-silk-duvet-cover-silky-breathable-solid-color-1061371343572-c14',
  '1-piece-cooling-ice-silk-duvet-cover-silky-breathable-solid-1061371343572-c15',
  'luxury-ice-silk-duvet-cover-cooling-silky-breathable-solid-1061371343572-c16',
  'cooling-ice-silk-duvet-cover-smooth-breathable-silky-solid-1061371343572-c17',
  'premium-cooling-ice-silk-duvet-cover-soft-silky-breathable-1061371343572-c18',
  'cooling-ice-silk-duvet-cover-silky-breathable-quilt-cover-1061371343572-c19',
  'cooling-ice-silk-duvet-cover-breathable-silky-smooth-1061371343572-c20',
  'cooling-ice-silk-duvet-cover-solid-color-silky-breathable-1061371343572-c21',
  'cooling-ice-silk-duvet-cover-breathable-silky-smooth-solid-1061371343572-c22',
  'cooling-washed-ice-silk-dual-tone-duvet-cover-reversible-1048207560416',
  'cooling-washed-ice-silk-dual-tone-quilt-cover-soft-1048207560416-c2',
  // 2026-10-23 用户定：压花超细纤维枕 40x80（b0gd843wmn）全站移除，PDP 404
  'set-of-2-embossed-microfibre-bed-pillows-for-sleeping-soft-b0gd843wmn',
  // 2026-10-24 用户定：Duvet Covers 只保留新生成的单独被套，旧的 14 个下架，后续按套装逐批重建（LINEN3 五色已恢复重建，不再计 14 个）
  // 2026-10-24 用户定：LINEN3 五色 Queen 单独被套恢复重建，移出隐藏清单
  // 2026-10-24 用户定：DUVSET 灰色单独被套按新种草图（1-3x4.webp）恢复重建，移出隐藏清单
  'makimoo-washed-cotton-like-duvet-cover-only-pink-breathable-duvset-pink-duvet',
  'makimoo-washed-cotton-like-duvet-cover-only-beige-breathable-duvset-beige-duvet',
  'makimoo-washed-cotton-like-duvet-cover-only-white-breathable-duvset-white-duvet',
  // 2026-10-24 用户定：Petal / Stone 单独被套已按新折叠图恢复重建，移出隐藏清单
  'makimoo-cotton-percale-duvet-cover-only-coconut-milk-queen-percale-coconut-duvet',
  'makimoo-cotton-sateen-duvet-cover-only-olive-green-queen-sateen4-olive-duvet',
  // 2026-10-25 用户定：Dusty Blue 宽条纹提花单独被套按新种草图恢复重建，移出隐藏清单
  // 2026-10-25 用户定：B0GRJ8M3TM 绗缝枕芯 2 只装（40×80）全站移除（数据与图片文件保留）
  // 2026-10-25 用户定：MK-BP-INSERT-1PC 长条抱枕芯（54×20）全站移除（数据与图片文件保留）
  'long-body-pillow-insert-54x20-mk-bp-insert-1pc',
  // 2026-10-25 用户定：两款单独被套下架（数据与图片文件保留）
  'makimoo-cotton-percale-jacquard-wide-stripe-duvet-cover-only-oatmeal-beige-queen-percalejac-oatbeige-duvet',
  'makimoo-washed-cotton-stripe-duvet-cover-only-sage-green-queen-washstripe-sage-duvet',
  'makimoo-quilted-pillow-inserts-2-pack-decorative-cushion-b0grj8m3tm',

  // 2026-12-04 用户指令：2026-12-03 隐藏批次全部恢复展示（原 1200+ 条目已移除，见 git 历史 / scripts/hide-bedding-except-drop01.js 输出）；预售 11 条与心愿池 10 条按用户决定维持隐藏不动。

  // 2026-12-04 用户指令：100% Linen 面料线下线，LINEN3 全部产品（linen3- / duvetset-linen3- /
  // sheetset-linen3- 前缀，共 101 个 SKU）全站隐藏，只隐藏不删除（由 scripts/hide-linen3.js 生成）。
  'makimoo-100-linen-duvet-cover-set-3-pieces-queen-size-with-linen3-caramel-queen',
  'makimoo-100-linen-duvet-cover-set-3-piece-twin-bedding-with-linen3-sage-twin',
  '100-linen-duvet-cover-set-3-piece-full-size-soft-breathable-linen3-sage-full',
  'makimoo-100-linen-duvet-cover-set-3-piece-bedding-set-with-linen3-sage-queen',
  '100-percent-linen-duvet-cover-set-3-piece-king-size-bedding-linen3-sage-king',
  'makimoo-100-linen-duvet-cover-set-3-piece-bedding-set-with-linen3-charcoal-twin',
  '100-linen-duvet-cover-set-3-piece-full-size-breathable-soft-linen3-charcoal-full',
  '100-linen-duvet-cover-set-3-pieces-queen-with-1-duvet-cover-linen3-charcoal-queen',
  'makimoo-100-linen-duvet-cover-set-3-piece-king-soft-linen3-charcoal-king',
  'makimoo-100-linen-duvet-cover-set-3-piece-bedding-set-with-linen3-dustyblue-twin',
  'makimoo-100-linen-duvet-cover-set-full-size-3-piece-bedding-linen3-dustyblue-full',
  '100-linen-duvet-cover-set-queen-size-3-piece-bedding-set-1-linen3-dustyblue-queen',
  'makimoo-100-linen-duvet-cover-set-3-piece-bedding-set-with-linen3-dustyblue-king',
  'makimoo-100-linen-duvet-cover-set-3-piece-twin-breathable-linen3-ivory-twin',
  'makimoo-100-percent-linen-duvet-cover-set-full-size-3-piece-linen3-ivory-full',
  'makimoo-100-linen-duvet-cover-set-3-pieces-queen-size-with-linen3-ivory-queen',
  'makimoo-100-linen-duvet-cover-set-king-3-piece-bedding-with-linen3-ivory-king',
  'makimoo-100-linen-duvet-cover-set-3-piece-twin-size-1-duvet-linen3-oatmeal-twin',
  'makimoo-100-linen-duvet-cover-set-full-size-3-piece-linen3-oatmeal-full',
  '100-linen-duvet-cover-set-queen-3-piece-bedding-set-with-linen3-oatmeal-queen',
  'makimoo-100-linen-duvet-cover-set-3-piece-king-size-with-2-linen3-oatmeal-king',
  'makimoo-100-linen-duvet-cover-only-sage-green-soft-washed-linen3-sage-duvet',
  'makimoo-100-linen-duvet-cover-only-charcoal-grey-soft-washed-linen3-charcoal-duvet',
  'makimoo-100-linen-duvet-cover-only-dusty-blue-soft-washed-linen3-dustyblue-duvet',
  'makimoo-100-linen-duvet-cover-only-ivory-soft-washed-linen3-ivory-duvet',
  'makimoo-100-linen-duvet-cover-only-oatmeal-soft-washed-linen3-oatmeal-duvet',
  'makimoo-twin-sheet-set-3-piece-100-linen-charcoal-twin',
  'makimoo-full-sheet-set-4-piece-100-linen-charcoal-full',
  'makimoo-queen-sheet-set-4-piece-100-linen-charcoal-queen',
  'makimoo-king-sheet-set-4-piece-100-linen-charcoal-king',
  'makimoo-twin-sheet-set-3-piece-100-linen-dustyblue-twin',
  'makimoo-full-sheet-set-4-piece-100-linen-dustyblue-full',
  'makimoo-queen-sheet-set-4-piece-100-linen-dustyblue-queen',
  'makimoo-king-sheet-set-4-piece-100-linen-dustyblue-king',
  'makimoo-twin-sheet-set-3-piece-100-linen-ivory-twin',
  'makimoo-full-sheet-set-4-piece-100-linen-ivory-full',
  'makimoo-queen-sheet-set-4-piece-100-linen-ivory-queen',
  'makimoo-king-sheet-set-4-piece-100-linen-ivory-king',
  'makimoo-twin-sheet-set-3-piece-100-linen-oatmeal-twin',
  'makimoo-full-sheet-set-4-piece-100-linen-oatmeal-full',
  'makimoo-queen-sheet-set-4-piece-100-linen-oatmeal-queen',
  'makimoo-king-sheet-set-4-piece-100-linen-oatmeal-king',
  'makimoo-twin-sheet-set-3-piece-100-linen-sage-twin',
  'makimoo-full-sheet-set-4-piece-100-linen-sage-full',
  'makimoo-queen-sheet-set-4-piece-100-linen-sage-queen',
  'makimoo-king-sheet-set-4-piece-100-linen-sage-king',
  'makimoo-twin-duvet-cover-only-100-linen-charcoal-twin',
  'makimoo-full-duvet-cover-only-100-linen-charcoal-full',
  'makimoo-king-duvet-cover-only-100-linen-charcoal-king',
  'makimoo-twin-duvet-cover-only-100-linen-dustyblue-twin',
  'makimoo-full-duvet-cover-only-100-linen-dustyblue-full',
  'makimoo-king-duvet-cover-only-100-linen-dustyblue-king',
  'makimoo-twin-duvet-cover-only-100-linen-ivory-twin',
  'makimoo-full-duvet-cover-only-100-linen-ivory-full',
  'makimoo-king-duvet-cover-only-100-linen-ivory-king',
  'makimoo-twin-duvet-cover-only-100-linen-oatmeal-twin',
  'makimoo-full-duvet-cover-only-100-linen-oatmeal-full',
  'makimoo-king-duvet-cover-only-100-linen-oatmeal-king',
  'makimoo-twin-duvet-cover-only-100-linen-sage-twin',
  'makimoo-full-duvet-cover-only-100-linen-sage-full',
  'makimoo-king-duvet-cover-only-100-linen-sage-king',
  'makimoo-twin-duvet-cover-set-2-piece-100-linen-charcoal-twin',
  'makimoo-full-duvet-cover-set-3-piece-100-linen-charcoal-full',
  'makimoo-queen-duvet-cover-set-3-piece-100-linen-charcoal-queen',
  'makimoo-king-duvet-cover-set-3-piece-100-linen-charcoal-king',
  'makimoo-twin-duvet-cover-set-2-piece-100-linen-dustyblue-twin',
  'makimoo-full-duvet-cover-set-3-piece-100-linen-dustyblue-full',
  'makimoo-queen-duvet-cover-set-3-piece-100-linen-dustyblue-queen',
  'makimoo-king-duvet-cover-set-3-piece-100-linen-dustyblue-king',
  'makimoo-twin-duvet-cover-set-2-piece-100-linen-ivory-twin',
  'makimoo-full-duvet-cover-set-3-piece-100-linen-ivory-full',
  'makimoo-queen-duvet-cover-set-3-piece-100-linen-ivory-queen',
  'makimoo-king-duvet-cover-set-3-piece-100-linen-ivory-king',
  'makimoo-twin-duvet-cover-set-2-piece-100-linen-oatmeal-twin',
  'makimoo-full-duvet-cover-set-3-piece-100-linen-oatmeal-full',
  'makimoo-queen-duvet-cover-set-3-piece-100-linen-oatmeal-queen',
  'makimoo-king-duvet-cover-set-3-piece-100-linen-oatmeal-king',
  'makimoo-twin-duvet-cover-set-2-piece-100-linen-sage-twin',
  'makimoo-full-duvet-cover-set-3-piece-100-linen-sage-full',
  'makimoo-queen-duvet-cover-set-3-piece-100-linen-sage-queen',
  'makimoo-king-duvet-cover-set-3-piece-100-linen-sage-king',
  'makimoo-twin-pillowcases-set-of-2-100-linen-charcoal-twin',
  'makimoo-full-pillowcases-set-of-2-100-linen-charcoal-full',
  'makimoo-queen-pillowcases-set-of-2-100-linen-charcoal-queen',
  'makimoo-king-pillowcases-set-of-2-100-linen-charcoal-king',
  'makimoo-twin-pillowcases-set-of-2-100-linen-dustyblue-twin',
  'makimoo-full-pillowcases-set-of-2-100-linen-dustyblue-full',
  'makimoo-queen-pillowcases-set-of-2-100-linen-dustyblue-queen',
  'makimoo-king-pillowcases-set-of-2-100-linen-dustyblue-king',
  'makimoo-twin-pillowcases-set-of-2-100-linen-ivory-twin',
  'makimoo-full-pillowcases-set-of-2-100-linen-ivory-full',
  'makimoo-queen-pillowcases-set-of-2-100-linen-ivory-queen',
  'makimoo-king-pillowcases-set-of-2-100-linen-ivory-king',
  'makimoo-twin-pillowcases-set-of-2-100-linen-oatmeal-twin',
  'makimoo-full-pillowcases-set-of-2-100-linen-oatmeal-full',
  'makimoo-queen-pillowcases-set-of-2-100-linen-oatmeal-queen',
  'makimoo-king-pillowcases-set-of-2-100-linen-oatmeal-king',
  'makimoo-twin-pillowcases-set-of-2-100-linen-sage-twin',
  'makimoo-full-pillowcases-set-of-2-100-linen-sage-full',
  'makimoo-queen-pillowcases-set-of-2-100-linen-sage-queen',
  'makimoo-king-pillowcases-set-of-2-100-linen-sage-king',

  // 2026-12-04 用户指令：4 件套类目收敛——Sheets & Duvet Sets 除 Featured 集合（Drop 01 +
  // SATEEN4 + G 盘 17 新品组）与 POMPOM4-DAMASK（Queen/King）外全部隐藏；只隐藏不删除
  // （由 scripts/hide-4pc-old-families.js 生成；-duvet/-sheet/-pc 单品不在本批）。
  'makimoo-duvet-cover-set-king-size-3-piece-bedding-set-with-duvset-gray-king',
  'makimoo-soft-brushed-microfiber-duvet-cover-set-queen-size-duvset-gray-queen',
  'makimoo-3-piece-duvet-cover-set-full-size-lightweight-soft-duvset-gray-full',
  '3-piece-duvet-cover-set-with-2-pillowcases-ultra-soft-cozy-duvset-gray-twin',
  'ultra-soft-washed-microfiber-duvet-cover-set-with-2-duvset-pink-king',
  'makimoo-queen-duvet-cover-set-3-piece-soft-breathable-fade-duvset-pink-queen',
  'makimoo-full-duvet-cover-set-3-pieces-ultra-soft-microfiber-duvset-pink-full',
  'ultra-soft-washed-microfiber-3-piece-duvet-cover-set-duvset-pink-twin',
  'makimoo-king-duvet-cover-set-3-pieces-with-2-pillowcases-duvset-beige-king',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-duvset-beige-queen',
  'luxuriously-soft-duvet-cover-set-with-2-pillowcases-duvset-beige-full',
  'makimoo-duvet-cover-set-3-pieces-twin-size-soft-breathable-duvset-beige-twin',
  'makimoo-king-size-duvet-cover-set-3-pieces-ultra-soft-duvset-white-king',
  'elegant-crisp-solid-duvet-cover-set-with-pillowcases-3-duvset-white-full',
  'queen-duvet-cover-set-3-pieces-soft-brushed-microfiber-duvset-white-queen',
  'twin-duvet-cover-set-with-2-pillowcases-soft-3-piece-duvset-white-twin',
  'makimoo-4-piece-bedding-set-with-duvet-cover-fitted-sheet-bedset4-lilac-twin',
  'makimoo-4-piece-bedding-set-with-duvet-cover-fitted-sheet-bedset4-lilac-full',
  'makimoo-4-piece-bedding-set-queen-duvet-cover-88-x-88-in-bedset4-lilac-queen',
  'makimoo-4-piece-king-bedding-set-floral-duvet-cover-fitted-bedset4-lilac-king',
  'makimoo-4-piece-bedding-set-duvet-cover-fitted-sheet-and-2-bedset4-slate-twin',
  'makimoo-4-piece-bedding-set-with-duvet-cover-fitted-sheet-bedset4-slate-full',
  '4-piece-queen-bedding-set-with-duvet-cover-fitted-sheet-and-bedset4-slate-queen',
  'makimoo-king-bedding-set-duvet-cover-fitted-sheet-and-2-bedset4-slate-king',
  'makimoo-4-piece-botanical-floral-bedding-set-soft-comfy-bedset4-tan-twin',
  'makimoo-4-piece-floral-bedding-set-full-size-with-duvet-bedset4-tan-full',
  'makimoo-4-piece-queen-bedding-set-duvet-cover-fitted-sheet-bedset4-tan-queen',
  'makimoo-4-piece-botanical-floral-bedding-set-with-duvet-bedset4-tan-king',
  'floral-bedding-set-with-duvet-cover-fitted-sheet-and-2-bedset4-sage-twin',
  '4-piece-full-size-floral-duvet-cover-set-with-fitted-sheet-bedset4-sage-full',
  '4-piece-floral-bedding-set-queen-size-soft-microfiber-duvet-bedset4-sage-queen',
  'makimoo-4-piece-floral-bedding-set-soft-breathable-fabric-bedset4-sage-king',
  '4-piece-botanical-floral-lace-trim-soft-romantic-bedding-bedset4-mauve-twin',
  '4-piece-floral-lace-print-bedding-set-with-duvet-cover-bedset4-mauve-full',
  'makimoo-4-piece-shabby-chic-bedding-set-with-duvet-cover-bedset4-mauve-queen',
  'makimoo-4-piece-bedding-set-king-size-vintage-floral-print-bedset4-mauve-king',
  'floral-print-4-piece-duvet-cover-set-with-fitted-sheet-and-bedset4-moss-twin',
  'rustic-floral-duvet-cover-set-with-fitted-sheet-and-two-bedset4-moss-full',
  'makimoo-4-piece-bedding-set-with-duvet-cover-fitted-sheet-bedset4-moss-queen',
  'botanical-floral-duvet-cover-set-with-lace-trim-4-piece-bedset4-moss-king',
  'makimoo-4-piece-patchwork-print-bedding-set-twin-quilt-bedset4-coffee-twin',
  'makimoo-4-piece-bedding-set-full-size-patchwork-block-print-bedset4-coffee-full',
  '4-piece-queen-bedding-set-with-duvet-cover-fitted-sheet-and-bedset4-coffee-queen',
  'makimoo-4-piece-king-bedding-set-patchwork-block-print-bedset4-coffee-king',
  'makimoo-4-piece-bedding-set-with-duvet-cover-fitted-sheet-bedset4-blue-twin',
  'makimoo-4-piece-bedding-set-full-size-quilt-cover-fitted-bedset4-blue-full',
  'floral-patchwork-bedding-set-queen-4-piece-duvet-cover-bedset4-blue-queen',
  'makimoo-4-piece-patchwork-floral-bedding-set-king-size-with-bedset4-blue-king',
  'twin-size-4-piece-plaid-bedding-set-with-duvet-cover-fitted-bedset4-plaid-twin',
  '4-piece-classic-plaid-duvet-cover-set-with-fitted-sheet-and-bedset4-plaid-full',
  '4-piece-queen-bedding-set-with-88-x-88-in-duvet-cover-60-x-bedset4-plaid-queen',
  'makimoo-4-piece-plaid-bedding-set-king-size-duvet-cover-bedset4-plaid-king',
  'makimoo-twin-duvet-cover-set-3-piece-soft-brushed-duvset-beanred-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-duvset-beanred-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-duvset-beanred-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-duvset-beanred-king',
  'makimoo-twin-duvet-cover-set-3-piece-cotton-percale-coconut-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-coconut-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-coconut-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-coconut-king',
  'makimoo-twin-duvet-cover-set-3-piece-cotton-percale-mist-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-mist-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-mist-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-mist-king',
  'makimoo-twin-duvet-cover-set-3-piece-cotton-percale-sky-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-sky-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-sky-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-sky-king',
  'makimoo-twin-duvet-cover-set-3-piece-cotton-percale-nude-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-nude-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-nude-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-nude-king',
  'makimoo-twin-duvet-cover-set-3-piece-cotton-percale-euca-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-euca-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-euca-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-euca-king',
  'makimoo-twin-duvet-cover-set-3-piece-cotton-percale-lavender-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-lavender-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-lavender-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-lavender-king',
  'makimoo-twin-bedding-set-4-piece-embossed-velvet-pom-pom-damask-twin',
  'makimoo-full-bedding-set-4-piece-embossed-velvet-pom-pom-damask-full',
  'makimoo-twin-bedding-set-4-piece-embossed-velvet-pom-pom-swirl-twin',
  'makimoo-full-bedding-set-4-piece-embossed-velvet-pom-pom-swirl-full',
  'makimoo-queen-bedding-set-4-piece-embossed-velvet-pom-pom-swirl-queen',
  'makimoo-king-bedding-set-4-piece-embossed-velvet-pom-pom-swirl-king',
  'makimoo-twin-bedding-set-4-piece-embossed-velvet-pom-pom-leaf-twin',
  'makimoo-full-bedding-set-4-piece-embossed-velvet-pom-pom-leaf-full',
  'makimoo-queen-bedding-set-4-piece-embossed-velvet-pom-pom-leaf-queen',
  'makimoo-king-bedding-set-4-piece-embossed-velvet-pom-pom-leaf-king',
  'makimoo-twin-bedding-set-4-piece-embossed-velvet-pom-pom-blush-twin',
  'makimoo-full-bedding-set-4-piece-embossed-velvet-pom-pom-blush-full',
  'makimoo-queen-bedding-set-4-piece-embossed-velvet-pom-pom-blush-queen',
  'makimoo-king-bedding-set-4-piece-embossed-velvet-pom-pom-blush-king',
  'makimoo-twin-bedding-set-4-piece-embossed-velvet-pom-pom-ink-twin',
  'makimoo-full-bedding-set-4-piece-embossed-velvet-pom-pom-ink-full',
  'makimoo-queen-bedding-set-4-piece-embossed-velvet-pom-pom-ink-queen',
  'makimoo-king-bedding-set-4-piece-embossed-velvet-pom-pom-ink-king',
  'makimoo-twin-bedding-set-4-piece-embossed-velvet-pom-pom-bloom-twin',
  'makimoo-full-bedding-set-4-piece-embossed-velvet-pom-pom-bloom-full',
  'makimoo-queen-bedding-set-4-piece-embossed-velvet-pom-pom-bloom-queen',
  'makimoo-king-bedding-set-4-piece-embossed-velvet-pom-pom-bloom-king',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-haze-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-rose-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-stripe-petal-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-patchwork-stone-queen',
  'makimoo-queen-bedding-set-4-piece-washed-cotton-stripe-sage-queen',
  'makimoo-queen-bedding-set-4-piece-washed-cotton-jacquard-cream-queen',
  'makimoo-queen-bedding-set-4-piece-jacquard-velvet-ivory-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-check-jacquard-sand-queen',
  'makimoo-queen-bedding-set-4-piece-striped-velvet-mocha-queen',
  'makimoo-queen-bedding-set-4-piece-striped-velvet-denim-queen',
  'makimoo-queen-bedding-set-4-piece-striped-velvet-charcoal-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-gingham-blue-queen-1071466105053-c2',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-gingham-black-queen-1071466105053-c1',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-gingham-grey-queen-1071466105053-c3',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-checker-black-queen-1071466105053-c11',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-check-yellow-queen-1071466105053-c4',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-check-sage-pink-queen-1071466105053-c5',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-check-turquoise-queen-1071466105053-c6',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-check-pink-queen-1071466105053-c7',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-tartan-green-queen-1071466105053-c8',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-polka-cream-queen-1071466105053-c9',
  'makimoo-queen-bedding-set-4-piece-cotton-feel-polka-blue-queen-1071466105053-c10',
  'makimoo-queen-bedding-set-4-piece-linen-feel-heart-tan-queen-mk-heart4-tan-queen',
  'makimoo-queen-bedding-set-4-piece-linen-feel-print-blue-queen-mk-print4-blue-queen',
  'makimoo-queen-bedding-set-4-piece-linen-feel-floral-grey-queen-mk-floral4-grey-queen',
  'makimoo-queen-bedding-set-4-piece-linen-feel-butterfly-mocha-queen-mk-btfly4-mocha-queen',
  'cotton-blend-muslin-double-gauze-4-piece-bedding-set-grey-queen-1025015219200-c1',
  'cotton-blend-muslin-double-gauze-4-piece-bedding-set-navy-queen-1025015219200-c2',
  'cotton-blend-muslin-double-gauze-4-piece-bedding-set-brown-queen-1025015219200-c3',
  'makimoo-queen-bedding-set-4-piece-washed-cotton-feel-check-khaki-queen',
  'makimoo-queen-bedding-set-4-piece-washed-cotton-feel-check-light-grey-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-patchwork-mauve-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-stripe-coffee-queen',
  'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-stripe-blue-queen',
  'makimoo-queen-bedding-set-4-piece-washed-cotton-jacquard-grey-queen',
  'makimoo-queen-bedding-set-4-piece-washed-cotton-jacquard-dark-grey-queen',

  // 2026-12-04 用户指令：五个单品类型页原有产品全部隐藏（Sheet Sets / Duvet Covers /
  // Pillowcases & Shams / Fitted Sheets / Duvet Cover Sets 的 kind=sheetset/duvet/pillowcase/
  // sheet/duvetset 全部产品；这些页面改展示 4 件套复制卡）。只隐藏不删除
  // （由 scripts/hide-bedding-non-four-types.js 生成）。
  'corduroy-pillow-covers-caramel-40x40-mk-pc-cord-caramel',
  'corduroy-pillow-covers-caramel-45x45-mk-pc-cord-caramel-45',
  'corduroy-pillow-covers-dustyrose-40x40-mk-pc-cord-dustyrose',
  'corduroy-pillow-covers-dustyrose-45x45-mk-pc-cord-dustyrose-45',
  'corduroy-pillow-covers-olive-40x40-mk-pc-cord-olive',
  'corduroy-pillow-covers-olive-45x45-mk-pc-cord-olive-45',
  'corduroy-pillow-covers-dustyblue-40x40-mk-pc-cord-dustyblue',
  'corduroy-pillow-covers-dustyblue-45x45-mk-pc-cord-dustyblue-45',
  'corduroy-pillow-covers-charcoal-40x40-mk-pc-cord-charcoal',
  'corduroy-pillow-covers-charcoal-45x45-mk-pc-cord-charcoal-45',
  'cotton-like-pillow-covers-sage-40x40-mk-pc-ctn-sage',
  'cotton-like-pillow-covers-sage-45x45-mk-pc-ctn-sage-45',
  'cotton-like-pillow-covers-cream-40x40-mk-pc-ctn-cream',
  'cotton-like-pillow-covers-cream-45x45-mk-pc-ctn-cream-45',
  'cotton-like-pillow-covers-blush-40x40-mk-pc-ctn-blush',
  'cotton-like-pillow-covers-blush-45x45-mk-pc-ctn-blush-45',
  'cotton-like-pillow-covers-dustyblue-40x40-mk-pc-ctn-dustyblue',
  'cotton-like-pillow-covers-dustyblue-45x45-mk-pc-ctn-dustyblue-45',
  'cotton-like-pillow-covers-lightgrey-40x40-mk-pc-ctn-lightgrey',
  'cotton-like-pillow-covers-lightgrey-45x45-mk-pc-ctn-lightgrey-45',
  'boucle-pillow-covers-white-45x45-mk-pc-boucle-white-45',
  'boucle-pillow-covers-oatmeal-45x45-mk-pc-boucle-oatmeal-45',
  'boucle-pillow-covers-dustyrose-45x45-mk-pc-boucle-dustyrose-45',
  'boucle-pillow-covers-sage-45x45-mk-pc-boucle-sage-45',
  'boucle-pillow-covers-white-40x40-mk-pc-boucle-white',
  'boucle-pillow-covers-oatmeal-40x40-mk-pc-boucle-oatmeal',
  'boucle-pillow-covers-dustyrose-40x40-mk-pc-boucle-dustyrose',
  'boucle-pillow-covers-sage-40x40-mk-pc-boucle-sage',
  'makimoo-washed-cotton-like-duvet-cover-only-gray-breathable-duvset-gray-duvet',
  'makimoo-cotton-percale-duvet-cover-only-sky-blue-queen-percale-sky-duvet',
  'makimoo-cotton-percale-duvet-cover-only-mist-grey-queen-percale-mist-duvet',
  'makimoo-cotton-percale-duvet-cover-only-coconut-milk-queen-percale-coconut-queen-duvet',
  'makimoo-cotton-percale-duvet-cover-only-nude-pink-queen-percale-nude-duvet',
  'makimoo-cotton-percale-jacquard-fine-stripe-duvet-cover-only-blush-pink-queen-percalestripe-petal-duvet',
  'makimoo-cotton-percale-jacquard-patchwork-duvet-cover-only-stone-grey-queen-percalepatch-stone-duvet',
  'makimoo-embossed-velvet-pom-pom-duvet-cover-only-olive-vine-queen-pompom4-vine-duvet',
  'makimoo-washed-cotton-jacquard-duvet-cover-only-cream-white-queen-washjac-cream-duvet',
  'makimoo-jacquard-velvet-duvet-cover-only-ivory-white-queen-veljac-ivory-duvet',
  'makimoo-cotton-percale-jacquard-pillowcases-set-of-2-queen-ivory-percalejac-ivory-pc-queen',
  'makimoo-cotton-percale-jacquard-pillowcases-set-of-2-queen-dusty-blue-percalejac-haze-pc-queen',
  'makimoo-embossed-velvet-fitted-sheet-only-olive-queen-pompom4-olive-sheet',
  'makimoo-washed-cotton-like-fitted-sheet-only-grey-queen-duvset-gray-sheet',
  'makimoo-cotton-percale-fitted-sheet-only-white-queen-percale-white-sheet',
  'makimoo-cotton-sateen-fitted-sheet-only-sage-green-queen-sateen4-sage-sheet',
  'makimoo-cotton-percale-jacquard-wide-stripe-duvet-cover-only-dusty-blue-queen-percalejac-haze-duvet',
  'makimoo-cotton-percale-duvet-cover-only-mist-grey-twin-percale-mist-twin-duvet',
  'makimoo-cotton-percale-duvet-cover-only-mist-grey-full-percale-mist-full-duvet',
  'makimoo-cotton-percale-duvet-cover-only-mist-grey-king-percale-mist-king-duvet',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-check-jacquard-sand-queen',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-jacquard-stripe-petal-queen',
  'makimoo-queen-sheet-set-4-piece-washed-cotton-stripe-sage-queen',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-gingham-grey-queen',
  'makimoo-queen-sheet-set-4-piece-linen-feel-heart-tan-queen',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-vine-queen',
  'makimoo-queen-sheet-set-4-piece-jacquard-velvet-ivory-queen',
  'makimoo-queen-sheet-set-4-piece-striped-velvet-mocha-queen',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-polka-blue-queen',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-blue-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-blue-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-blue-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-blue-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-coffee-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-coffee-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-coffee-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-coffee-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-lilac-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-lilac-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-lilac-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-lilac-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-mauve-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-mauve-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-mauve-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-mauve-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-moss-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-moss-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-moss-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-moss-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-plaid-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-plaid-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-plaid-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-plaid-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-sage-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-sage-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-sage-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-sage-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-slate-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-slate-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-slate-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-slate-king',
  'makimoo-twin-sheet-set-3-piece-soft-microfiber-tan-twin',
  'makimoo-full-sheet-set-4-piece-soft-microfiber-tan-full',
  'makimoo-queen-sheet-set-4-piece-soft-microfiber-tan-queen',
  'makimoo-king-sheet-set-4-piece-soft-microfiber-tan-king',
  'makimoo-twin-sheet-set-3-piece-soft-brushed-microfiber-beanred-twin',
  'makimoo-full-sheet-set-4-piece-soft-brushed-microfiber-beanred-full',
  'makimoo-queen-sheet-set-4-piece-soft-brushed-microfiber-beanred-queen',
  'makimoo-king-sheet-set-4-piece-soft-brushed-microfiber-beanred-king',
  'makimoo-twin-sheet-set-3-piece-soft-brushed-microfiber-beige-twin',
  'makimoo-full-sheet-set-4-piece-soft-brushed-microfiber-beige-full',
  'makimoo-queen-sheet-set-4-piece-soft-brushed-microfiber-beige-queen',
  'makimoo-king-sheet-set-4-piece-soft-brushed-microfiber-beige-king',
  'makimoo-twin-sheet-set-3-piece-soft-brushed-microfiber-gray-twin',
  'makimoo-full-sheet-set-4-piece-soft-brushed-microfiber-gray-full',
  'makimoo-queen-sheet-set-4-piece-soft-brushed-microfiber-gray-queen',
  'makimoo-king-sheet-set-4-piece-soft-brushed-microfiber-gray-king',
  'makimoo-twin-sheet-set-3-piece-soft-brushed-microfiber-pink-twin',
  'makimoo-full-sheet-set-4-piece-soft-brushed-microfiber-pink-full',
  'makimoo-queen-sheet-set-4-piece-soft-brushed-microfiber-pink-queen',
  'makimoo-king-sheet-set-4-piece-soft-brushed-microfiber-pink-king',
  'makimoo-twin-sheet-set-3-piece-soft-brushed-microfiber-white-twin',
  'makimoo-full-sheet-set-4-piece-soft-brushed-microfiber-white-full',
  'makimoo-queen-sheet-set-4-piece-soft-brushed-microfiber-white-queen',
  'makimoo-king-sheet-set-4-piece-soft-brushed-microfiber-white-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-coconut-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-coconut-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-coconut-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-coconut-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-euca-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-euca-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-euca-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-euca-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-lavender-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-lavender-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-lavender-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-lavender-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-mist-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-mist-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-mist-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-mist-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-nude-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-nude-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-nude-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-nude-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-sky-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-sky-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-sky-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-sky-king',
  'makimoo-twin-sheet-set-3-piece-cotton-sateen-beige-twin',
  'makimoo-full-sheet-set-4-piece-cotton-sateen-beige-full',
  'makimoo-queen-sheet-set-4-piece-cotton-sateen-beige-queen',
  'makimoo-king-sheet-set-4-piece-cotton-sateen-beige-king',
  'makimoo-twin-sheet-set-3-piece-cotton-sateen-cream-twin',
  'makimoo-full-sheet-set-4-piece-cotton-sateen-cream-full',
  'makimoo-queen-sheet-set-4-piece-cotton-sateen-cream-queen',
  'makimoo-king-sheet-set-4-piece-cotton-sateen-cream-king',
  'makimoo-twin-sheet-set-3-piece-cotton-sateen-mustard-twin',
  'makimoo-full-sheet-set-4-piece-cotton-sateen-mustard-full',
  'makimoo-queen-sheet-set-4-piece-cotton-sateen-mustard-queen',
  'makimoo-king-sheet-set-4-piece-cotton-sateen-mustard-king',
  'makimoo-twin-sheet-set-3-piece-cotton-sateen-olive-twin',
  'makimoo-full-sheet-set-4-piece-cotton-sateen-olive-full',
  'makimoo-queen-sheet-set-4-piece-cotton-sateen-olive-queen',
  'makimoo-king-sheet-set-4-piece-cotton-sateen-olive-king',
  'makimoo-twin-sheet-set-3-piece-cotton-sateen-taupe-twin',
  'makimoo-full-sheet-set-4-piece-cotton-sateen-taupe-full',
  'makimoo-queen-sheet-set-4-piece-cotton-sateen-taupe-queen',
  'makimoo-king-sheet-set-4-piece-cotton-sateen-taupe-king',
  'makimoo-twin-sheet-set-3-piece-cotton-sateen-terracotta-twin',
  'makimoo-full-sheet-set-4-piece-cotton-sateen-terracotta-full',
  'makimoo-queen-sheet-set-4-piece-cotton-sateen-terracotta-queen',
  'makimoo-king-sheet-set-4-piece-cotton-sateen-terracotta-king',
  'makimoo-twin-sheet-set-3-piece-washed-cotton-stripe-sagegreen-twin',
  'makimoo-full-sheet-set-4-piece-washed-cotton-stripe-sagegreen-full',
  'makimoo-king-sheet-set-4-piece-washed-cotton-stripe-sagegreen-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-blue-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-blue-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-blue-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-blue-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-coffee-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-coffee-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-coffee-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-coffee-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-lilac-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-lilac-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-lilac-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-lilac-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-mauve-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-mauve-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-mauve-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-mauve-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-moss-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-moss-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-moss-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-moss-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-plaid-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-plaid-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-plaid-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-plaid-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-sage-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-sage-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-sage-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-sage-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-slate-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-slate-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-slate-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-slate-king',
  'makimoo-twin-duvet-cover-only-soft-microfiber-tan-twin',
  'makimoo-full-duvet-cover-only-soft-microfiber-tan-full',
  'makimoo-queen-duvet-cover-only-soft-microfiber-tan-queen',
  'makimoo-king-duvet-cover-only-soft-microfiber-tan-king',
  'makimoo-twin-duvet-cover-only-soft-brushed-microfiber-beanred-twin',
  'makimoo-full-duvet-cover-only-soft-brushed-microfiber-beanred-full',
  'makimoo-queen-duvet-cover-only-soft-brushed-microfiber-beanred-queen',
  'makimoo-king-duvet-cover-only-soft-brushed-microfiber-beanred-king',
  'makimoo-twin-duvet-cover-only-soft-brushed-microfiber-beige-twin',
  'makimoo-full-duvet-cover-only-soft-brushed-microfiber-beige-full',
  'makimoo-queen-duvet-cover-only-soft-brushed-microfiber-beige-queen',
  'makimoo-king-duvet-cover-only-soft-brushed-microfiber-beige-king',
  'makimoo-twin-duvet-cover-only-soft-brushed-microfiber-gray-twin',
  'makimoo-full-duvet-cover-only-soft-brushed-microfiber-gray-full',
  'makimoo-king-duvet-cover-only-soft-brushed-microfiber-gray-king',
  'makimoo-twin-duvet-cover-only-soft-brushed-microfiber-pink-twin',
  'makimoo-full-duvet-cover-only-soft-brushed-microfiber-pink-full',
  'makimoo-queen-duvet-cover-only-soft-brushed-microfiber-pink-queen',
  'makimoo-king-duvet-cover-only-soft-brushed-microfiber-pink-king',
  'makimoo-twin-duvet-cover-only-soft-brushed-microfiber-white-twin',
  'makimoo-full-duvet-cover-only-soft-brushed-microfiber-white-full',
  'makimoo-queen-duvet-cover-only-soft-brushed-microfiber-white-queen',
  'makimoo-king-duvet-cover-only-soft-brushed-microfiber-white-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-coconut-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-coconut-full',
  'makimoo-king-duvet-cover-only-cotton-percale-coconut-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-euca-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-euca-full',
  'makimoo-queen-duvet-cover-only-cotton-percale-euca-queen',
  'makimoo-king-duvet-cover-only-cotton-percale-euca-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-lavender-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-lavender-full',
  'makimoo-queen-duvet-cover-only-cotton-percale-lavender-queen',
  'makimoo-king-duvet-cover-only-cotton-percale-lavender-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-nude-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-nude-full',
  'makimoo-king-duvet-cover-only-cotton-percale-nude-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-sky-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-sky-full',
  'makimoo-king-duvet-cover-only-cotton-percale-sky-king',
  'makimoo-twin-duvet-cover-only-cotton-sateen-beige-twin',
  'makimoo-full-duvet-cover-only-cotton-sateen-beige-full',
  'makimoo-queen-duvet-cover-only-cotton-sateen-beige-queen',
  'makimoo-king-duvet-cover-only-cotton-sateen-beige-king',
  'makimoo-twin-duvet-cover-only-cotton-sateen-cream-twin',
  'makimoo-full-duvet-cover-only-cotton-sateen-cream-full',
  'makimoo-queen-duvet-cover-only-cotton-sateen-cream-queen',
  'makimoo-king-duvet-cover-only-cotton-sateen-cream-king',
  'makimoo-twin-duvet-cover-only-cotton-sateen-mustard-twin',
  'makimoo-full-duvet-cover-only-cotton-sateen-mustard-full',
  'makimoo-queen-duvet-cover-only-cotton-sateen-mustard-queen',
  'makimoo-king-duvet-cover-only-cotton-sateen-mustard-king',
  'makimoo-twin-duvet-cover-only-cotton-sateen-olive-twin',
  'makimoo-full-duvet-cover-only-cotton-sateen-olive-full',
  'makimoo-queen-duvet-cover-only-cotton-sateen-olive-queen',
  'makimoo-king-duvet-cover-only-cotton-sateen-olive-king',
  'makimoo-twin-duvet-cover-only-cotton-sateen-taupe-twin',
  'makimoo-full-duvet-cover-only-cotton-sateen-taupe-full',
  'makimoo-queen-duvet-cover-only-cotton-sateen-taupe-queen',
  'makimoo-king-duvet-cover-only-cotton-sateen-taupe-king',
  'makimoo-twin-duvet-cover-only-cotton-sateen-terracotta-twin',
  'makimoo-full-duvet-cover-only-cotton-sateen-terracotta-full',
  'makimoo-queen-duvet-cover-only-cotton-sateen-terracotta-queen',
  'makimoo-king-duvet-cover-only-cotton-sateen-terracotta-king',
  'makimoo-twin-duvet-cover-only-washed-cotton-stripe-sagegreen-twin',
  'makimoo-full-duvet-cover-only-washed-cotton-stripe-sagegreen-full',
  'makimoo-queen-duvet-cover-only-washed-cotton-stripe-sagegreen-queen',
  'makimoo-king-duvet-cover-only-washed-cotton-stripe-sagegreen-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-blue-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-blue-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-blue-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-blue-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-coffee-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-coffee-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-coffee-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-coffee-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-lilac-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-lilac-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-lilac-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-lilac-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-mauve-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-mauve-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-mauve-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-mauve-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-moss-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-moss-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-moss-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-moss-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-plaid-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-plaid-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-plaid-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-plaid-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-sage-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-sage-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-sage-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-sage-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-slate-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-slate-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-slate-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-slate-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-microfiber-tan-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-microfiber-tan-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-microfiber-tan-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-microfiber-tan-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-brushed-microfiber-beanred-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-microfiber-beanred-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-microfiber-beanred-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-microfiber-beanred-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-brushed-microfiber-beige-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-microfiber-beige-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-microfiber-beige-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-microfiber-beige-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-brushed-microfiber-gray-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-microfiber-gray-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-microfiber-gray-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-microfiber-gray-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-brushed-microfiber-pink-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-microfiber-pink-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-microfiber-pink-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-microfiber-pink-king',
  'makimoo-twin-duvet-cover-set-2-piece-soft-brushed-microfiber-white-twin',
  'makimoo-full-duvet-cover-set-3-piece-soft-brushed-microfiber-white-full',
  'makimoo-queen-duvet-cover-set-3-piece-soft-brushed-microfiber-white-queen',
  'makimoo-king-duvet-cover-set-3-piece-soft-brushed-microfiber-white-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-sateen-beige-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-sateen-beige-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-sateen-beige-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-sateen-beige-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-sateen-cream-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-sateen-cream-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-sateen-cream-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-sateen-cream-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-sateen-mustard-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-sateen-mustard-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-sateen-mustard-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-sateen-mustard-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-sateen-olive-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-sateen-olive-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-sateen-olive-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-sateen-olive-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-sateen-taupe-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-sateen-taupe-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-sateen-taupe-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-sateen-taupe-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-sateen-terracotta-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-sateen-terracotta-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-sateen-terracotta-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-sateen-terracotta-king',
  'makimoo-twin-duvet-cover-set-2-piece-washed-cotton-stripe-sagegreen-twin',
  'makimoo-full-duvet-cover-set-3-piece-washed-cotton-stripe-sagegreen-full',
  'makimoo-queen-duvet-cover-set-3-piece-washed-cotton-stripe-sagegreen-queen',
  'makimoo-king-duvet-cover-set-3-piece-washed-cotton-stripe-sagegreen-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-blue-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-blue-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-blue-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-blue-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-coffee-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-coffee-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-coffee-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-coffee-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-lilac-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-lilac-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-lilac-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-lilac-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-mauve-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-mauve-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-mauve-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-mauve-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-moss-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-moss-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-moss-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-moss-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-plaid-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-plaid-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-plaid-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-plaid-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-sage-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-sage-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-sage-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-sage-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-slate-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-slate-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-slate-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-slate-king',
  'makimoo-twin-pillowcases-set-of-2-soft-microfiber-tan-twin',
  'makimoo-full-pillowcases-set-of-2-soft-microfiber-tan-full',
  'makimoo-queen-pillowcases-set-of-2-soft-microfiber-tan-queen',
  'makimoo-king-pillowcases-set-of-2-soft-microfiber-tan-king',
  'makimoo-twin-pillowcases-set-of-2-soft-brushed-microfiber-beanred-twin',
  'makimoo-full-pillowcases-set-of-2-soft-brushed-microfiber-beanred-full',
  'makimoo-queen-pillowcases-set-of-2-soft-brushed-microfiber-beanred-queen',
  'makimoo-king-pillowcases-set-of-2-soft-brushed-microfiber-beanred-king',
  'makimoo-twin-pillowcases-set-of-2-soft-brushed-microfiber-beige-twin',
  'makimoo-full-pillowcases-set-of-2-soft-brushed-microfiber-beige-full',
  'makimoo-queen-pillowcases-set-of-2-soft-brushed-microfiber-beige-queen',
  'makimoo-king-pillowcases-set-of-2-soft-brushed-microfiber-beige-king',
  'makimoo-twin-pillowcases-set-of-2-soft-brushed-microfiber-gray-twin',
  'makimoo-full-pillowcases-set-of-2-soft-brushed-microfiber-gray-full',
  'makimoo-queen-pillowcases-set-of-2-soft-brushed-microfiber-gray-queen',
  'makimoo-king-pillowcases-set-of-2-soft-brushed-microfiber-gray-king',
  'makimoo-twin-pillowcases-set-of-2-soft-brushed-microfiber-pink-twin',
  'makimoo-full-pillowcases-set-of-2-soft-brushed-microfiber-pink-full',
  'makimoo-queen-pillowcases-set-of-2-soft-brushed-microfiber-pink-queen',
  'makimoo-king-pillowcases-set-of-2-soft-brushed-microfiber-pink-king',
  'makimoo-twin-pillowcases-set-of-2-soft-brushed-microfiber-white-twin',
  'makimoo-full-pillowcases-set-of-2-soft-brushed-microfiber-white-full',
  'makimoo-queen-pillowcases-set-of-2-soft-brushed-microfiber-white-queen',
  'makimoo-king-pillowcases-set-of-2-soft-brushed-microfiber-white-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-coconut-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-coconut-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-coconut-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-coconut-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-euca-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-euca-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-euca-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-euca-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-lavender-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-lavender-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-lavender-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-lavender-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-mist-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-mist-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-mist-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-mist-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-nude-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-nude-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-nude-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-nude-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-sky-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-sky-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-sky-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-sky-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-sateen-beige-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-sateen-beige-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-sateen-beige-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-sateen-beige-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-sateen-cream-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-sateen-cream-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-sateen-cream-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-sateen-cream-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-sateen-mustard-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-sateen-mustard-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-sateen-mustard-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-sateen-mustard-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-sateen-olive-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-sateen-olive-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-sateen-olive-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-sateen-olive-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-sateen-taupe-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-sateen-taupe-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-sateen-taupe-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-sateen-taupe-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-sateen-terracotta-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-sateen-terracotta-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-sateen-terracotta-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-sateen-terracotta-king',
  'makimoo-twin-pillowcases-set-of-2-washed-cotton-stripe-sagegreen-twin',
  'makimoo-full-pillowcases-set-of-2-washed-cotton-stripe-sagegreen-full',
  'makimoo-queen-pillowcases-set-of-2-washed-cotton-stripe-sagegreen-queen',
  'makimoo-king-pillowcases-set-of-2-washed-cotton-stripe-sagegreen-king',
  'makimoo-twin-sheet-set-3-piece-cotton-blend-muslin-grey-twin-1025015219200-c1-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-blend-muslin-grey-full-1025015219200-c1-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-blend-muslin-grey-queen-1025015219200-c1-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-blend-muslin-grey-king-1025015219200-c1-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-blend-muslin-navy-twin-1025015219200-c2-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-blend-muslin-navy-full-1025015219200-c2-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-blend-muslin-navy-queen-1025015219200-c2-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-blend-muslin-navy-king-1025015219200-c2-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-blend-muslin-brown-twin-1025015219200-c3-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-blend-muslin-brown-full-1025015219200-c3-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-blend-muslin-brown-queen-1025015219200-c3-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-blend-muslin-brown-king-1025015219200-c3-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-gingham-black-twin-1071466105053-c1-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-gingham-black-full-1071466105053-c1-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-gingham-black-queen-1071466105053-c1-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-gingham-black-king-1071466105053-c1-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-polka-blue-twin-1071466105053-c10-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-polka-blue-full-1071466105053-c10-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-polka-blue-king-1071466105053-c10-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-checker-black-twin-1071466105053-c11-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-checker-black-full-1071466105053-c11-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-checker-black-queen-1071466105053-c11-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-checker-black-king-1071466105053-c11-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-gingham-blue-twin-1071466105053-c2-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-gingham-blue-full-1071466105053-c2-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-gingham-blue-queen-1071466105053-c2-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-gingham-blue-king-1071466105053-c2-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-gingham-grey-twin-1071466105053-c3-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-gingham-grey-full-1071466105053-c3-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-gingham-grey-king-1071466105053-c3-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-check-yellow-twin-1071466105053-c4-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-check-yellow-full-1071466105053-c4-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-check-yellow-queen-1071466105053-c4-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-check-yellow-king-1071466105053-c4-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-check-sage-pink-twin-1071466105053-c5-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-check-sage-pink-full-1071466105053-c5-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-check-sage-pink-queen-1071466105053-c5-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-check-sage-pink-king-1071466105053-c5-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-check-turquoise-twin-1071466105053-c6-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-check-turquoise-full-1071466105053-c6-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-check-turquoise-queen-1071466105053-c6-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-check-turquoise-king-1071466105053-c6-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-check-pink-twin-1071466105053-c7-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-check-pink-full-1071466105053-c7-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-check-pink-queen-1071466105053-c7-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-check-pink-king-1071466105053-c7-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-tartan-green-twin-1071466105053-c8-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-tartan-green-full-1071466105053-c8-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-tartan-green-queen-1071466105053-c8-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-tartan-green-king-1071466105053-c8-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-feel-polka-cream-twin-1071466105053-c9-sheetset',
  'makimoo-full-sheet-set-4-piece-cotton-feel-polka-cream-full-1071466105053-c9-sheetset',
  'makimoo-queen-sheet-set-4-piece-cotton-feel-polka-cream-queen-1071466105053-c9-sheetset',
  'makimoo-king-sheet-set-4-piece-cotton-feel-polka-cream-king-1071466105053-c9-sheetset',
  'makimoo-twin-sheet-set-3-piece-linen-feel-butterfly-mocha-twin-mk-btfly4-mocha-sheetset',
  'makimoo-full-sheet-set-4-piece-linen-feel-butterfly-mocha-full-mk-btfly4-mocha-sheetset',
  'makimoo-queen-sheet-set-4-piece-linen-feel-butterfly-mocha-queen-mk-btfly4-mocha-sheetset',
  'makimoo-king-sheet-set-4-piece-linen-feel-butterfly-mocha-king-mk-btfly4-mocha-sheetset',
  'makimoo-twin-sheet-set-3-piece-linen-feel-floral-grey-twin-mk-floral4-grey-sheetset',
  'makimoo-full-sheet-set-4-piece-linen-feel-floral-grey-full-mk-floral4-grey-sheetset',
  'makimoo-queen-sheet-set-4-piece-linen-feel-floral-grey-queen-mk-floral4-grey-sheetset',
  'makimoo-king-sheet-set-4-piece-linen-feel-floral-grey-king-mk-floral4-grey-sheetset',
  'makimoo-twin-sheet-set-3-piece-linen-feel-heart-tan-twin-mk-heart4-tan-sheetset',
  'makimoo-full-sheet-set-4-piece-linen-feel-heart-tan-full-mk-heart4-tan-sheetset',
  'makimoo-king-sheet-set-4-piece-linen-feel-heart-tan-king-mk-heart4-tan-sheetset',
  'makimoo-twin-sheet-set-3-piece-linen-feel-print-blue-twin-mk-print4-blue-sheetset',
  'makimoo-full-sheet-set-4-piece-linen-feel-print-blue-full-mk-print4-blue-sheetset',
  'makimoo-queen-sheet-set-4-piece-linen-feel-print-blue-queen-mk-print4-blue-sheetset',
  'makimoo-king-sheet-set-4-piece-linen-feel-print-blue-king-mk-print4-blue-sheetset',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-check-jacquard-sand-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-check-jacquard-sand-full',
  'makimoo-king-sheet-set-4-piece-cotton-percale-check-jacquard-sand-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-jacquard-haze-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-jacquard-haze-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-jacquard-haze-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-jacquard-haze-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-jacquard-rose-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-jacquard-rose-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-jacquard-rose-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-jacquard-rose-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-jacquard-patchwork-stone-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-jacquard-patchwork-stone-full',
  'makimoo-queen-sheet-set-4-piece-cotton-percale-jacquard-patchwork-stone-queen',
  'makimoo-king-sheet-set-4-piece-cotton-percale-jacquard-patchwork-stone-king',
  'makimoo-twin-sheet-set-3-piece-cotton-percale-jacquard-stripe-petal-twin',
  'makimoo-full-sheet-set-4-piece-cotton-percale-jacquard-stripe-petal-full',
  'makimoo-king-sheet-set-4-piece-cotton-percale-jacquard-stripe-petal-king',
  'makimoo-twin-sheet-set-3-piece-embossed-velvet-pom-pom-bloom-twin',
  'makimoo-full-sheet-set-4-piece-embossed-velvet-pom-pom-bloom-full',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-bloom-queen',
  'makimoo-king-sheet-set-4-piece-embossed-velvet-pom-pom-bloom-king',
  'makimoo-twin-sheet-set-3-piece-embossed-velvet-pom-pom-blush-twin',
  'makimoo-full-sheet-set-4-piece-embossed-velvet-pom-pom-blush-full',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-blush-queen',
  'makimoo-king-sheet-set-4-piece-embossed-velvet-pom-pom-blush-king',
  'makimoo-twin-sheet-set-3-piece-embossed-velvet-pom-pom-damask-twin',
  'makimoo-full-sheet-set-4-piece-embossed-velvet-pom-pom-damask-full',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-damask-queen',
  'makimoo-king-sheet-set-4-piece-embossed-velvet-pom-pom-damask-king',
  'makimoo-twin-sheet-set-3-piece-embossed-velvet-pom-pom-ink-twin',
  'makimoo-full-sheet-set-4-piece-embossed-velvet-pom-pom-ink-full',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-ink-queen',
  'makimoo-king-sheet-set-4-piece-embossed-velvet-pom-pom-ink-king',
  'makimoo-twin-sheet-set-3-piece-embossed-velvet-pom-pom-leaf-twin',
  'makimoo-full-sheet-set-4-piece-embossed-velvet-pom-pom-leaf-full',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-leaf-queen',
  'makimoo-king-sheet-set-4-piece-embossed-velvet-pom-pom-leaf-king',
  'makimoo-twin-sheet-set-3-piece-embossed-velvet-pom-pom-swirl-twin',
  'makimoo-full-sheet-set-4-piece-embossed-velvet-pom-pom-swirl-full',
  'makimoo-queen-sheet-set-4-piece-embossed-velvet-pom-pom-swirl-queen',
  'makimoo-king-sheet-set-4-piece-embossed-velvet-pom-pom-swirl-king',
  'makimoo-twin-sheet-set-3-piece-jacquard-velvet-ivory-twin',
  'makimoo-full-sheet-set-4-piece-jacquard-velvet-ivory-full',
  'makimoo-king-sheet-set-4-piece-jacquard-velvet-ivory-king',
  'makimoo-twin-sheet-set-3-piece-striped-velvet-charcoal-twin',
  'makimoo-full-sheet-set-4-piece-striped-velvet-charcoal-full',
  'makimoo-queen-sheet-set-4-piece-striped-velvet-charcoal-queen',
  'makimoo-king-sheet-set-4-piece-striped-velvet-charcoal-king',
  'makimoo-twin-sheet-set-3-piece-striped-velvet-denim-twin',
  'makimoo-full-sheet-set-4-piece-striped-velvet-denim-full',
  'makimoo-queen-sheet-set-4-piece-striped-velvet-denim-queen',
  'makimoo-king-sheet-set-4-piece-striped-velvet-denim-king',
  'makimoo-twin-sheet-set-3-piece-striped-velvet-mocha-twin',
  'makimoo-full-sheet-set-4-piece-striped-velvet-mocha-full',
  'makimoo-king-sheet-set-4-piece-striped-velvet-mocha-king',
  'makimoo-twin-sheet-set-3-piece-washed-cotton-jacquard-cream-twin',
  'makimoo-full-sheet-set-4-piece-washed-cotton-jacquard-cream-full',
  'makimoo-queen-sheet-set-4-piece-washed-cotton-jacquard-cream-queen',
  'makimoo-king-sheet-set-4-piece-washed-cotton-jacquard-cream-king',
  'makimoo-twin-duvet-cover-only-cotton-blend-muslin-grey-twin-1025015219200-c1-duvet',
  'makimoo-full-duvet-cover-only-cotton-blend-muslin-grey-full-1025015219200-c1-duvet',
  'makimoo-queen-duvet-cover-only-cotton-blend-muslin-grey-queen-1025015219200-c1-duvet',
  'makimoo-king-duvet-cover-only-cotton-blend-muslin-grey-king-1025015219200-c1-duvet',
  'makimoo-twin-duvet-cover-only-cotton-blend-muslin-navy-twin-1025015219200-c2-duvet',
  'makimoo-full-duvet-cover-only-cotton-blend-muslin-navy-full-1025015219200-c2-duvet',
  'makimoo-queen-duvet-cover-only-cotton-blend-muslin-navy-queen-1025015219200-c2-duvet',
  'makimoo-king-duvet-cover-only-cotton-blend-muslin-navy-king-1025015219200-c2-duvet',
  'makimoo-twin-duvet-cover-only-cotton-blend-muslin-brown-twin-1025015219200-c3-duvet',
  'makimoo-full-duvet-cover-only-cotton-blend-muslin-brown-full-1025015219200-c3-duvet',
  'makimoo-queen-duvet-cover-only-cotton-blend-muslin-brown-queen-1025015219200-c3-duvet',
  'makimoo-king-duvet-cover-only-cotton-blend-muslin-brown-king-1025015219200-c3-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-gingham-black-twin-1071466105053-c1-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-gingham-black-full-1071466105053-c1-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-gingham-black-queen-1071466105053-c1-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-gingham-black-king-1071466105053-c1-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-polka-blue-twin-1071466105053-c10-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-polka-blue-full-1071466105053-c10-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-polka-blue-queen-1071466105053-c10-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-polka-blue-king-1071466105053-c10-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-checker-black-twin-1071466105053-c11-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-checker-black-full-1071466105053-c11-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-checker-black-queen-1071466105053-c11-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-checker-black-king-1071466105053-c11-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-gingham-blue-twin-1071466105053-c2-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-gingham-blue-full-1071466105053-c2-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-gingham-blue-queen-1071466105053-c2-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-gingham-blue-king-1071466105053-c2-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-gingham-grey-twin-1071466105053-c3-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-gingham-grey-full-1071466105053-c3-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-gingham-grey-queen-1071466105053-c3-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-gingham-grey-king-1071466105053-c3-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-check-yellow-twin-1071466105053-c4-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-check-yellow-full-1071466105053-c4-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-check-yellow-queen-1071466105053-c4-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-check-yellow-king-1071466105053-c4-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-check-sage-pink-twin-1071466105053-c5-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-check-sage-pink-full-1071466105053-c5-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-check-sage-pink-queen-1071466105053-c5-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-check-sage-pink-king-1071466105053-c5-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-check-turquoise-twin-1071466105053-c6-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-check-turquoise-full-1071466105053-c6-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-check-turquoise-queen-1071466105053-c6-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-check-turquoise-king-1071466105053-c6-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-check-pink-twin-1071466105053-c7-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-check-pink-full-1071466105053-c7-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-check-pink-queen-1071466105053-c7-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-check-pink-king-1071466105053-c7-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-tartan-green-twin-1071466105053-c8-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-tartan-green-full-1071466105053-c8-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-tartan-green-queen-1071466105053-c8-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-tartan-green-king-1071466105053-c8-duvet',
  'makimoo-twin-duvet-cover-only-cotton-feel-polka-cream-twin-1071466105053-c9-duvet',
  'makimoo-full-duvet-cover-only-cotton-feel-polka-cream-full-1071466105053-c9-duvet',
  'makimoo-queen-duvet-cover-only-cotton-feel-polka-cream-queen-1071466105053-c9-duvet',
  'makimoo-king-duvet-cover-only-cotton-feel-polka-cream-king-1071466105053-c9-duvet',
  'makimoo-twin-duvet-cover-only-linen-feel-butterfly-mocha-twin-mk-btfly4-mocha-duvet',
  'makimoo-full-duvet-cover-only-linen-feel-butterfly-mocha-full-mk-btfly4-mocha-duvet',
  'makimoo-queen-duvet-cover-only-linen-feel-butterfly-mocha-queen-mk-btfly4-mocha-duvet',
  'makimoo-king-duvet-cover-only-linen-feel-butterfly-mocha-king-mk-btfly4-mocha-duvet',
  'makimoo-twin-duvet-cover-only-linen-feel-floral-grey-twin-mk-floral4-grey-duvet',
  'makimoo-full-duvet-cover-only-linen-feel-floral-grey-full-mk-floral4-grey-duvet',
  'makimoo-queen-duvet-cover-only-linen-feel-floral-grey-queen-mk-floral4-grey-duvet',
  'makimoo-king-duvet-cover-only-linen-feel-floral-grey-king-mk-floral4-grey-duvet',
  'makimoo-twin-duvet-cover-only-linen-feel-heart-tan-twin-mk-heart4-tan-duvet',
  'makimoo-full-duvet-cover-only-linen-feel-heart-tan-full-mk-heart4-tan-duvet',
  'makimoo-queen-duvet-cover-only-linen-feel-heart-tan-queen-mk-heart4-tan-duvet',
  'makimoo-king-duvet-cover-only-linen-feel-heart-tan-king-mk-heart4-tan-duvet',
  'makimoo-twin-duvet-cover-only-linen-feel-print-blue-twin-mk-print4-blue-duvet',
  'makimoo-full-duvet-cover-only-linen-feel-print-blue-full-mk-print4-blue-duvet',
  'makimoo-queen-duvet-cover-only-linen-feel-print-blue-queen-mk-print4-blue-duvet',
  'makimoo-king-duvet-cover-only-linen-feel-print-blue-king-mk-print4-blue-duvet',
  'makimoo-twin-duvet-cover-only-cotton-percale-check-jacquard-sand-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-check-jacquard-sand-full',
  'makimoo-queen-duvet-cover-only-cotton-percale-check-jacquard-sand-queen',
  'makimoo-king-duvet-cover-only-cotton-percale-check-jacquard-sand-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-jacquard-haze-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-jacquard-haze-full',
  'makimoo-king-duvet-cover-only-cotton-percale-jacquard-haze-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-jacquard-rose-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-jacquard-rose-full',
  'makimoo-queen-duvet-cover-only-cotton-percale-jacquard-rose-queen',
  'makimoo-king-duvet-cover-only-cotton-percale-jacquard-rose-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-jacquard-patchwork-stone-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-jacquard-patchwork-stone-full',
  'makimoo-king-duvet-cover-only-cotton-percale-jacquard-patchwork-stone-king',
  'makimoo-twin-duvet-cover-only-cotton-percale-jacquard-stripe-petal-twin',
  'makimoo-full-duvet-cover-only-cotton-percale-jacquard-stripe-petal-full',
  'makimoo-king-duvet-cover-only-cotton-percale-jacquard-stripe-petal-king',
  'makimoo-twin-duvet-cover-only-embossed-velvet-pom-pom-bloom-twin',
  'makimoo-full-duvet-cover-only-embossed-velvet-pom-pom-bloom-full',
  'makimoo-queen-duvet-cover-only-embossed-velvet-pom-pom-bloom-queen',
  'makimoo-king-duvet-cover-only-embossed-velvet-pom-pom-bloom-king',
  'makimoo-twin-duvet-cover-only-embossed-velvet-pom-pom-blush-twin',
  'makimoo-full-duvet-cover-only-embossed-velvet-pom-pom-blush-full',
  'makimoo-queen-duvet-cover-only-embossed-velvet-pom-pom-blush-queen',
  'makimoo-king-duvet-cover-only-embossed-velvet-pom-pom-blush-king',
  'makimoo-twin-duvet-cover-only-embossed-velvet-pom-pom-damask-twin',
  'makimoo-full-duvet-cover-only-embossed-velvet-pom-pom-damask-full',
  'makimoo-queen-duvet-cover-only-embossed-velvet-pom-pom-damask-queen',
  'makimoo-king-duvet-cover-only-embossed-velvet-pom-pom-damask-king',
  'makimoo-twin-duvet-cover-only-embossed-velvet-pom-pom-ink-twin',
  'makimoo-full-duvet-cover-only-embossed-velvet-pom-pom-ink-full',
  'makimoo-queen-duvet-cover-only-embossed-velvet-pom-pom-ink-queen',
  'makimoo-king-duvet-cover-only-embossed-velvet-pom-pom-ink-king',
  'makimoo-twin-duvet-cover-only-embossed-velvet-pom-pom-leaf-twin',
  'makimoo-full-duvet-cover-only-embossed-velvet-pom-pom-leaf-full',
  'makimoo-queen-duvet-cover-only-embossed-velvet-pom-pom-leaf-queen',
  'makimoo-king-duvet-cover-only-embossed-velvet-pom-pom-leaf-king',
  'makimoo-twin-duvet-cover-only-embossed-velvet-pom-pom-swirl-twin',
  'makimoo-full-duvet-cover-only-embossed-velvet-pom-pom-swirl-full',
  'makimoo-queen-duvet-cover-only-embossed-velvet-pom-pom-swirl-queen',
  'makimoo-king-duvet-cover-only-embossed-velvet-pom-pom-swirl-king',
  'makimoo-twin-duvet-cover-only-jacquard-velvet-ivory-twin',
  'makimoo-full-duvet-cover-only-jacquard-velvet-ivory-full',
  'makimoo-king-duvet-cover-only-jacquard-velvet-ivory-king',
  'makimoo-twin-duvet-cover-only-striped-velvet-charcoal-twin',
  'makimoo-full-duvet-cover-only-striped-velvet-charcoal-full',
  'makimoo-queen-duvet-cover-only-striped-velvet-charcoal-queen',
  'makimoo-king-duvet-cover-only-striped-velvet-charcoal-king',
  'makimoo-twin-duvet-cover-only-striped-velvet-denim-twin',
  'makimoo-full-duvet-cover-only-striped-velvet-denim-full',
  'makimoo-queen-duvet-cover-only-striped-velvet-denim-queen',
  'makimoo-king-duvet-cover-only-striped-velvet-denim-king',
  'makimoo-twin-duvet-cover-only-striped-velvet-mocha-twin',
  'makimoo-full-duvet-cover-only-striped-velvet-mocha-full',
  'makimoo-queen-duvet-cover-only-striped-velvet-mocha-queen',
  'makimoo-king-duvet-cover-only-striped-velvet-mocha-king',
  'makimoo-twin-duvet-cover-only-washed-cotton-jacquard-cream-twin',
  'makimoo-full-duvet-cover-only-washed-cotton-jacquard-cream-full',
  'makimoo-king-duvet-cover-only-washed-cotton-jacquard-cream-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-blend-muslin-grey-twin-1025015219200-c1-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-blend-muslin-grey-full-1025015219200-c1-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-blend-muslin-grey-queen-1025015219200-c1-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-blend-muslin-grey-king-1025015219200-c1-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-blend-muslin-navy-twin-1025015219200-c2-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-blend-muslin-navy-full-1025015219200-c2-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-blend-muslin-navy-queen-1025015219200-c2-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-blend-muslin-navy-king-1025015219200-c2-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-blend-muslin-brown-twin-1025015219200-c3-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-blend-muslin-brown-full-1025015219200-c3-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-blend-muslin-brown-queen-1025015219200-c3-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-blend-muslin-brown-king-1025015219200-c3-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-gingham-black-twin-1071466105053-c1-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-gingham-black-full-1071466105053-c1-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-gingham-black-queen-1071466105053-c1-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-gingham-black-king-1071466105053-c1-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-polka-blue-twin-1071466105053-c10-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-polka-blue-full-1071466105053-c10-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-polka-blue-queen-1071466105053-c10-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-polka-blue-king-1071466105053-c10-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-checker-black-twin-1071466105053-c11-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-checker-black-full-1071466105053-c11-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-checker-black-queen-1071466105053-c11-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-checker-black-king-1071466105053-c11-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-gingham-blue-twin-1071466105053-c2-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-gingham-blue-full-1071466105053-c2-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-gingham-blue-queen-1071466105053-c2-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-gingham-blue-king-1071466105053-c2-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-gingham-grey-twin-1071466105053-c3-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-gingham-grey-full-1071466105053-c3-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-gingham-grey-queen-1071466105053-c3-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-gingham-grey-king-1071466105053-c3-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-check-yellow-twin-1071466105053-c4-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-check-yellow-full-1071466105053-c4-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-check-yellow-queen-1071466105053-c4-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-check-yellow-king-1071466105053-c4-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-check-sage-pink-twin-1071466105053-c5-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-check-sage-pink-full-1071466105053-c5-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-check-sage-pink-queen-1071466105053-c5-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-check-sage-pink-king-1071466105053-c5-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-check-turquoise-twin-1071466105053-c6-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-check-turquoise-full-1071466105053-c6-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-check-turquoise-queen-1071466105053-c6-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-check-turquoise-king-1071466105053-c6-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-check-pink-twin-1071466105053-c7-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-check-pink-full-1071466105053-c7-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-check-pink-queen-1071466105053-c7-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-check-pink-king-1071466105053-c7-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-tartan-green-twin-1071466105053-c8-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-tartan-green-full-1071466105053-c8-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-tartan-green-queen-1071466105053-c8-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-tartan-green-king-1071466105053-c8-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-feel-polka-cream-twin-1071466105053-c9-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-cotton-feel-polka-cream-full-1071466105053-c9-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-feel-polka-cream-queen-1071466105053-c9-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-cotton-feel-polka-cream-king-1071466105053-c9-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-linen-feel-butterfly-mocha-twin-mk-btfly4-mocha-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-linen-feel-butterfly-mocha-full-mk-btfly4-mocha-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-linen-feel-butterfly-mocha-queen-mk-btfly4-mocha-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-linen-feel-butterfly-mocha-king-mk-btfly4-mocha-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-linen-feel-floral-grey-twin-mk-floral4-grey-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-linen-feel-floral-grey-full-mk-floral4-grey-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-linen-feel-floral-grey-queen-mk-floral4-grey-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-linen-feel-floral-grey-king-mk-floral4-grey-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-linen-feel-heart-tan-twin-mk-heart4-tan-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-linen-feel-heart-tan-full-mk-heart4-tan-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-linen-feel-heart-tan-queen-mk-heart4-tan-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-linen-feel-heart-tan-king-mk-heart4-tan-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-linen-feel-print-blue-twin-mk-print4-blue-duvetset',
  'makimoo-full-duvet-cover-set-3-piece-linen-feel-print-blue-full-mk-print4-blue-duvetset',
  'makimoo-queen-duvet-cover-set-3-piece-linen-feel-print-blue-queen-mk-print4-blue-duvetset',
  'makimoo-king-duvet-cover-set-3-piece-linen-feel-print-blue-king-mk-print4-blue-duvetset',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-percale-check-jacquard-sand-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-check-jacquard-sand-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-check-jacquard-sand-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-check-jacquard-sand-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-percale-jacquard-haze-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-jacquard-haze-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-jacquard-haze-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-jacquard-haze-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-percale-jacquard-rose-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-jacquard-rose-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-jacquard-rose-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-jacquard-rose-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-percale-jacquard-patchwork-stone-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-jacquard-patchwork-stone-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-jacquard-patchwork-stone-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-jacquard-patchwork-stone-king',
  'makimoo-twin-duvet-cover-set-2-piece-cotton-percale-jacquard-stripe-petal-twin',
  'makimoo-full-duvet-cover-set-3-piece-cotton-percale-jacquard-stripe-petal-full',
  'makimoo-queen-duvet-cover-set-3-piece-cotton-percale-jacquard-stripe-petal-queen',
  'makimoo-king-duvet-cover-set-3-piece-cotton-percale-jacquard-stripe-petal-king',
  'makimoo-twin-duvet-cover-set-2-piece-embossed-velvet-pom-pom-bloom-twin',
  'makimoo-full-duvet-cover-set-3-piece-embossed-velvet-pom-pom-bloom-full',
  'makimoo-queen-duvet-cover-set-3-piece-embossed-velvet-pom-pom-bloom-queen',
  'makimoo-king-duvet-cover-set-3-piece-embossed-velvet-pom-pom-bloom-king',
  'makimoo-twin-duvet-cover-set-2-piece-embossed-velvet-pom-pom-blush-twin',
  'makimoo-full-duvet-cover-set-3-piece-embossed-velvet-pom-pom-blush-full',
  'makimoo-queen-duvet-cover-set-3-piece-embossed-velvet-pom-pom-blush-queen',
  'makimoo-king-duvet-cover-set-3-piece-embossed-velvet-pom-pom-blush-king',
  'makimoo-twin-duvet-cover-set-2-piece-embossed-velvet-pom-pom-damask-twin',
  'makimoo-full-duvet-cover-set-3-piece-embossed-velvet-pom-pom-damask-full',
  'makimoo-queen-duvet-cover-set-3-piece-embossed-velvet-pom-pom-damask-queen',
  'makimoo-king-duvet-cover-set-3-piece-embossed-velvet-pom-pom-damask-king',
  'makimoo-twin-duvet-cover-set-2-piece-embossed-velvet-pom-pom-ink-twin',
  'makimoo-full-duvet-cover-set-3-piece-embossed-velvet-pom-pom-ink-full',
  'makimoo-queen-duvet-cover-set-3-piece-embossed-velvet-pom-pom-ink-queen',
  'makimoo-king-duvet-cover-set-3-piece-embossed-velvet-pom-pom-ink-king',
  'makimoo-twin-duvet-cover-set-2-piece-embossed-velvet-pom-pom-leaf-twin',
  'makimoo-full-duvet-cover-set-3-piece-embossed-velvet-pom-pom-leaf-full',
  'makimoo-queen-duvet-cover-set-3-piece-embossed-velvet-pom-pom-leaf-queen',
  'makimoo-king-duvet-cover-set-3-piece-embossed-velvet-pom-pom-leaf-king',
  'makimoo-twin-duvet-cover-set-2-piece-embossed-velvet-pom-pom-swirl-twin',
  'makimoo-full-duvet-cover-set-3-piece-embossed-velvet-pom-pom-swirl-full',
  'makimoo-queen-duvet-cover-set-3-piece-embossed-velvet-pom-pom-swirl-queen',
  'makimoo-king-duvet-cover-set-3-piece-embossed-velvet-pom-pom-swirl-king',
  'makimoo-twin-duvet-cover-set-2-piece-jacquard-velvet-ivory-twin',
  'makimoo-full-duvet-cover-set-3-piece-jacquard-velvet-ivory-full',
  'makimoo-queen-duvet-cover-set-3-piece-jacquard-velvet-ivory-queen',
  'makimoo-king-duvet-cover-set-3-piece-jacquard-velvet-ivory-king',
  'makimoo-twin-duvet-cover-set-2-piece-striped-velvet-charcoal-twin',
  'makimoo-full-duvet-cover-set-3-piece-striped-velvet-charcoal-full',
  'makimoo-queen-duvet-cover-set-3-piece-striped-velvet-charcoal-queen',
  'makimoo-king-duvet-cover-set-3-piece-striped-velvet-charcoal-king',
  'makimoo-twin-duvet-cover-set-2-piece-striped-velvet-denim-twin',
  'makimoo-full-duvet-cover-set-3-piece-striped-velvet-denim-full',
  'makimoo-queen-duvet-cover-set-3-piece-striped-velvet-denim-queen',
  'makimoo-king-duvet-cover-set-3-piece-striped-velvet-denim-king',
  'makimoo-twin-duvet-cover-set-2-piece-striped-velvet-mocha-twin',
  'makimoo-full-duvet-cover-set-3-piece-striped-velvet-mocha-full',
  'makimoo-queen-duvet-cover-set-3-piece-striped-velvet-mocha-queen',
  'makimoo-king-duvet-cover-set-3-piece-striped-velvet-mocha-king',
  'makimoo-twin-duvet-cover-set-2-piece-washed-cotton-jacquard-cream-twin',
  'makimoo-full-duvet-cover-set-3-piece-washed-cotton-jacquard-cream-full',
  'makimoo-queen-duvet-cover-set-3-piece-washed-cotton-jacquard-cream-queen',
  'makimoo-king-duvet-cover-set-3-piece-washed-cotton-jacquard-cream-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-blend-muslin-grey-twin-1025015219200-c1-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-blend-muslin-grey-full-1025015219200-c1-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-blend-muslin-grey-queen-1025015219200-c1-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-blend-muslin-grey-king-1025015219200-c1-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-blend-muslin-navy-twin-1025015219200-c2-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-blend-muslin-navy-full-1025015219200-c2-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-blend-muslin-navy-queen-1025015219200-c2-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-blend-muslin-navy-king-1025015219200-c2-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-blend-muslin-brown-twin-1025015219200-c3-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-blend-muslin-brown-full-1025015219200-c3-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-blend-muslin-brown-queen-1025015219200-c3-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-blend-muslin-brown-king-1025015219200-c3-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-gingham-black-twin-1071466105053-c1-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-gingham-black-full-1071466105053-c1-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-gingham-black-queen-1071466105053-c1-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-gingham-black-king-1071466105053-c1-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-polka-blue-twin-1071466105053-c10-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-polka-blue-full-1071466105053-c10-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-polka-blue-queen-1071466105053-c10-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-polka-blue-king-1071466105053-c10-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-checker-black-twin-1071466105053-c11-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-checker-black-full-1071466105053-c11-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-checker-black-queen-1071466105053-c11-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-checker-black-king-1071466105053-c11-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-gingham-blue-twin-1071466105053-c2-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-gingham-blue-full-1071466105053-c2-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-gingham-blue-queen-1071466105053-c2-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-gingham-blue-king-1071466105053-c2-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-gingham-grey-twin-1071466105053-c3-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-gingham-grey-full-1071466105053-c3-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-gingham-grey-queen-1071466105053-c3-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-gingham-grey-king-1071466105053-c3-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-check-yellow-twin-1071466105053-c4-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-check-yellow-full-1071466105053-c4-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-check-yellow-queen-1071466105053-c4-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-check-yellow-king-1071466105053-c4-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-check-sage-pink-twin-1071466105053-c5-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-check-sage-pink-full-1071466105053-c5-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-check-sage-pink-queen-1071466105053-c5-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-check-sage-pink-king-1071466105053-c5-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-check-turquoise-twin-1071466105053-c6-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-check-turquoise-full-1071466105053-c6-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-check-turquoise-queen-1071466105053-c6-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-check-turquoise-king-1071466105053-c6-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-check-pink-twin-1071466105053-c7-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-check-pink-full-1071466105053-c7-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-check-pink-queen-1071466105053-c7-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-check-pink-king-1071466105053-c7-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-tartan-green-twin-1071466105053-c8-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-tartan-green-full-1071466105053-c8-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-tartan-green-queen-1071466105053-c8-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-tartan-green-king-1071466105053-c8-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-feel-polka-cream-twin-1071466105053-c9-pc',
  'makimoo-full-pillowcases-set-of-2-cotton-feel-polka-cream-full-1071466105053-c9-pc',
  'makimoo-queen-pillowcases-set-of-2-cotton-feel-polka-cream-queen-1071466105053-c9-pc',
  'makimoo-king-pillowcases-set-of-2-cotton-feel-polka-cream-king-1071466105053-c9-pc',
  'makimoo-twin-pillowcases-set-of-2-linen-feel-butterfly-mocha-twin-mk-btfly4-mocha-pc',
  'makimoo-full-pillowcases-set-of-2-linen-feel-butterfly-mocha-full-mk-btfly4-mocha-pc',
  'makimoo-queen-pillowcases-set-of-2-linen-feel-butterfly-mocha-queen-mk-btfly4-mocha-pc',
  'makimoo-king-pillowcases-set-of-2-linen-feel-butterfly-mocha-king-mk-btfly4-mocha-pc',
  'makimoo-twin-pillowcases-set-of-2-linen-feel-floral-grey-twin-mk-floral4-grey-pc',
  'makimoo-full-pillowcases-set-of-2-linen-feel-floral-grey-full-mk-floral4-grey-pc',
  'makimoo-queen-pillowcases-set-of-2-linen-feel-floral-grey-queen-mk-floral4-grey-pc',
  'makimoo-king-pillowcases-set-of-2-linen-feel-floral-grey-king-mk-floral4-grey-pc',
  'makimoo-twin-pillowcases-set-of-2-linen-feel-heart-tan-twin-mk-heart4-tan-pc',
  'makimoo-full-pillowcases-set-of-2-linen-feel-heart-tan-full-mk-heart4-tan-pc',
  'makimoo-queen-pillowcases-set-of-2-linen-feel-heart-tan-queen-mk-heart4-tan-pc',
  'makimoo-king-pillowcases-set-of-2-linen-feel-heart-tan-king-mk-heart4-tan-pc',
  'makimoo-twin-pillowcases-set-of-2-linen-feel-print-blue-twin-mk-print4-blue-pc',
  'makimoo-full-pillowcases-set-of-2-linen-feel-print-blue-full-mk-print4-blue-pc',
  'makimoo-queen-pillowcases-set-of-2-linen-feel-print-blue-queen-mk-print4-blue-pc',
  'makimoo-king-pillowcases-set-of-2-linen-feel-print-blue-king-mk-print4-blue-pc',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-check-jacquard-sand-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-check-jacquard-sand-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-check-jacquard-sand-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-check-jacquard-sand-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-jacquard-haze-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-jacquard-haze-full',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-jacquard-haze-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-jacquard-rose-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-jacquard-rose-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-jacquard-rose-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-jacquard-rose-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-jacquard-patchwork-stone-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-jacquard-patchwork-stone-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-jacquard-patchwork-stone-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-jacquard-patchwork-stone-king',
  'makimoo-twin-pillowcases-set-of-2-cotton-percale-jacquard-stripe-petal-twin',
  'makimoo-full-pillowcases-set-of-2-cotton-percale-jacquard-stripe-petal-full',
  'makimoo-queen-pillowcases-set-of-2-cotton-percale-jacquard-stripe-petal-queen',
  'makimoo-king-pillowcases-set-of-2-cotton-percale-jacquard-stripe-petal-king',
  'makimoo-twin-pillowcases-set-of-2-embossed-velvet-pom-pom-bloom-twin',
  'makimoo-full-pillowcases-set-of-2-embossed-velvet-pom-pom-bloom-full',
  'makimoo-queen-pillowcases-set-of-2-embossed-velvet-pom-pom-bloom-queen',
  'makimoo-king-pillowcases-set-of-2-embossed-velvet-pom-pom-bloom-king',
  'makimoo-twin-pillowcases-set-of-2-embossed-velvet-pom-pom-blush-twin',
  'makimoo-full-pillowcases-set-of-2-embossed-velvet-pom-pom-blush-full',
  'makimoo-queen-pillowcases-set-of-2-embossed-velvet-pom-pom-blush-queen',
  'makimoo-king-pillowcases-set-of-2-embossed-velvet-pom-pom-blush-king',
  'makimoo-twin-pillowcases-set-of-2-embossed-velvet-pom-pom-damask-twin',
  'makimoo-full-pillowcases-set-of-2-embossed-velvet-pom-pom-damask-full',
  'makimoo-queen-pillowcases-set-of-2-embossed-velvet-pom-pom-damask-queen',
  'makimoo-king-pillowcases-set-of-2-embossed-velvet-pom-pom-damask-king',
  'makimoo-twin-pillowcases-set-of-2-embossed-velvet-pom-pom-ink-twin',
  'makimoo-full-pillowcases-set-of-2-embossed-velvet-pom-pom-ink-full',
  'makimoo-queen-pillowcases-set-of-2-embossed-velvet-pom-pom-ink-queen',
  'makimoo-king-pillowcases-set-of-2-embossed-velvet-pom-pom-ink-king',
  'makimoo-twin-pillowcases-set-of-2-embossed-velvet-pom-pom-leaf-twin',
  'makimoo-full-pillowcases-set-of-2-embossed-velvet-pom-pom-leaf-full',
  'makimoo-queen-pillowcases-set-of-2-embossed-velvet-pom-pom-leaf-queen',
  'makimoo-king-pillowcases-set-of-2-embossed-velvet-pom-pom-leaf-king',
  'makimoo-twin-pillowcases-set-of-2-embossed-velvet-pom-pom-swirl-twin',
  'makimoo-full-pillowcases-set-of-2-embossed-velvet-pom-pom-swirl-full',
  'makimoo-queen-pillowcases-set-of-2-embossed-velvet-pom-pom-swirl-queen',
  'makimoo-king-pillowcases-set-of-2-embossed-velvet-pom-pom-swirl-king',
  'makimoo-twin-pillowcases-set-of-2-jacquard-velvet-ivory-twin',
  'makimoo-full-pillowcases-set-of-2-jacquard-velvet-ivory-full',
  'makimoo-queen-pillowcases-set-of-2-jacquard-velvet-ivory-queen',
  'makimoo-king-pillowcases-set-of-2-jacquard-velvet-ivory-king',
  'makimoo-twin-pillowcases-set-of-2-striped-velvet-charcoal-twin',
  'makimoo-full-pillowcases-set-of-2-striped-velvet-charcoal-full',
  'makimoo-queen-pillowcases-set-of-2-striped-velvet-charcoal-queen',
  'makimoo-king-pillowcases-set-of-2-striped-velvet-charcoal-king',
  'makimoo-twin-pillowcases-set-of-2-striped-velvet-denim-twin',
  'makimoo-full-pillowcases-set-of-2-striped-velvet-denim-full',
  'makimoo-queen-pillowcases-set-of-2-striped-velvet-denim-queen',
  'makimoo-king-pillowcases-set-of-2-striped-velvet-denim-king',
  'makimoo-twin-pillowcases-set-of-2-striped-velvet-mocha-twin',
  'makimoo-full-pillowcases-set-of-2-striped-velvet-mocha-full',
  'makimoo-queen-pillowcases-set-of-2-striped-velvet-mocha-queen',
  'makimoo-king-pillowcases-set-of-2-striped-velvet-mocha-king',
  'makimoo-twin-pillowcases-set-of-2-washed-cotton-jacquard-cream-twin',
  'makimoo-full-pillowcases-set-of-2-washed-cotton-jacquard-cream-full',
  'makimoo-queen-pillowcases-set-of-2-washed-cotton-jacquard-cream-queen',
  'makimoo-king-pillowcases-set-of-2-washed-cotton-jacquard-cream-king',
]);

export function isHiddenProduct(p: { handle: string }): boolean {
  return HIDDEN_HANDLE_PREFIXES.some(pre => p.handle.startsWith(pre)) || HIDDEN_HANDLES.has(p.handle);
}

/** Merge local product data with Shopify data (prices, availability, variant IDs) and materials overrides (title, bullets, images) */
export function enrichProductsWithShopifyData(products: MakimooProduct[]): MakimooProduct[] {
  return products.filter(p => !isHiddenProduct(p)).map(rawProduct => {
    const product = applyMaterialsData(rawProduct);
    const asinLower = product.asin.toLowerCase();
    // 精简标题（≤100 字符、去品牌词），素材库标题之后的最终覆盖；无手工条目时自动精简
    const shortTitle = SHORT_TITLES[asinLower] || autoShortenTitle(product.title);
    const titled = shortTitle !== product.title ? { ...product, title: shortTitle } : product;
    // 分类归一化（productType + tags）；产品级覆盖（CATEGORY_OVERRIDES）优先于标题规则（2026-10-20 用户定）
    const catOverride = CATEGORY_OVERRIDES[asinLower];
    const normalizedCat = catOverride || normalizeCategory(titled.productType, titled.title);
    const categorized = {
      ...titled,
      productType: normalizedCat,
      tags: catOverride ? [normalizedCat] : titled.tags.map(t => normalizeCategory(t, titled.title)),
      // 二级分类：用完整标题（精简前）判定，避免关键词被截断
      subcategory: classifyProduct(
        normalizedCat,
        product.title,
        asinLower
      ),
    };
    // 图片顺序完全以素材库为准（--keep-order 同步），不做类目级重排
    const finalProduct = categorized;
    const shopifyEntry = SHOPIFY_MAP[asinLower];
    const materialsImages = MATERIALS_MAP[asinLower]?.images;
    // 老产品（无素材库条目）的本地重拍/AI 主图覆盖，优先于 Shopify CDN 图
    const galleryOverride = GALLERY_IMAGES_OVERRIDES[asinLower];
    const galleryImages = materialsImages || galleryOverride;
    if (!shopifyEntry) {
      return galleryImages
        ? { ...finalProduct, hasShopifyData: false, shopifyImages: galleryImages }
        : { ...finalProduct, hasShopifyData: false };
    }
    return {
      ...finalProduct,
      hasShopifyData: true,
      shopifyVariantId: shopifyEntry.variantId,
      shopifyAvailable: shopifyEntry.availableForSale,
      // Use Shopify price unless it's $0.0 (needs fix), then fallback to local price
      shopifyPrice: shopifyEntry.priceNeedsFix ? finalProduct.priceRange.minVariantPrice.amount : shopifyEntry.price,
      shopifyCurrencyCode: shopifyEntry.currencyCode,
      // 素材库图片优先于 Shopify CDN 图（shopifyImages 是全站图片显示的第一通道）
      shopifyImages: galleryImages || shopifyEntry.images,
      shopifyWeight: shopifyEntry.weight,
      shopifyWeightUnit: shopifyEntry.weightUnit,
    };
  })
  // 评价汇总注入（2026-11-15 上线方案 1.6 评价策略重构）：只注入 admin 审核发布的真实评价
  // 聚合（reviews.json，按 handle）——AI 计划评价全面下线，不再出现在星级行/卡片/JSON-LD；
  // 无真实评价 = 不注入（消费方按缺省隐藏星级，PDP 评价位由 V2BrandReviewBlock 品牌级引用顶替）
  .map(p => {
    const stats = getRealReviewStats(p.handle);
    if (!stats) return p;
    return { ...p, rating: stats.rating, reviewCount: stats.reviewCount };
  })
  // 运营字段覆盖（批次 3 任务 3.3）：admin-overrides.json 的 descriptions/featuredImage——
  // 描述覆盖 PDP About 区/详情切分/JSON-LD（同一 description 字段）；主图进 featuredImage
  // 优先级链（卡片/PDP 已有 featuredImage 优先逻辑）。改回原值 = 后台清空该字段再发布（撤销）
  .map(p => {
    const desc = ADMIN_OVERRIDES.descriptions?.[p.handle];
    const img = ADMIN_OVERRIDES.featuredImage?.[p.handle];
    if (!desc && !img) return p;
    return {
      ...p,
      ...(desc ? { description: desc, descriptionHtml: desc.split(/\n\s*\n|\.\s+|\.\s*$/).filter(s => s.trim().length > 0).map(s => `<p>${s.trim().replace(/\s*\.\s*$/, '')}.</p>`).join('') } : {}),
      ...(img ? { featuredImage: img } : {}),
    };
  });
}

export function getProductByHandle(handle: string): MakimooProduct | undefined {
  const product = PRODUCTS_DATA.find(p => p.handle === handle);
  if (!product) return undefined;
  return enrichProductsWithShopifyData([product])[0];
}

export function getProductsByCategory(category: string): MakimooProduct[] {
  // 先 enrich（含分类归一化），再按归一化后的分类过滤
  const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
  if (!category) return enriched;
  return enriched.filter(p =>
    p.productType.toLowerCase() === category.toLowerCase() ||
    p.tags.some(t => t.toLowerCase().includes(category.toLowerCase()))
  );
}

export function searchProducts(query: string): MakimooProduct[] {
  const q = query.toLowerCase();
  const filtered = PRODUCTS_DATA.filter(p =>
    p.title.toLowerCase().includes(q) ||
    p.description.toLowerCase().includes(q)
  );
  return enrichProductsWithShopifyData(filtered);
}
