# Customer Accounts P0 交付记录（2026-12-15）

> 状态：**P0 代码完成，本地自测通过，未提交、未推送、未部署，等待独立 verification**。
> 本文件是开发与复验说明，不代表真实 Shopify / 生产环境验收。

## 1. 基线、边界与交付状态

- 工作区：`D:\opencode_workspace\vertex-customer-accounts`
- 分支：`feat/customer-accounts`
- HEAD / 基线：`3a74bb20cf6f84f46d7670bbf8edd653ba80194d`
- 基线 parent：`d388ac6b4ca0476dd43ab26233a9078dcfdd37d2`
- 所有 P0 改动均留在未提交工作区；没有 commit / push / PR / merge / deploy，没有修改 Shopify、DNS、Cloudflare 或生产数据。
- 本批只做 P0：Shopify Customer Accounts 唯一登录身份、服务端会话、同源登出、预点赞闭环、旧 OTP/JWT/Storefront token 鉴权退役、账号信息架构与云心愿单退役。
- 没有启用积分、券包、推荐奖励、发放/兑换、订单认领、UGC 或 P1–P3 迁移；`account.makimoohome.com` 原生订单/地址/取消/退货/Buy again 入口保留。

## 2. 安全口径与实现

### 2.1 Shopify 登录、回调与服务端会话

- `functions/api/shopify-auth/start.ts`：Authorization Code + PKCE S256；scope 固定 `openid email customer-account-api:full`；生成不透明 `state` / `nonce`，`returnTo` 仅接受站内路径。
- OAuth 事务存 `oauth:{state}`，TTL 600 秒；`mk_oauth_state` 为 `HttpOnly; Secure; SameSite=Lax; Path=/api/shopify-auth`。
- `callback.ts` 要求 query / cookie / KV state 一致，先消费 state 再换 token；校验回调 origin 与发起 origin 一致。重放、过期、伪造、origin 不符均拒绝，普通重放不会再次写 `authmap`。
- 授权响应 `iss` 必须与 discovery issuer 完全一致；discovery 声明 `authorization_response_iss_parameter_supported=true` 时缺失 `iss` 同样拒绝。
- ID token 使用实际 discovery JWKS 验签，检查 RS256/ES256、`kid`、签名、规范化 issuer、client audience、exp、未来 iat 与精确 nonce。买家身份只取 Customer Account API GraphQL 返回的 `customer.id`，不取浏览器传入 ID 或未验证 claim。
- GraphQL endpoint 只来自 discovery 的 `graphql_api` / `graphqlApi`，无硬编码域名/版本兜底。OIDC、Customer Account discovery、JWKS、token、GraphQL 出站请求统一带 `User-Agent: MakimooCustomerAccounts/1.0 (+https://makimoohome.com)`。
- `mk_shopify_session` 是 32 字节随机 base64url SID（严格 43 字符）；JWT 形状值不作为会话。服务端 KV `shsess:{sid}` 保存 access / refresh / 最新 ID token，TTL 30 天。token 不下发浏览器、不写 localStorage、日志或分析。
- 登录审计 `authmap:{customerId}` 保存 email、保留的 `firstLoginAt`、更新的 `lastLoginAt`、provider；写审计失败只告警，不阻断已验证登录。
- callback 失败/重放/origin 不符只清 OAuth state，不删除已有有效 Shopify 会话，避免失败回调切换或串用买家。

### 2.2 状态、刷新与登出

