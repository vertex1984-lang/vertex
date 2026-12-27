# 社交四期 4B 方案设计（Real Homes · 原创真实空间）

> 2026-12-26，按方案《社交四期Drop社交化细化方案-20261222》第 7 节（7.2/7.3/7.4/7.5/7.7/7.8/7.9）。
> 同日 lead 审过并裁决（见各节「裁决」标注）；本文随第一个实施提交入库。
> 开关：`NEXT_PUBLIC_COMMUNITY_ENABLED`（前端/页面/导航入口）+ `COMMUNITY_UPLOAD_ENABLED`
> （服务端上传链路），默认关，关闭时与现状完全一致（页面不生成、导航无入口）。

---

## 1. D1 四张表（migration 0005_community_posts.sql，与 4A comments / public_api_audit 衔接）

衔接原则：评论复用 4A `comments` 表，`target_type='community_post'`（0004 已预留该枚举值）；
审计沿用 `public_api_audit`（0003）批量写入；本批新增审核专属流水表 `community_moderation_audit`
（comments 侧暂不加，保持 4A 不动）。

### community_posts（一帖 = 一条晒图内容）
| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT PK | `post_{rand}` |
| customer_id | TEXT NOT NULL | Shopify Customer GID（统一登录；发布必须登录，购买非前提——非买家可发） |
| post_type | TEXT NOT NULL DEFAULT 'real_home' | `real_home`（4C 预留 `shared_inspiration`） |
| body | TEXT NOT NULL | 纯文本 1..500（写入前校验，同 comments 口径） |
| room_type | TEXT NOT NULL DEFAULT '' | Bedroom / Living Room / Outdoor…（复用 lookbook room 词表） |
| style_tags | TEXT NOT NULL DEFAULT '[]' | JSON 数组，复用现有风格注册表 key |
| color_tags | TEXT NOT NULL DEFAULT '[]' | JSON 数组 |
| drop_id | TEXT | 提交时自动继承当前 Drop；运营可改；空 = 不关联 |
| status | TEXT NOT NULL DEFAULT 'pending' | draft / pending / approved(=published) / rejected / unpublished / deleted |
| consent_original | INTEGER NOT NULL DEFAULT 0 | 原创确认（提交时必须 =1） |
| consent_display | INTEGER NOT NULL DEFAULT 0 | 展示授权确认（提交时必须 =1） |
| verified_purchase | INTEGER NOT NULL DEFAULT 0 | 服务端重算，前端不可指定 |
| featured | INTEGER NOT NULL DEFAULT 0 | 主页 Featured |
| featured_order | INTEGER | Featured 排序位 |
| comment_count | INTEGER NOT NULL DEFAULT 0 | 冗余 approved 未删评论数（列表页/主页展示用） |
| rejection_note | TEXT | 驳回原因/修改建议（我的内容页展示） |
| request_id | TEXT NOT NULL | 幂等键，UNIQUE(customer_id, request_id)（同 4A 口径） |
| created_at / updated_at | INTEGER | epoch ms |
| published_at | INTEGER | 通过审核时间（Latest 排序用） |
| moderated_at / moderated_by | INTEGER / TEXT | 同 comments |

索引：`(status, published_at)`、`(drop_id, status)`、`(customer_id, status)`、`(room_type, status)`。
未审核/被拒/删除/下架一律不出公开接口（7.5 底线）。

### community_post_images
| 字段 | 说明 |
|---|---|
| id | `img_{rand}` PK |
| post_id | FK → community_posts |
| r2_key | R2 对象 key（不存公开 URL；公开访问走受控读，见 §3） |
| position | 1..6（1–6 张，应用内排序） |
| width / height | 服务端上传后实测（不信任前端声明） |
| mime | 实测 MIME |
| alt | 作者填写（可空） |
| status | `pending`（随帖）/ `approved` / `removed`（帖被拒/下架/删除时同步，公开读即 404） |
| created_at | |

索引：`(post_id, position)`、`(status)`。

