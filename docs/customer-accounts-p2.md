# Customer Accounts P2 交付记录（2026-12-15，社交 customerId 化 + Checkout buyerIdentity）

> 状态：构建、本地自测与独立复测全绿；未提交、未 push/PR/部署。**领导 2026-12-16 决定：暂不提交**，再次提交须其重新明确同意。最终证据见 §4.4。
> 基线：`4313432d` + P1 未提交改动（领导选定叠加执行）。逐文件批次归属见 §3。
> 缺口补齐批（2026-12-16，owner-requirements-conformance 三缺口）：订单逐单链接（orders.ts 查询+映射加 `statusPageUrl`，仅 https，字段缺失降级重试一次）；账号心愿单（WishlistGrid 共用组件，/favorites 与 /account/wishlist 同界面，云端∪本机）；点赞场景索引 `likes:{customerId}` + `GET /api/social/like?mine=1`（索引为提示，权威 like: 记录逐项回查；所有 like: 写路径含迁移同步维护索引）。harness 现 **242 passed / 0 failed**；批次归属：orders.ts/AccountOrdersSummary/account-orders.ts 属 P1 缺口一批，WishlistGrid/favorites/page/account/wishlist/page/register/page 属 P1 缺口二批，_social-store 索引 helper/like.ts/migrate 索引维护/AccountLikedScenes/AccountHeader/AccountFavoritesCard/account/page 属缺口三批。**lead 审核更正**：根 tsc 不代表可构建——next build 曾被 lint 拦（未使用导入/变量，lead 已修并重建 1241 页通过）；完成标准增补「带环境变量 next build 必须 exit 0」；218 vs 220 为对账口径差异，以 harness 自报数为准；/account 收藏卡片链接改指 /account/wishlist（合理变化，见 p1 文档记录）。

## 1. 范围对照（工作单 §P2）

### 2a. 社交数据 customerId 键化

目标键结构全部落地（新数据一律 customerId 键；旧键只读不写，迁移归 P3）：

| 键 | 实现 |
|---|---|
| `like:{imageId}:{customerId}` | P0 已完成，本批仅回归（harness 全绿） |
| `comment:{sceneSlug}:{customerId}` | 新端点 `functions/api/social/comment.ts`：登录买家 POST 存 `pending`（**UGC 正式发布仍是 gate**，无发布端点）；GET 只读本人；游客 200 `loggedIn:false` 走 P0 匿名审核口径（不伪造身份） |
| `wishlist:{customerId}:{handle}` | 新端点 `functions/api/social/wishlist.ts`：预防性加固后采用逐项键（避免并发合并丢更新）；GET 完整分页读本人；POST `{merge}` 幂等合并、`{remove}` 显式删除；游客 200 `loggedIn:false` 保持本机；身份降级 503 retryable。与已退役旧 `/api/wishlist`（410）完全独立，`wl:*` 不读取不迁移 |
| `pointslog / ent / referral / ugc` | 仅键结构与数据访问层（`_social-store.ts` key builders + read/write），零发放/兑换/奖励逻辑；UI 维持 P1 "not enabled" 口径 |

前端：`src/lib/favorites.ts` 云同步升级（pull/merge/sync，全部同源端点）；`/favorites` 页登录后显式 "Sync to my account" 合并引导（本机 → 云端幂等合并后拉回全量并集，只增不删，绝不静默覆盖；游客零改动）。最终 lead 源码审计补齐浏览器侧全量边界：本地 ID 按每批最多 1000 条顺序发送，不再静默 `slice(0, 500)`；任一批失败、响应异常或 `truncated:true` 均停止并返回失败，全部批次成功后才拉回云端全量；已成功的批次依靠服务端逐项幂等安全重试。迁移触发入口 `AccountSocialModules`（P3，见 p3 文档）。

### 2b. Checkout buyerIdentity

- 新端点 `functions/api/shopify-auth/checkout.ts`（POST，sameOriginGuard + verified 会话）：
  - **服务端**用会话 accessToken 对 `cartId` 执行 Storefront `cartBuyerIdentityUpdate`，再单独重取 `checkoutUrl`（防陈旧）；**token/customerId 绝不回传浏览器**。
  - 客户端 `src/lib/checkout-identity.ts` `getCheckoutCart()` 包装 cart 页与 MiniCart 的 `validateCheckout` getCart 回调：取到有效 cart 且有会话迹象（展示级 hint，非鉴权）才调用；返回的新 URL 用于实际跳转。
  - 游客（无 hint）：**零额外请求**，路径与 P0 完全一致；游客结账完整保留。
  - 降级矩阵（harness 全覆盖）：游客 `loggedIn:false`；身份降级（refresh 故障）`degraded + loggedIn:false` 游客兜底；Storefront 网络/500 → `degraded` 兜底保留现有 URL；`buyerIdentity` 被拒（userErrors）→ 诚实透出 `buyerIdentityApplied:false + buyerIdentityErrors` 且仍返回最新 checkoutUrl；cart 无效 → `cart-invalid`；GET 405。