- `status.ts` 只认 Shopify 会话。未登录/永久失效返回 `loggedIn:false` 并清旧 cookie；网络、discovery、5xx、KV 等临时故障返回 HTTP 200、`loggedIn:false`、`unavailable:true`，保留会话与 cookie，让 UI 显示可重试降级。
- refresh 成功时同步更新 access token、可旋转 refresh token、最新 ID token 与 expiry。仅 token endpoint HTTP 400 且 OAuth error 为 `invalid_grant` / `invalid_token` / `revoked` 时按永久失效删除；网络/5xx/discovery/KV 故障不删除。
- `logout.ts` 仅 POST 改状态；GET 返回 405 且不删会话。POST 经 `sameOriginGuard()`：Origin 存在时必须与请求 origin 精确相同；无 Origin 时只接受 `Sec-Fetch-Site: same-origin|none`；`same-site`、cross-site 或两者均缺失均拒绝。
- 登出先以 `{refresh:false}` 读最新 ID token，再删 KV、清 Shopify/旧 JWT/OAuth cookie。Shopify 完整登出需要 `id_token_hint`；缺 ID token、discovery 失败或无 end-session endpoint 时明确返回 `shopify:false` 和 `/account/?logout=local`，不伪称 Shopify 统一退出成功。
- **官方流程暴露面**：`id_token_hint` 按 Shopify 官方要求进入 end-session URL，因此可能进入浏览器历史，并受后续导航 Referer 策略影响。它不会由本站写入 localStorage、日志或分析；本站会话已删除。该 URL 暴露是官方流程的剩余风险，真实预览仍需核验最终 Shopify 跳转与 Referer 行为。

### 2.3 旧身份与云心愿单退役

- `mk_session` OTP/HS256 JWT 不再签发或验证；OTP request/verify 与旧 social logout 返回 410（保留旧 cookie 清理）。`SOCIAL_JWT_SECRET` 不再被读取。
- `makimoo-customer-token` 读取/写入兼容函数只会清理旧值并返回空；密码登录、注册、找回返回 `RETIRED`，不会创建 Storefront customerAccessToken。
- `me.ts` 仅通过 Shopify verified customerId 解析身份；调用方传入 customerId、旧 uid、JWT cookie、localStorage token 均不能鉴权。
- `/api/wishlist` GET/POST 返回 410 `RETIRED`；收藏保留本机 localStorage，云 pull/push/sync 不再请求或写入，既有 `wl:*` 数据不删除。共享心愿单页显示退役说明。
- 评论表单解除旧 uid/email/奖励耦合，只保留匿名审核提交；没有新增评论、心愿单、积分或推荐资金动作。

### 2.4 预点赞闭环

- 游客仍有点赞前本地乐观反馈与登录提示；本地队列 `makimoo-pending-likes` 最多 20 条、24 小时 TTL，动作含随机 `actionId` / `createdAt`。
- 登录后重放固定 `source:'prelogin'`、`liked:true`、原 actionId/createdAt，绝不使用 toggle 重放。分类和买家绑定先落盘，再发网络请求。
- 已绑定买家 A 的动作不会在买家 B 会话自动执行；A→B 后未绑定匿名动作也进入 blocked，必须显式重确认。重确认生成全新 actionId/createdAt，不复活旧动作。
- 恰好 24 小时即过期；超过当前时间 5 分钟的 createdAt 拒绝。expired 动作只保留证据，自动刷新/登录/切号均不复活。
- 服务端 journal 以 `customerId + actionId` 隔离并绑定 imageId/desiredLiked；`likeintent` 30 天水位线阻止旧动作覆盖新意图。
- 每买家 `like:{imageId}:{customerId}` 是权威记录；`likecnt` 是可修复投影。HTTP 200 mutation 通过 `waitUntil` 列举权威记录并重算精确计数。
- 已登录请求的临时 actor/KV/mutation 故障返回 503 `retryable:true`，不降级成游客匿名计数。GET 支持最多 60 个逗号分隔 ids，`liked` 为只含 true 的稀疏 map。

## 3. 完整改动清单

### 新增

- `functions/api/shopify-auth/start.ts`、`callback.ts`、`status.ts`、`logout.ts`、`_shopify-auth.ts`
- `src/lib/shopify-auth.ts`、`src/lib/use-shopify-status.ts`
- `scripts/customer-accounts-p0-test.cjs`
- `docs/customer-accounts-p0.md`

### 修改

- 服务端共享/退休接口：`functions/api/_cors.ts`、`functions/api/social/_shared.ts`、`auth-request.ts`、`auth-verify.ts`、`auth-logout.ts`、`me.ts`、`like.ts`、`functions/api/wishlist.ts`
- 身份/心愿/社交客户端：`src/lib/customer.ts`、`src/lib/favorites.ts`、`src/lib/social.ts`、`src/lib/wishlist-capture.ts`
- 账号与社交 UI：`AccountGuard.tsx`、`AccountNav.tsx`、`AccountSocialModules.tsx`、`V2InspirationRoomRow.tsx`、`V2LikeHeart.tsx`、`ReviewFormModal.tsx`、`SignInPrompt.tsx`、`V2Header.tsx`
- 账号页面：`account/page.tsx`、`account/wishlist/page.tsx`、`account/rewards/RewardsClient.tsx`、`account/orders/page.tsx`、`account/addresses/page.tsx`、`account/profile/page.tsx`
- 其他页面/表单：`login/LoginForm.tsx`、`register/RegisterForm.tsx`、`wishlist/page.tsx`、`orders/track/OrdersTrackClient.tsx`