### community_post_products
| 字段 | 说明 |
|---|---|
| id | `cpp_{rand}` PK |
| post_id | FK |
| handle | 站内 handle（必须存在于 PRODUCTS_DATA 且未隐藏，写入前校验） |
| relation | `exact` / `similar`（文案严格区分：similar 禁用精确同款文案，方案 7.6） |
| source | `order`（作者从自己订单选）/ `search` |
| order_verified | INTEGER 0/1 —— 服务端重算（§4），前端不可指定 |
| verified_at | INTEGER |
| position | 商品卡排序 |

索引：`(post_id)`、`(handle, relation)`（PDP Real Homes 反查用）。

### community_moderation_audit（审核/运营操作流水）
| 字段 | 说明 |
|---|---|
| id | `cma_{rand}` PK |
| entity_type / entity_id | `community_post` / `community_post_image` / `community_post_product` |
| action | submit / approve / reject / request_changes / unpublish / delete / feature / unfeature |
| actor | VPS Admin 操作员 |
| note | 原因 / 修改建议（同步写回 posts.rejection_note） |
| created_at | |

API 层的防滥用审计仍批量写 `public_api_audit`（entity_type='community_post'），与 4A moderate 同一模式。

**与方案 7.3/7.8 路径的差异（lead 认可 2026-12-26）**：方案 4 节的详情路径 `/community/posts/[id]`
在静态导出（output:export）下生不成运行时动态路由——帖子 id 是 D1 运行时数据，build 时未知。
落地形态：详情走同路由查询参数 `/community/?p=<post id>`（客户端 fetch + 渲染，分享链接可用，
canonical 落 /community/）。方案 10.2 本允许社区详情走动态读取；以后要干净地址再单独做
（届时需改 hybrid：预生成占位壳 + 客户端水合，或迁 Cloudflare Workers 渲染）。

---

## 2. API 清单（functions/api/community/*，鉴权/归属/限频）

公共约定：`sameOriginGuard` + `resolveActorDetailed`（统一 Shopify 会话）+ KV 限频 +
`adminAuthorized`（ADMIN_API_SECRET 常时比较 / LOCAL_ADMIN_TEST_ENABLED+loopback）+
`public_api_audit` 批量审计 + D1 缺表 503 retryable（全部照抄 4A comment-thread 模式）。

| 接口 | 鉴权 | 归属校验 | 限频（KV） |
|---|---|---|---|
| GET /api/community/posts | 公开（游客可读） | 只返回 status=published（含图片 approved、评论计数） | 60/min/IP |
| GET /api/community/posts/[id] | 公开；非 published 仅作者本人（会话 customer_id 比对）或 admin | owner/admin | 60/min/IP |
| POST /api/community/posts | 登录必须 | —（新建） | 3/24h/账号；requestId 幂等 |
| POST /api/community/uploads | 登录必须 | —（新建上传会话） | 12/24h/账号；≤6 张/帖 |
| PATCH /api/community/posts/[id] | 登录必须 | **customer_id 必须等于帖主**（跨账号 → 与 4A DELETE 同款"存在即 404"，不泄露） | 10/24h/账号 |
| DELETE /api/community/posts/[id] | 登录必须 | 同上，作者软删（status=deleted） | 10/24h/账号 |
| GET /api/admin/community/posts | adminAuthorized | status/target 筛选，pending 优先 | admin 无限频 |
| POST /api/admin/community/moderate | adminAuthorized | action ∈ approve/reject/request_changes/unpublish/delete；moderate + audit 同批 | — |
| POST /api/admin/community/feature | adminAuthorized | featured/featured_order；同批审计 | — |

评论接口：直接复用 4A `functions/api/social/comment-thread.ts` / `comment-report.ts`，
`targetType` 放开 `'community_post'`（4A 只放开了 'scene'；改动一行白名单 + 帖子存在且
published 校验）。**命名差异提醒**：方案 7.8 写的是复数 `/api/social/comments`，4A 落地的是
单数 `comment-thread/comment-report`（plural 旧 KV 路由仍是老读+老写）——建议按 4A 实际路由
为准，方案文档不改，特此报备。

帖子与评论联动：post 被 unpublish/delete/rejected 后，其 `comments`（target_type='community_post'）
在公开读路径联查 post 状态，非 published 一并不可见（评论数据保留，恢复公开后自动可见）。

