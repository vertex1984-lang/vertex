'use client';

/**
 * My Rewards（P0 2026-12-15 收口）：P1 只读占位。积分/券包/推荐的发放、兑换、
 * 推荐资金权益一律不启用；旧 emailHash 券包查询不再作为账号能力暴露
 * （email 不再是买家身份依据）。账号信息架构与安全只读能力待 P1 评审后接入。
 */
export default function RewardsClient() {
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal">My Rewards</h2>
        <div className="rounded-2xl border border-dashed border-warm-gray bg-cream/60 p-8 text-center">
          <p className="text-sm font-semibold text-charcoal-light">Rewards are being prepared.</p>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-charcoal-light">
            Points, coupons and referral perks will appear here in a later phase — read-only at
            first. Nothing is issued, redeemed or transferred yet.
          </p>
        </div>
      </section>
    </div>
  );
}