### 删除

- `src/lib/use-customer.ts`
- `src/app/(v2)/account/profile/ProfileForms.tsx`

## 4. 本地复验证据

所有身份、token、JWKS、GraphQL、KV、浏览器存储均为本地 mock；没有访问生产服务。

```powershell
$node = 'C:\Users\86156\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
& $node scripts\customer-accounts-p0-test.cjs
# 修复批后：108 passed, 0 failed；exit 0

& $node node_modules\typescript\bin\tsc --noEmit
# exit 0

# Pages Functions 独立 strict TypeScript 检查（functions 被根 tsconfig 排除）：
# 使用临时 tsconfig.functions.json 指定本机 pnpm workers-types 后执行
& $node node_modules\typescript\bin\tsc -p tsconfig.functions.json
# exit 0；临时配置含版本化本机路径，验证后已删除，不作为交付文件。

$env:NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN = 'shop.test'
$env:NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test-storefront-token'
& $node node_modules\next\dist\bin\next build
# Compiled successfully；Lint/typecheck 通过；静态导出成功；exit 0

git diff --check
# 无输出；exit 0
```

- harness 覆盖 callback iss/state/origin/nonce/重放、SID 形状、token 不下发、refresh 旋转与并发收敛、临时故障保留会话、永久失效删除、GET logout 不变更、POST 同源、最新 `id_token_hint`、游客伪造 ID 无效、prelogin 幂等/冲突/过期/未来时间/乱序/跨买家隔离、精确计数修复、稀疏 liked map、wishlist/OTP 退休、前端 blocked/expired/reconfirm/retry/20 条上限。
- **修复批（2026-12-15 验证报告 FAIL#1–#8 + #9）**，新增负例全部并入同一 harness：
  1. `like.ts` done+liked 重放修复分支先比对水位线：较新手动 unlike 后重放老动作 → `replayed+stale`，绝不恢复 like / 不 +1（FAIL#1）。
  2. `like.ts` journal 落盘后回读属主 payload（KV 单键 last-writer-wins）：同 actionId 并发首写只允许一个执行、一条 canonical journal；冲突 payload 一律 400 不执行 mutation（FAIL#2；KV 无事务，极端真实并发以 journal 审计兜底，不宣称 exactly-once）。
  3. `like.ts` 重放绑定校验加入 `prior.createdAt === body.createdAt` 与 `expiresAt` 一致性；水位线判定与写回一律用 journal 内 `prior.createdAt`（FAIL#3）。
  4. `LoginForm.tsx` / `shopifyLoginUrl` 客户端拒绝反斜杠路径（`/\evil` → `//evil` 开放重定向）（FAIL#4）。
  5. `/account` 页与 `AccountSocialModules` 读取 `?logout=local` 并明示「本设备已退出，Shopify 统一退出未完成」（FAIL#5）。
  6. `readCookie` 包 try/catch：畸形百分号 cookie 按缺失处理，status 200/loggedIn:false、like 401、logout 正常，绝不 500（FAIL#6）。
  7. `logout.ts` KV delete 失败 → HTTP 503 `{ok:false,retryable:true,shopify:false}`，不下发 `id_token_hint`，会话保留（FAIL#7）。
  8. `V2InspirationRoomRow.tsx` 增加 `status.unavailable` 分支：提示稍后重试，不入游客队列、不给 Sign in 引导（FAIL#8）。
  9. `WishlistCaptureModal.tsx` 移除 "Sign in to sync across devices" 误导承诺，改为与云心愿单退役一致的本机保存口径（#9）。
  - 附加（lead 拍板/低阻断一并）：`auth-logout` 200 → 410 RETIRED；`createdAt` 未来容忍从 +5 分钟收紧为 +60 秒；显式 logout 抑制 `hasShopifySessionHint`（保留 last-customer 基线，A→B 隔离不受影响）；`start.ts`/`callback.ts` KV 异常纳入 try → `unavailable` 降级。
  - 领导新口径落实：本人 ❤ 状态由权威 like 记录实时决定（watermark 拦截老动作复活）；全局计数允许收敛（保留每次 200 后 waitUntil 精确重算自愈，每日全量重算可由 owner 侧 cron 后续启用）。
  - 验证窗口三个复现脚本（adversarial-repro / replay-createdAt-repro / final-adjudications）全部通过；replay-createdAt-repro 的 "honest retry" 分支因脚本重置 KV 时本地 T0 与重播 journal 的 createdAt 差约 1ms 而命中 400 绑定校验（脚本产物），真实客户端总是回传存储的同一 createdAt 值，harness 内同值诚实重试 → 200/stale 通过。