---

## 3. 图片链路（店主选 B 的默认做法：浏览器端压缩 + 去位置 + 直传 R2）

### 默认链路（R2）——上传通道已由 lead 裁决：函数代理上传（R2 binding put），不需要 S3 凭据
1. **浏览器端预处理**（client 组件 UploadFlow）：
   - 选文件 → 类型白名单 jpeg/png/webp（HEIC iPhone 原图：优先 `createImageBitmap` 解码，
     失败提示转 JPEG 上传）；单文件 ≤10MB 预检。
   - Canvas 重编码：最长边 ≤2000px、WebP q0.82 → **重编码天然剥离全部 EXIF（含 GPS 定位）**，
     不做逐字段擦除（更可靠）。
   - 产出 blob + 实测宽高随表单提交。
2. **上传通道（已裁决）**：`POST /api/community/uploads` → 校验登录/限频 → 生成 `uploadId` + 目标
   `r2Key`（`community/{date}/{uploadId}.webp`）→ 前端 `PUT /api/community/uploads/{uploadId}`
   （二进制 body），函数经 R2 binding（绑定名默认 `COMMUNITY_BUCKET`，部署期配置）`put()` 落桶，
   并 `head()` 实测 size/mime。不需要 R2 S3 凭据。严格"预签名直传"子方案废弃（店主日后改选
   Cloudflare Images 时按下方切换点整体替换）。
3. **服务端校验**：落桶后 `head` 核对 mime/大小，读回解码（Worker 内 offscreen 解码受限时
   只核对头字节魔数）核对真实图片；宽高取前端实测值仅作展示参考，超限拒绝。
4. **公开访问与审核态联动**：R2 桶**不公开读**。公开读走 `GET /api/community/images/[key]`：
   校验对应 post status=approved（及 image approved）→ 200 + 长缓存；否则 404。帖被拒/
   下架/删除后图片即刻不可访问（7.9 验收项）。衍生图（已裁决）：域名开了 Cloudflare Image
   Resizing 就用（`/cdn-cgi/image/...` 包住该 API 路由），不可用则单尺寸 WebP ≤2000px 上线，
   运行时自适应、无需配置开关。
5. 测试内容清理：delete + R2 对象立即删除（审计留痕，不留 30 天底——默认做法）。

### 若店主改选 Cloudflare Images（要改哪里）
- `POST /api/community/uploads` 实现改为调 Cloudflare Images Direct Upload API（服务端创建
  one-time upload URL 返回给前端直传）——鉴权/限频/归属逻辑完全不变，只换落盘实现。
- `community_post_images.r2_key` 字段改存 `cf_image_id`（表结构字段名沿用，语义注释改）。
- 公开 URL 改为 `https://imagedelivery.net/<account>/<image_id>/<variant>`；审核态联动不再
  需要代理路由——改为**审核通过才把 post 的 images 从未发布 variant 切到公开 variant**（或
  不公开直到 publish）。EXIF 清理、WebP/AVIF 衍生 variant 全部平台内建。
- 移除项：`GET /api/community/images/[key]` 代理路由、R2 binding。成本按 Images 计费
  （需店主确认预算）。

---

## 4. Verified purchase 的计算（已裁决：提交时 + approve 时各一次；退款/取消不自动摘除；周期重算不做，记入 4C 前延后清单）

- **计算位置**：纯服务端。提交（POST/PATCH 重投）时 + 审核 approve 前各算一次，前端字段
  一律忽略（请求体里带 verified 相关键 → 直接丢弃）。
- **读订单接口**：复用 `functions/api/social/orders.ts` 的现成通道——Shopify **Admin GraphQL
  2025-01**（`getAdminToken` + `https://${SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`），
  按 customer id 查订单 + line items。匹配口径：post 关联 handle → 站内 asin/SKU（shopify-map
  的 SKU 一致性闭环口径）→ 与 line item sku 比对，命中任一未退款项即 `order_verified=1`。
- **结果落点**：`community_post_products.order_verified`（逐商品）+ `community_posts.
  verified_purchase`（任一 exact 商品命中即 1）。
