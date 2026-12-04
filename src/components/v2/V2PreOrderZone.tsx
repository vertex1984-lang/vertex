import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2ProductCard from '@/components/v2/V2ProductCard';
import { MakimooProduct } from '@/data/products';
import { mergedPreorderGroups, MergedPreorder } from '@/data/preorder';
import { DROP_REPRESENTATIVES } from './V2DropLatest';

/**
 * 类目页预售专区（2026-11-26 用户定，首发 bedding 页用）：
 * 正常网格上方的推广条——Apple 式一行标题 + 压图白字卡（含购买进度条），
 * 与首页 The Latest 区同一视觉语言。
 * 选品 = 预售配置 ∩ 传入的本类目产品（配置驱动，admin 换款自动跟随）；
 * 同款多尺寸合并一卡（2026-11-27 用户定：代表卡进 PDP，进度条/尺寸按全组口径）；
 * 正常网格不排除预售款（同日用户定方案 A：专区是推广位，允许与下方网格重复）。
 * 2026-11-28 用户定：选品收窄为首页 Drop 01 同款 4 款代表（DROP_REPRESENTATIVES，
 * 定义在 V2DropLatest），卡片规格与首页 Drop 01 一致
 * （68vw 移动端横滑 → lg:flex-1 lg:min-w-[440px]，V2CarouselRow 溢出出箭头）。
 */
export default function V2PreOrderZone({ products }: { products: MakimooProduct[] }) {
  const byHandle = new Map(products.map((p) => [p.handle, p] as const));
  const groups = mergedPreorderGroups();
  const picks = DROP_REPRESENTATIVES.map((h) => ({
    product: byHandle.get(h),
    group: groups.find((g) => g.repHandle === h),
  })).filter((x): x is { product: MakimooProduct; group: MergedPreorder } =>
    Boolean(x.product && x.group),
  );
  if (picks.length === 0) return null; // 本类目无预售配置时零痕迹

  return (
    /* 2026-12-04 用户定：bedding 页三大区间距增大（mb-10 lg:mb-14 → mb-14 lg:mb-24，
       与上方区域的空隙加大 mt-8 lg:mt-14；同日补充：移动端再大一点 mt-8 → mt-12，桌面端不变） */
    <div className="mt-12 lg:mt-14 mb-14 lg:mb-24">
      {/* Apple 式标题（同首页 The Latest 口径）；2026-12-04 用户定：bedding 页桌面端标题大两号
          （lg:text-2xl → lg:text-4xl，移动端与副标题不变；本组件全类目共用，但目前仅 bedding 有预售配置） */}
      <h2 className="text-xl lg:text-4xl font-extrabold tracking-tight text-charcoal">
        The First Drop.{' '}
        <span className="block lg:inline mt-1 lg:mt-0 text-base lg:text-xl font-semibold text-brand">
          Pre-order now — 30% off · In-house design.
        </span>
      </h2>
      {/* 卡片规格与首页 Drop 01 区一致（2026-11-28 用户定）：移动端 68vw 横滑，
          桌面 flex-1 + min-w-[440px] 恒定不压缩、溢出出箭头 */}
      {/* 2026-12-04 用户定：标题与卡片间距 mt-5 → mt-8，与首页 The Latest 区一致 */}
      <V2CarouselRow className="mt-8 flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 lg:gap-6 lg:pb-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {picks.map(({ product, group }) => (
          <div key={product.handle} className="w-[68vw] shrink-0 snap-start lg:w-auto lg:flex-1 lg:min-w-[440px]">
            <V2ProductCard
              product={product}
              overlayInfo
              sizesLabel={group.sizesLabel}
              scarcity={{ claimed: group.claimed, total: group.total }}
            />
          </div>
        ))}
      </V2CarouselRow>
      {/* 与正常网格的区隔（发丝线 + "All Bedding" 小标题）2026-11-28 移至 V2BeddingShop：
          心愿区（Unlocking next）插入本区与网格之间后，区隔须夹在所有推广区与网格之间才正确 */}
    </div>
  );
}