- **技术方案记录（工作单授权 build 决定）**：选择「结账时点服务端绑定」而非「每次购物车 mutation 代理」——理由：① 游客购物车路径保持 P0 逐字节一致；② token 刷新/旋转后的同步由「每次结账用当前会话 token 重设」天然覆盖（重设幂等）；③ 避免把全部购物车 mutation 代理化引入回归面。
- **API 形态差异（如实记录，不硬编码绕过）**：交接文档口径 `buyerIdentity.customerAccessToken` 接受经典 Storefront customer token；P0 买家 token 是 Customer Account API token，真实环境下 Shopify 可能以 userErrors 拒绝。端点按实测形态诚实透出 userErrors（harness 有此负例），前端照常以最新 checkoutUrl 游客结账兜底。**最终实测属 H 阶段（真实凭证）**。
- Storefront endpoint：`https://{SHOPIFY_SHOP_DOMAIN}/api/{version}/graphql.json`——shop 来自 env（非硬编码）；版本 env `SHOPIFY_STOREFRONT_API_VERSION` 可覆盖（默认 2025-07，Cart buyerIdentity 字段完整）；出站统一 `OUTBOUND_UA`。

## 2. 红线遵守

- 未启用任何积分/券/推荐奖励/UGC 发布/资金权益（pointslog/ent/referral/ugc 仅结构层；评论 pending 不发布）。
- 未整并 feat/order-points-final。
- **P0 安全语义改动清单：空**。OAuth/status/logout/_cors/_shopify-auth 等 P0 核心文件零修改；新端点全部复用现有导出（`sameOriginGuard`/`resolveActorDetailed`/`readShopifySessionDetailed`/`OUTBOUND_UA`/`emailToUid`）。唯一 P0 区域文件改动是后续经 lead 明示授权的 `functions/api/social/like.ts` **M5 计数投影集成**：仅接入迁移去重后的共享重算口径，身份、action journal、防重放与本人 `liked` 语义不变，详见 p3 文档 §3.1。
- 购物车总计/PDP/目录未动；无死循环、无假登录；locale=en 口径不变。

## 3. 逐文件批次归属

### P2 批次（本文件）

| 文件 | 归属 | 说明 |
|---|---|---|
| `functions/api/social/_social-store.ts` | **P2**（含 P3 迁移函数，见 p3 文档） | 新增：键构造/读写/心愿单合并/迁移 |
| `functions/api/social/comment.ts` | **P2** | 新增 |
| `functions/api/social/wishlist.ts` | **P2** | 新增（旧 `functions/api/wishlist.ts` 410 未动） |
| `functions/api/shopify-auth/checkout.ts` | **P2** | 新增 |
| `src/lib/favorites.ts` | **P2** | 修改：云同步层升级（本地收藏逻辑未动） |
| `src/lib/checkout-identity.ts` | **P2** | 新增 |
| `src/app/(v2)/favorites/page.tsx` | **P2** | 修改：登录合并引导 |
| `src/app/(v2)/cart/page.tsx`、`src/components/MiniCart.tsx` | **P2** | 修改：checkout 跳转改用重取 URL（仅结算跳转点） |
| `src/components/v2/AccountSocialModules.tsx` | **P2+P3** | P1 已有 logout=local 提示（P1 批次改动）；本批追加 P3 迁移触发 effect |

### P1 批次（上一批，仍未提交，见 docs/customer-accounts-p1.md）

`scripts/customer-accounts-p0-test.cjs`（P1 订单摘要部分）、`src/app/(v2)/account/page.tsx`、`src/app/(v2)/account/orders/page.tsx`、`functions/api/shopify-auth/orders.ts`、`src/components/v2/AccountOrdersSummary.tsx`、`src/lib/account-orders.ts`、`docs/customer-accounts-p1.md`。

### P3 批次（见 docs/customer-accounts-p3.md）

`functions/api/social/migrate.ts`、`AccountSocialModules.tsx` 迁移触发、`scripts/customer-accounts-p0-test.cjs` P2/P3 部分、`docs/customer-accounts-p3.md`、本文件。

## 4. 自测证据（全 exit 0）