- **重算时机与降级（已裁决）**：只有提交时 + approve 时两次。之后订单退款/取消不自动摘除标牌
  （发布时点口径）；周期重算不做，记入 4C 前的延后清单。

---

## 5. 后台审核（已裁决：4B 只做 /api/admin/community/* 三接口 + harness；VPS Admin 界面等有仓库访问权后另派）

- **接口层**：完全沿用 4A `/api/admin/*` 写法（owner 模式 `adminAuthorized` +
  `public_api_audit` 同批审计；admin/community 三条路由见 §2）。
- **VPS Admin 界面**：不在本工作副本内，4B 不做。界面另派时按 4A `/api/admin/comments`
  审核页模式扩 Community Moderation 队列（待审大图、原创/授权确认、订单核验结果、
  Approve / Reject / Request changes / Unpublish、Featured 排序、审计日志读取）。
- 表状态口径（已裁决）：库内 `status='approved'` 对应方案/页面显示的 **Published**；
  前端/管理界面一律显示 Published 字样。

---

## 6. 文件与页面清单 + 实施步骤（依赖排序）

新增/改动文件（全部在开关后面，关=现状）：

| 层 | 文件 |
|---|---|
| D1 | `migrations/0005_community_posts.sql` |
| D1 访问层 | `functions/api/community/_community-d1.ts`（仿 `_comments-d1.ts`：list/create/own-patch/soft-delete/moderate/feature + d1Missing 503） |
| 公共 API | `functions/api/community/posts.ts`、`posts/[id].ts`、`uploads.ts`、`uploads/[id].ts`、`images/[key].ts` |
| Admin API | `functions/api/admin/community/posts.ts`、`moderate.ts`、`feature.ts` |
| 4A 小改 | `comment-thread.ts` targetType 白名单 + `'community_post'` |
| 前端数据 | `src/data/community-posts.ts`（服务端查询快照，仿 scene-registry 预计算口径） |
| 页面 | `src/app/(v2)/community/page.tsx`（列表）、`community/[id]/page.tsx`（详情）、`account/community/page.tsx`（我的内容） |
| 组件 | `CommunityPostCard`、`UploadFlow`（client 压缩+直传）、`ShareYourSpaceCTA`、`CommunitySortBar`（Latest/Most Loved/Verified） |
| 接入点 | drop-home `RealHomesRail`（空数据仍 null）、PDP Real Homes 区块（`SceneSeenInSpace` 旁，当前=null）、导航/页脚入口（是否加导航待店主） |
| harness | `testCommunityPosts`（MockCommentsD1 扩展 community 表） |

实施步骤（lead 定序，一项一个提交、做完报审、不 push；★=本仓库能做）：
a. ★ migration 0005 + `functions/api/community/_community-d1.ts` + harness
b. ★ 公共接口：列表/详情/发布/上传（代理上传）/改/删 + harness
c. ★ admin 三接口（posts 筛选 / moderate / feature）+ public_api_audit + harness
d. ★ comment-thread/comment-report 放开 `community_post` + 评论随帖状态联查（含 UI，见 f）
e. ★ Verified purchase 服务端计算（Admin GraphQL，提交时 + approve 时）
f. ★ 页面：/community 列表、/community/[id] 详情、/community/new 发布、/account/community
   我的内容；评论 UI 挂详情页；导航 Community 入口（仅 `NEXT_PUBLIC_COMMUNITY_ENABLED=1`
   时出现）；埋点 community_post_view / submit_start / submit_success / approved
g. ◇ 部署期配置（非本仓库代码）：R2 桶创建 + `COMMUNITY_BUCKET` binding、wrangler vars
   ——部署时由 owner/lead 执行，不属提交范围

每个提交的验证口径：双开关关闭时与现状一致（页面不生成、导航无入口、API 503/404 降级）。
7.9 验收清单逐项落 harness + 预览人工验证（预览项目同 4A 模式）。

## 7. 风险与遗留（lead 裁决后收敛）