- 有意触发用例会打印一次 `id_token nonce mismatch`；Storefront client 对 mock 的 2024-04/2024-10 API version 打非阻断警告。Next build 另有仓库既有 `<img>` 等 lint warnings；均不是失败。
- 不带 Storefront env 的 build 会在既有 `src/lib/shopify.ts` 初始化时因 `https://` 无效而失败；上述 test-only env 仅用于本地构建，不是生产凭证，也没有写入仓库。

## 5. 剩余风险、限制与后续验收

1. **必须独立 verification**：修复批后 108 项是开发自测，不代替独立验收。需复核完整未提交 diff、375px 账号/登录错误/unconfigured/unavailable/重试布局，以及游客商品/PDP/cart/checkout 无 KV/auth 时不阻断。
2. **真实 Shopify 未验收**：需要 owner/preview 用真实 app 跑 OAuth 成功、denied、过期/重放、refresh、logout、两位买家切换与原生账号跳转。当前没有真实 Customer Accounts client credentials 或生产访问。
3. **KV 非原子**：state 消费、refresh 旋转、journal 和计数 reconciliation 都存在跨实例竞态；重读与买家键隔离降低风险，但不证明分布式 exactly-once。Shopify authorization code 单次使用可促成并发 callback 收敛，但本站不把它当已证明保证。`likecnt` 漂移须按权威 like 记录修复。
4. **客户端时钟**：预点赞 24h/未来 60 秒判断受用户设备时钟影响，排序是近似保证。过期动作仍需显式用户重试。
5. **登出降级**：本地 cookie 清理与 Shopify 全局登出明确区分；完整 Shopify 登出的 URL 历史/Referer 面见 §2.2。
6. **非阻断注释债务**：少数旧 UI/捕获注释仍可能提到历史云同步措辞；兼容函数仅为显式 RETIRED/清理入口。它们不构成鉴权路径，本批不继续做可选文案抛光。
7. **P3 前置条件**：任何旧 email/uid/wl 数据迁移都必须另有幂等日志、可重试失败、漂移检测、回滚证据与保留旧数据方案；本批没有执行迁移或删除旧业务数据。

## 6. Owner / 预览环境配置（仅记录，不在本批执行）

Shopify Customer Accounts app：

- Application URL / JS origin：`https://makimoohome.com`
- Redirect URI：`https://makimoohome.com/api/shopify-auth/callback`
- Post-logout redirect URI：`https://makimoohome.com/account`
- Scopes：`openid email customer-account-api:full`
- Shop domain：`shop.makimoohome.com`

Cloudflare Pages `makimoohome`：

- `SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID` = 实际 Customer Accounts client ID（secret 不入库）
- `SHOPIFY_SHOP_DOMAIN` = `shop.makimoohome.com`
- KV binding：`SOCIAL_KV`
- 可选仅测试/排障 override：`SHOPIFY_DISCOVERY_URL`、`SHOPIFY_CA_DISCOVERY_URL`；生产默认不要设置。
- 保留 `shop.` / `account.` DNS 与 `account.makimoohome.com`；不得重定向整个 `shop.` 域名，不得破坏 `/checkouts/...`、`/cart/c/...` 与两个 discovery 路径。

独立验收通过前停在本阶段；不得提前进入 P1–P3。