```powershell
& $node scripts\customer-accounts-p0-test.cjs   # 最终：220 passed, 0 failed（含 M5 与浏览器分批合并回归）
& $node node_modules\typescript\bin\tsc --noEmit                    # 根 tsc
& $node node_modules\typescript\bin\tsc -p <temp functions config>  # Functions strict（临时配置验后删除）
$env:NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN='shop.test'; $env:NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN='test-storefront-token'
& $node node_modules\next\dist\bin\next build   # 编译/类型/静态导出
git diff --check
```

P2 harness 矩阵：评论登录绑定/游客不伪造/GET 本人/跨源 403；心愿单合并幂等/重复合并不重复/显式删除/游客本机/降级 503；**FAIL-W 修复批负例**（KV put 故障 merge/remove → 503 retryable 且数据保持故障前原值；KV get 故障 merge → 503 绝不按空表覆盖写、原数据保留；GET 读故障 → 503 不假空表；OPTIONS 204+CORS 头）；checkout 游客直跳/登录绑定/URL 重取/响应无 token customerId/userErrors 诚实透出/网络故障 degraded/身份降级游客兜底/GET 405；旧 410 端点仍封死。

## 4.1 修复批（验证 FAIL-W + CONCERN 顺手闭合，2026-12-16）

1. **FAIL-W**：`_social-store.ts` wishlist merge/remove 的 writeJson 失败此前被忽略（KV put 故障仍 200 假成功）。修复：`mergeWishlist`/`removeFromWishlist` 写失败返回 null → 端点 503 `{ok:false, retryable:true}`（与 P0 降级口径一致）。
2. **读故障覆盖写风险**：`readWishlist` 改用严格读取（`readJsonStrict`，KV get 抛错向调用方传播）——读故障返回 null，端点 503，**绝不按空表覆盖写**；GET 读故障同样 503 不返回假空表。
3. **OPTIONS CORS 头 CONCERN**：comment.ts/wishlist.ts OPTIONS 改用站内 `corsPreflight()`（204 + 标准 CORS 头）；migrate.ts 补 OPTIONS handler 同口径。
4. **口径确认记录**：Storefront API 版本采用 env `SHOPIFY_STOREFRONT_API_VERSION` + 默认 2025-07——与 CA discovery「禁止硬编码」约束属不同 API 族，豁免记录成立（Cart buyerIdentity 为 Storefront 族字段，无 discovery 元数据可依）。

## 4.2 预防性加固批（2026-12-16，工作单 preventive-hardening）

1. **FAIL-C wishlist 并发丢更新**：结构 v2 = 逐项键 `wishlist:{customerId}:{handle}`（put/delete/list 天然逐项幂等），取代单文档读—改—写。并发 addA/addB、add/remove、重复 merge 不丢项（harness LatencyKV 并发矩阵）；完整分页列举（600 项实测全量返回，无静默截断）；单请求 >1000 项显式 `truncated:true` 上报（不再静默 500 上限）；批量部分写失败 → 503 + `failedHandles`，重试逐项收敛。**结构变化说明：功能未部署，无生产新结构数据迁移负担。**
2. **CONCERN-M1 migrate 并发/日志**：逐项日志 `migrationlog:{customerId}:{sourceKey}` 取代整档读—改—写（不丢条目）；写入前查该条日志——已存在即 skip（不重复副作用/不双报）；best-effort single-flight `migratelock:{customerId}`（60s 内 inFlight 早退）；copied 仅计数据写入实际成功者，target-exists 计 skipped；**KV 无事务，绝不宣称绝对 exactly-once，重试/并发最终收敛**。
3. **CONCERN-M2 UGC 写失败**：复制写失败记 `failed`（绝不计 copied/完成）；端点 failed>0 → 503 retryable；重试幂等，目标已存在（用户后来产生的数据）→ target-exists 不覆盖。另修复：迁移 raw 字符串复制改原值保真（消除 JSON 双重编码）。
4. **CONCERN-D A→B/bfcache**：`AccountOrdersSummary` 按 customerId 失效缓存，退出/切号立即清空旧订单；pageshow（bfcache persisted）重新核验并单次刷新（无死循环）。`V2InspirationRoomRow` 本地 liked/counts map 在 bfcache 恢复时清空回落服务端权威基线（本人 ❤ 实时口径不变，延迟收敛计数口径不变）。harness 含源码级守卫断言（组件无法在 node 渲染）。
5. **FAIL-H migrate 部分失败标记**（验证复测唯一阻断）：`failed>0` 时 migratemap 写 `done:false`（未完成），绝不写 done:true——早退仅对真正完成生效；single-flight 锁运行结束即释放（不阻塞后续重试）。harness 全链路负例：首跑定向注入 2/3 失败 → 503 retryable + done:false + copied=1 仅计成功项；故障撤销重试 → 200、copied=2 仅补失败项、已复制项 skip 不双报、失败项补齐、全部成功后 done:true；三跑 → previouslyMigrated:true 零副作用；并发 single-flight inFlight 早退回归。
6. **最终浏览器全量边界补差**：`mergeFavoritesToCloud` 不再截断为 500 条；1001 个本地 ID 实测按 `1000+1` 顺序两批发送，全部成功后才拉回云端完整并集。任一批非 OK、响应契约异常、`loggedIn:false` 或服务端 `truncated:true` 均返回 null、停止后续拉取，不把部分同步伪装为成功。`_social-store.ts` 同步清理旧聚合心愿单注释/死类型，并将迁移锁注释校正为实际的“60 秒时间戳新鲜度窗口”，不冒充 KV TTL 自动过期（无运行行为变化）。