lead 已裁决（原问题 1–7 全部定掉）：上传通道=函数代理上传；衍生图=Image Resizing 可用则用、
否则单尺寸 WebP；Verified=提交+approve 两次、退款不摘除、周期重算延后 4C；评论路由以 4A
实际为准且 4B 做完整链路含 UI；/community 导航入口仅开态出现；库内 approved=页面 Published；
VPS Admin 界面另派。其余原问题的**默认做法**（不再问店主，均已写入上文）：

- HEIC（iPhone 原图）：前端 `createImageBitmap` 解码失败 → 提示转 JPEG 上传（§3.1）。
- 图片公开读：Functions 代理路由（审核态即时联动，接受代理请求成本，§3.4）。
- 风控：登录必发 + 3/24h + 全量 pending 必审（§2 限频表），不做首帖阈值。
- R2 桶：现 makimoohome 账号新桶，绑定名 `COMMUNITY_BUCKET`，用户删除=对象立即删（§3.5）。
- 图片公开 URL 结构与缓存头在 images/[key] 实现时定长缓存（如 public, max-age=31536000, immutable
  ——对象 key 含 uploadId，状态变化换 URL 前缀路径不可行则改用短缓存+状态查询，实现时取后者）。

真正卡开发的遗留项：0（部署期 R2 binding/桶名归步骤 g，不阻塞代码与 harness）。
风险记录：D1 503 降级 UX、评论计数冗余字段与 comments 表的一致性（发布/删除/审核路径
同步重算），均随对应提交实现并落 harness。

延后清单（lead 记录，4C 前处理）：
- Verified purchase 周期重算 / 退款自动摘除（§4 裁决）。
- **community_approved 埋点**：审核通过发生在服务端（Admin 接口），客户端埋不了——
  需服务端事件上报方案（GA Measurement Protocol 或运营报表侧统计），与运营报表一起排 4C。
- **R2 孤儿对象清理**：上传会话 30 分钟过期但从未被任何帖子引用的对象会在桶里残留。

## 8. 部署所需变量与绑定（4B 验收补，2026-12-26）

开态预览（`wrangler pages deploy out --project-name makimoohome-web --branch <分支>` + `--env preview`）需要：

| 项 | 值 | 缺失后果 |
|---|---|---|
| var `COMMUNITY_ENABLED` | `"1"` | 页面不生成、**图片读路由 503（已公开帖的图片全部裂图）** |
| var `COMMUNITY_UPLOAD_ENABLED` | `"1"` | 上传/发帖链路 503 |
| R2 绑定 `COMMUNITY_BUCKET` | CF 建桶后填 bucket_name | 上传 503、图片读 503 |
| D1 `SOCIAL_D1` | 已应用 0001→0005 迁移 | community 接口 503 |

示例见 wrangler.example.toml 的 `[env.preview.vars]` + `[[r2_buckets]]`。
**生产先不配**（默认关：页面不生成、导航无入口、图片读 503 降级，与现状一致）。
迁移应用：`npx wrangler d1 execute SOCIAL_D1 --file migrations/0005_community_posts.sql`（远端）；
4C 起还需 `migrations/0006_shared_inspiration.sql`。
另注意 `NEXT_PUBLIC_COMMUNITY_ENABLED`（构建期）必须与 `COMMUNITY_ENABLED`（运行时）同时设，
否则页面生成了但图片读被关（反之则导航入口缺失）。

**可选部署变量**（4C，不属必配，未配静默跳过）：
- `GA_MEASUREMENT_ID` + `GA_API_SECRET`：community_approved 服务端 GA 上报（admin approve 时
  Measurement Protocol POST；失败不影响审核）。
- `SHARED_INSPIRATION_ENABLED`（运行时）+ `NEXT_PUBLIC_SHARED_INSPIRATION_ENABLED`（构建期）：
  Shared Inspiration 提交入口/卡片（两开关须同时设）。
- `COMMUNITY_REWARDS_ENABLED`：占位保持 0（发分不实现）。

**R2 孤儿清理运维（4C h，lead 裁决：不做 Pages Cron）**：
`POST /api/admin/community/cleanup`（adminAuthorized）——默认 dry-run 只列候选，
`?apply=1` 才真删；口径 = 删「无 community_post_images 引用且无未过期 KV 会话」的
community/ 前缀对象；上线后由店主/我们定期手动跑。
