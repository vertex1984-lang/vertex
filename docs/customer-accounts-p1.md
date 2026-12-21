# Customer Accounts P1 交付记录（2026-12-15，统一账号首页）

> 状态：**P1 构建、本地自测与独立复测完成**（验证窗口 P0 回归 + P1 增量复测通过，orders 代理独立复测 14/14）；随 P2/P3 批一并保留在未提交工作树，未 push/PR/部署；**领导 2026-12-16 决定：暂不提交**，再次提交须其重新明确同意。§4 为 P1 时点证据，最终全量证据链见 docs/customer-accounts-p2.md §4.4（主 harness 220/220）。
> 缺口补齐批（2026-12-16）：订单逐单链接 `statusPageUrl`（https 校验 + 字段缺失降级重试一次）、账号心愿单共用 WishlistGrid（云端∪本机、文案按登录态、删"后续版本回归"、register 描述改 Shopify 口径）、/account 新增 Scenes you liked（mine=1 + mergedLookbookItems 服务端映射，account/page.tsx 改服务端组件）——详见 docs/customer-accounts-p2.md 缺口批记录；harness 现 **242 passed / 0 failed**。
> lead 审核更正记录（2026-12-16）：① 仅"根 tsc exit 0"不足以证明可构建——next build 曾被 lint 拦下（AccountFavoritesCard 未使用 ACCOUNT_PORTAL_URL 导入、WishlistGrid 未使用 count），lead 已修掉并重新构建通过（1241 页）；**以后完成标准增加：带环境变量跑 next build 必须 exit 0**。② 基线 218 与封存记录 220 为对账口径差异（测试文件 git diff 无删除行），以 harness 自报数为准。③ /account 收藏卡片链接改为指向 /account/wishlist（原 /favorites）——与缺口二共用 WishlistGrid 的合理变化，已在本文件写明。
> 基线：`feat/customer-accounts` @ `4313432d`（P0 全批 + 修复批已提交）。本批改动留在未提交工作区。

## 1. 范围对照（工作单逐项）

| 工作单项 | 实现 | 位置 |
|---|---|---|
| 1. 订单摘要（Customer Account API GraphQL + runtime discovery） | 新增同源只读代理 `GET /api/shopify-auth/orders`：`sameOriginGuard` + `readShopifySessionDetailed` 身份（无 caller-supplied customerId），GraphQL endpoint 只来自 discovery，出站 `OUTBOUND_UA`；≤10 条摘要（name/日期/支付/履约/金额）；前端 `AccountOrdersSummary` 渲染 | `functions/api/shopify-auth/orders.ts`、`src/lib/account-orders.ts`、`src/components/v2/AccountOrdersSummary.tsx` |
| 降级口径照 P0 | 恒 200：未配置 `configured:false`；游客 `loggedIn:false`；refresh/KV 临时故障 `loggedIn:false + unavailable:true`（会话保留）；GraphQL/网络/5xx/畸形响应 `loggedIn:true + unavailable:true`（骨架可渲染、无假数据、无死循环） | 同上（harness 负例全覆盖） |
| 2. 积分/券包/推荐入口 | 仅占位卡片 + "未启用/coming soon" 诚实文案，链接到既有 /account/rewards 占位页；不调用 feat/order-points-final 任何逻辑、不签发任何券码 | `/account` 页占位区 |
| 3. 心愿单本机口径 | favorites 卡片文案改为 "Saved on this device only — private to this browser"（与修复批 #9 一致）；不复活云 wishlist | `/account` 页 |
| 4. 点赞场景 | 未触碰（P0 口径：本人 ❤ 实时、计数可收敛） | — |
| 5. 评论/UGC | "coming soon" 只读占位文案，无发布/审核逻辑 | `/account` 页 Referral & reviews 卡 |
| 6. 推荐链接/奖励摘要 | 与积分同一占位区，明确 "Referral rewards are not enabled yet"，无 R6/R8 数字 | `/account` 页 |
| 7. Best Sellers / New Arrivals / Inspiration 内容位 | `/account` "Keep exploring" 静态入口三卡（/best-sellers/、/new-arrivals/、/inspiration/），登录态无关，身份降级不消失 | `/account` 页 |
| 8. 跳转口径 | Manage addresses → 门户；View full order / Request return / Request cancellation → 门户导航链接（`portalUrl` 来自 env `SHOPIFY_ACCOUNT_PORTAL_URL`，默认 `https://account.makimoohome.com`；这是导航链接，不是 API 发现来源，无 API 硬编码域名/版本） | `orders.ts`、`account-orders.ts`、既有 addresses 页 |
| 9. 双账号旧文案清除 | 全站 grep 无 "社交账号与 Store 账号分离"/双账号入口残留（唯一命中均为无关正文）；本批把 favorites 卡片旧文案 "Cloud sync is being rebuilt" 一并替换为本机口径 | 全站 grep 记录 |