N/A 记录（工作单）：「我的点赞 >500」与公开评论 Load more 当前分支无对应攻击面；旧积分/退款/折扣码/OTP/订单认领本批未触碰。

## 4.3 原自测证据（加固前，基线记录）

```powershell
& $node scripts\customer-accounts-p0-test.cjs   # 163 passed, 0 failed
& $node node_modules\typescript\bin\tsc --noEmit                    # 根 tsc
& $node node_modules\typescript\bin\tsc -p <temp functions config>  # Functions strict（临时配置验后删除）
$env:NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN='shop.test'; $env:NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN='test-storefront-token'
& $node node_modules\next\dist\bin\next build   # 编译/类型/静态导出
git diff --check
```

P2 harness 矩阵：评论登录绑定/游客不伪造/GET 本人/跨源 403；心愿单合并幂等/重复合并不重复/显式删除/游客本机/降级 503；checkout 游客直跳/登录绑定/URL 重取/响应无 token customerId/userErrors 诚实透出/网络故障 degraded/身份降级游客兜底/GET 405；旧 410 端点仍封死。

## 4.4 最终增量与完整证据链（2026-12-16，当前工作树）

- 最终完整链由 `D:\opencode_workspace\customer-accounts-lead\run-final-regression-chain.cjs` 顺序执行并逐项校验真实退出码与正向摘要：主 harness **220/220**、adversarial replay **14/14**、有效 orders proxy **14/14**、hardening **24/24**、FAIL-H **13/13**、M5 + IndexFailKV **20/20**，全部 `exit 0 / fail=0`。日志：`D:\opencode_workspace\report\customer-accounts-p0-verification\p2p3-regression-20261216.log`；最终 SHA-256：`281ea514d2b16715ecbee46e5f6051695c350dda25c3d450004637a72fd950ca`。
- 独立验证窗口最新诊断 `final-chain-diagnosis.md`：此前五项失败全部为测试脚本的类型比较、场景时序或旧预期问题，产品运行代码无回归；修复脚本后 hardening 24/24、FAIL-H 13/13、P2/P3 runtime 22/22，原始点赞值/JSON 值保真、活跃锁 inFlight、过期锁重试、M5 计数排除及 done 后零新副作用均保留覆盖。浏览器分批增量另由 `favorites-batch-retest-result.md` 独立复测 PASS（fav-merge runtime 5/5、主 harness 220/220、双 TypeScript 0）。
- 最新前端行为增量之后重新执行完整 `next build`：`exit 0`，Next 报告 **1241 pages generated**。最终根 TypeScript 与 Functions strict TypeScript 均 `exit 0`。旧 `<img>` 与 Storefront 版本提示仍存在，非本批新增阻断。
- 当前基线 HEAD 仍为 `4313432db12416bbb8b317b053bfaab60c4e1280`；交付边界为 **10 个 tracked 修改 + 12 个 untracked 新增 = 22 个文件**，未 commit、未 push/PR/merge/deploy。上述证据均为本地/Mock/静态构建，不替代 H 阶段真实 Shopify 与真实 KV 验收。

## 5. 未做项与原因

- `checkoutUrl` 逐单真实跳转/`buyerIdentity` 真实接受度：属 H 阶段（真实凭证实测，按 §1 记录差异）。
- 积分/券/推荐/UGC 发布激活：gate 明令禁止。
- 旧云心愿（`wl:*`）读写与迁移：单独评审项（P2 未读取；P3 明确不迁移）。
- 购物车 mutation 全量代理化：方案择优放弃（理由见 §1），如 H 阶段实测需要再评审。
