import { v2url } from '@/lib/v2paths';
import { mergedLookbookItems } from '@/data/lookbook-hotspots';
import AccountSocialModules from '@/components/v2/AccountSocialModules';
import AccountOrdersSummary from '@/components/v2/AccountOrdersSummary';
import AccountLikedScenes, { type LikedSceneMeta } from '@/components/v2/AccountLikedScenes';
import AccountHeader from '@/components/v2/AccountHeader';
import AccountFavoritesCard from '@/components/v2/AccountFavoritesCard';
import { ACCOUNT_PORTAL_URL } from '@/lib/account-orders';

/**
 * /account 统一账号首页（P1 2026-12-15；缺口三 2026-12-16 改为服务端组件）：
 * - 订单摘要：Customer Account API GraphQL（同源代理 + runtime discovery），逐单
 *   statusPageUrl 深链；降级骨架可渲染、诚实提示
 * - Scenes you liked：mine=1 权威列表 + mergedLookbookItems 服务端映射（可进场景页、可取消）
 * - 地址/订单/退货 → Shopify 托管门户；favorites 卡片文案按登录态区分
 * - 积分/券包：按 NEXT_PUBLIC_POINTS_ENABLED 显示正式入口或未启用文案；推荐：未启用
 * - Best Sellers / New Arrivals / Inspiration 内容位：登录态无关
 * - ?logout=local：明示「本设备已退出，Shopify 统一退出未完成」
 */
export default function AccountOverviewPage() {
  const pointsEnabled = process.env.NEXT_PUBLIC_POINTS_ENABLED === '1';
  // 服务端构建 imageId → 场景卡映射（mergedLookbookItems 依赖产品库，只能服务端用）
  const scenesByImage: Record<string, LikedSceneMeta> = {};
  for (const item of mergedLookbookItems()) {
    if (item.image && !scenesByImage[item.image]) {
      scenesByImage[item.image] = { href: item.href, image: item.image, alt: item.alt };
    }
  }

  return (
    <div className="space-y-8">
      <AccountHeader />

      <AccountSocialModules />

      <AccountOrdersSummary />

      <AccountLikedScenes scenesByImage={scenesByImage} />

      <section className="grid gap-3 sm:grid-cols-3">
        <a
          href={ACCOUNT_PORTAL_URL}
          className="rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50"
        >
          <p className="text-sm font-semibold text-charcoal">Orders &amp; addresses</p>
          <p className="mt-0.5 text-xs text-charcoal-light">
            Manage addresses, full orders, returns and Buy again in your Shopify portal.
          </p>
        </a>
        <AccountFavoritesCard />
        <a href={v2url('/orders/track/')} className="rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50">
          <p className="text-sm font-semibold text-charcoal">Track a pre-order</p>
          <p className="mt-0.5 text-xs text-charcoal-light">Follow your order from workshop to door, no sign-in needed.</p>
        </a>
      </section>

      {/* 内容位：登录态无关，纯站内静态入口，身份降级不消失 */}
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-charcoal">Keep exploring</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <a href={v2url('/best-sellers/')} className="rounded-2xl border border-warm-gray bg-cream/50 p-4 transition hover:border-brand/50">
            <p className="text-sm font-semibold text-charcoal">Best Sellers</p>
            <p className="mt-0.5 text-xs text-charcoal-light">Our most-loved pieces, tried and ready to ship.</p>
          </a>
          <a href={v2url('/new-arrivals/')} className="rounded-2xl border border-warm-gray bg-cream/50 p-4 transition hover:border-brand/50">
            <p className="text-sm font-semibold text-charcoal">New Arrivals</p>
            <p className="mt-0.5 text-xs text-charcoal-light">Fresh from the workshop — see what just landed.</p>
          </a>
          <a href={v2url('/inspiration/')} className="rounded-2xl border border-warm-gray bg-cream/50 p-4 transition hover:border-brand/50">
            <p className="text-sm font-semibold text-charcoal">Inspiration</p>
            <p className="mt-0.5 text-xs text-charcoal-light">Real rooms, shoppable looks, style ideas.</p>
          </a>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <a href={v2url('/account/rewards/')} className={`rounded-2xl border bg-cream/60 p-4 transition hover:border-brand/50 ${pointsEnabled ? 'border-warm-gray' : 'border-dashed border-warm-gray opacity-80 hover:opacity-100'}`}>
          <p className={`text-sm font-semibold ${pointsEnabled ? 'text-charcoal' : 'text-charcoal-light'}`}>Rewards</p>
          <p className="mt-0.5 text-xs text-charcoal-light">
            {pointsEnabled
              ? 'View your points, redeem rewards and find your discount codes.'
              : 'Points and coupons are being prepared — nothing is issued or redeemed yet.'}
          </p>
        </a>
        <div className="rounded-2xl border border-dashed border-warm-gray bg-cream/60 p-4 opacity-80">
          <p className="text-sm font-semibold text-charcoal-light">Referral perks &amp; reviews</p>
          <p className="mt-0.5 text-xs text-charcoal-light">
            Referral rewards are not enabled yet. Product reviews are moderated separately — community
            features are coming soon.
          </p>
        </div>
      </section>
    </div>
  );
}