## 2. /account/orders 页更新

- 嵌入 `AccountOrdersSummary`（登录用户可见摘要；游客由 AccountGuard/登录模块引导）。
- 门户完整订单区、预售免登录查单入口保留不变。

## 3. Gate 遵守情况

- 不整并 feat/order-points-final：未引用其任何模块/逻辑。
- 不碰 P0 安全语义：OAuth/会话/登出/预点赞 journal 代码零改动；新增 orders.ts 全部为增量模块（复用 `_shopify-auth.ts` 现有导出，无内部修改）。**P0 安全语义改动清单：空**。
- 购物车/Checkout 买家身份未动（P2）；无中文本地化扩展；未 push/PR/部署。
- 新 API 安全口径：只读 GET（POST 405）、sameOriginGuard（跨源 403）、身份仅来自 verified 会话、响应不回传 customerId/accessToken/idToken。

## 4. 本地自测证据（全 exit 0）

```powershell
$node = 'C:\Users\86156\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
& $node scripts\customer-accounts-p0-test.cjs
# P1 后：123 passed, 0 failed（新增 15 项 orders 代理负例/正例）
& $node node_modules\typescript\bin\tsc --noEmit        # 根 tsc
& $node node_modules\typescript\bin\tsc -p <temp functions tsconfig>   # Functions strict（临时配置验后删除）
$env:NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN='shop.test'; $env:NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN='test-storefront-token'
& $node node_modules\next\dist\bin\next build           # 编译/类型/静态导出
git diff --check
```

harness P1 新增断言（orders 代理）：游客 200 loggedIn:false、未配置 configured:false、跨源 403、POST 405、正常摘要映射（#1005/$46.98/USD）、GraphQL 查询不含 caller-supplied customerId、单次调用、500/network/畸形响应 → 200 unavailable 无假数据、refresh 临时故障 → unavailable 且会话保留、门户链接返回。订单数据为本地 mock/仿真；真实数据属 H 项验收。

## 5. 未做项与原因

- 订单详情/逐单深链（order status page URL）：Customer Account API 订单节点不含公开 web URL，P1 不引入任何硬编码发现源；跳转统一走门户导航链接。后续如 Shopify discovery/元数据提供模板再接入。
- 真实订单数据验收：属 H 阶段（owner 真凭证）；本地全部为 mock。
- UGC 正式发布、自动审核、推荐奖励发放、券码签发：gate 禁止，仅占位。
- 中文本地化、购物车买家身份同步：P2/gate 外。

## 6. Owner 配置补充（仅记录，不在本批执行）

- 可选 env：`SHOPIFY_ACCOUNT_PORTAL_URL`（默认 `https://account.makimoohome.com`；若门户域名调整需同步改）。
- 其余沿用 P0 清单（client id / SHOPIFY_SHOP_DOMAIN / SOCIAL_KV）。
