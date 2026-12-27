# 社交四期 4C 方案设计（Shared Inspiration · Next Drop 共创 · 社区互动）

> 2026-12-27，按方案《社交四期Drop社交化细化方案-20261222》第 8.1–8.7 节 + 14 节 4C 清单。
> 同日 lead 审过并裁决（以下「裁决」标注；随步骤 a 提交入库）：
> 1. Shared Inspiration 复用 community_posts + 0006 增量：认可；外链图不热链、只渲染来源卡片为默认做法。
> 2. Next Drop 配置用注册表文件 + 占位主题：认可。
> 3. 建议表 + 回复复用 comments(drop_theme)：认可。
> 4. Like 表 + Most Loved 改 like_count：认可；**like_count 冗余列必须能后台重算**（提供 admin 重算语句/接口）。
> 5. R2 孤儿清理：**不做 Pages Cron**（Pages Functions 不支持 cron trigger）——只做管理端手动触发接口
>    （adminAuthorized + 审计，默认 dry-run、?apply=1 才删）；文档写明「上线后由店主/我们定期手动跑」。
>    原 h 步骤相应缩小。
> 6. community_approved 上报：做，但仅「GA Measurement Protocol，相关 env 未配则静默跳过」，
>    列入「可选部署变量」，不写进给店主的必配项。
> 7. Verified 周期重算继续延后：认可。
> 8. 原 2 个建议问题：都按默认做，不问店主（自传图走审核链路；外链不热链）。
> 9. **截止时间一律服务端判断**（回读注册表配置），不信任客户端；截止后建议只读。
> 规矩：一项一个提交、不 push、不部署、开关关闭时与现状一致；每步 harness（写入路径走真实 SQLite）、
> tsc、双态 build 验证。

> 本文为设计回报，未写功能代码。规矩：一项一个提交、不 push、不部署、
> `NEXT_PUBLIC_DROP_SOCIAL_ENABLED` / `NEXT_PUBLIC_COMMUNITY_ENABLED` / `SHARED_INSPIRATION_ENABLED`
> 关闭时与现状一致。
> 承接：4B 已交付 community_posts/images/products/moderation_audit 四表、
> comments（target_type 已预留 community_post/drop_theme）、admin 端点、受控图片读、
> mine/审核/限频/审计模式（见 docs/social-4b-design.md）。

---

## 1. Shared Inspiration 发布（方案 8.2）

### 存储决策：复用 community_posts，`post_type='shared_inspiration'`（不建新表）

理由：
- 审核、图片、评论、举报、限频、归属、审计、mine、管理列表是整套机制——新表意味着整套复制，
  维护两套口径必然分叉；
- 0005 建表注释已预留 `shared_inspiration` 枚举值（`post_type` 是 TEXT 非枚举约束，零迁移即可写入）；
- 差异点全部可以字段化（见下），不与 real_home 冲突。

### 增量 migration 0006_shared_inspiration.sql（不改 0005）
```sql
ALTER TABLE community_posts ADD COLUMN source_url  TEXT;  -- 原始来源 URL（shared 必填）
ALTER TABLE community_posts ADD COLUMN source_name TEXT;  -- 作者/来源名称（shared 必填）
ALTER TABLE community_post_products ADD COLUMN note TEXT; -- 可选说明（为什么适合下一 Drop）
```
（SQLite ALTER TABLE ADD COLUMN 允许 NULL 缺省，旧 real_home 行不受影响——真实 SQLite
回归测试沿用 4B 的 RealSqliteD1 模式跑 0001→0006。）

### 字段与规则
- 图片或原始内容链接：二选一——复用 4B 图片链路（1–3 张，走同一上传会话/压缩/魔数校验），
  或只填 source_url（无图卡片：显示来源域名 + 说明，不放外链热图——版权/防盗链，见 §10）。
- 空间/风格/颜色标签：复用 room_type / style_tags / color_tags；「主题」标签复用 drop_id（Next Drop 关联）。
- 授权确认：consent_original（拥有分享权/已获许可）+ consent_display 复用，均必勾。
- 公开口径：详情/卡片必须显示 **Shared inspiration** 徽标 + source_name（+来源链接）；
  **不显示 Verified purchase**（接口对 shared_inspiration 一律返回 verifiedPurchase=false，
  前端该类型不渲染 verified 徽标）；商品关系一律 `similar`（提交时强制覆写 relation='similar'、
  source='search'，接口层拒绝 exact）。
- 审核：复用现有 pending → admin approve/reject 流程；「无法确认来源的不进公开推荐位」=
  reject 时 note 写原因（现有 rejection_note 机制）。
- mine/删除/编辑：与 real_home 完全同一套（编辑仅 draft/rejected/unpublished）。

### 开关
`SHARED_INSPIRATION_ENABLED`（构建期 + 运行时同名双开关，模式同 COMMUNITY_*）：
关闭时 /community/new 不显示 "Share an Inspiration" 入口、接口 400 拒收该类型
（默认与 4B 现状一致）。

---

## 2. Inspire the Next Drop（方案 8.3）

### 主题配置放哪：drop-social 注册表（构建期）为主，运营 JSON 不引入
新增 `NEXT_DROP_THEME` 常量（src/data/next-drop-theme.ts，占位值见 §9）：
```ts
{ id: 'next-01', title: 'Next Drop', description: '', themeTags: [],
  submissionStartsAt: null, submissionEndsAt: null, wishlistHandles: [] }
```
理由：静态导出站点，主题文案/截止时间是「一次配置、构建冻结」的数据（与 Drop phase 同模式）；
运营 JSON 只适合高频变动的运营数据（4B 精选已走 D1 featured 标记），主题文案一年改一次，
建 JSON 反而多一个被运营后台整体重写冲掉的文件（admin-preorder 前例）。主题到位后只改
next-drop-theme.ts 一处（§9 列明改动点）。`DROPS[0].nextDropId` 已存在（4A），指向该 id。

### 页面 /next-drop（静态导出路由方案）
- 单一静态页 `/next-drop/`（参照 4B：`[[...slug]]` + gSP + prune 登记——同一开关体系：
  `NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1` 才生成；关 = 与现状一致）。
- 页面顺序（方案 8.5B）：主题介绍 → 官方及用户灵感（精选 Shared Inspiration + 精选 Real Homes，
  客户端拉 `/api/community/posts?drop=next-01&featured=1`）→ 关联心愿商品（读
  next-drop-theme.ts 的 wishlistHandles 渲染现有 V2ProductCard，**Want it 走原心愿逻辑
  （NotifyMe/本地+D1 心愿），计数完全不混入建议/评论**）→ 提交选品建议 → 建议与回复列表
  （`#discussion` 锚点）。
- Drop 主页 Next Drop 模块底部：建议数 + 回复数 + 1–2 条精选建议 + Join the discussion
  链接 `/next-drop/#discussion`（数据客户端拉，空不渲染）。
- 征集时间：submissionStartsAt/EndsAt 构建期冻结（静态站一致口径）；过期后提交接口
  410 Gone（配置回读，接口与前端双保险）。

---

## 3. 结构化主题建议（方案 8.5C/D）

### 表：新表 `drop_theme_suggestions`（migration 0006 内）
```
id            TEXT PK            -- sug_{rand}
drop_id       TEXT NOT NULL      -- 主题范围（next-01）
customer_id   TEXT NOT NULL      -- 每账号每主题一条：UNIQUE(drop_id, customer_id)
body          TEXT NOT NULL      -- 纯文本 1..500
tags          TEXT NOT NULL DEFAULT '[]'  -- JSON：{productType, room, color, material, size}（各可选）
inspire_r2_key TEXT              -- 可选关联一张灵感图（走 4B 上传会话/受控读）
wishlist_handle TEXT            -- 可选关联心愿商品（格式校验）
status        TEXT NOT NULL DEFAULT 'pending'  -- pending|approved|rejected|deleted（复用 4B 审核语义）
ops_status    TEXT               -- under_consideration | selected | NULL（运营策划状态）
ops_note      TEXT               -- 采用记录/使用位置
request_id    TEXT NOT NULL      -- 幂等
created_at/updated_at INTEGER, moderated_at/by INTEGER
UNIQUE(drop_id, customer_id)
```
### 回复：复用 comments 表 target_type='drop_theme'
理由：0004 已预留该枚举；回复需要的能力（pending 审核、单层回复、作者删除、举报、限频、
审计、comment-thread 端点/组件）comments 全部现成——新表要整套重建。主建议与回复**天然
分开统计**：建议数 = drop_theme_suggestions 计数；回复数 = comments WHERE
target_type='drop_theme' AND target_id IN (该主题建议 id 集)（admin 汇总接口一次算出）。
target_id 约定 = 建议 id（回复挂在具体建议下，不做无主评论——符合 8.5C「回复其他用户的建议」）。
comment-thread 的 validateTarget 放开 'drop_theme'：target_id 形如 sug_{rand} 且建议
status=approved 才可回复（与 4B community_post 同款联查）。
每账号每主题一条主建议：唯一键强制；编辑=UPDATE（截止前，接口校验配置时间），重投审核。

---

## 4. 后台（方案 8.5D）

沿用 adminAuthorized + public_api_audit + community_moderation_audit 模式：
- `GET /api/admin/community/suggestions?drop=&tag=&status=&format=json|csv`
  ——CSV 导出：同一端点 `format=csv` 返回 text/csv（BOM + CRLF，Excel 直开）。
- `POST /api/admin/community/suggestion-status`：{ id, opsStatus: 'under_consideration'|'selected'|'none',
  note, moderator } → 同批审计。
- `GET /api/admin/community/theme-summary?drop=next-01`：按主题聚合 productType/room/color/
  material/size 提交流行度（JS 侧聚合 tags JSON，行数 ≤200 可接受）+ 主建议/回复分开计数
  + 精选与采用记录列表。
- VPS Admin 界面仍另派（同 4B 裁决）；接口先行 + harness。

---

## 5. 社区互动（方案 8.4，按序开放）

- **Like**：新表 `community_likes`（0006）：
  `id, target_type('community_post'|'drop_theme_suggestion'), target_id, customer_id,
  created_at, UNIQUE(target_type, target_id, customer_id)`。
  `POST /api/community/like`（登录、幂等：已存在 → 200 liked:true 不重复插）、
  `DELETE` 取消；计数冗余到 community_posts.like_count（0006 加列，recount 同批）——
  **Most Loved 口径改为 like_count DESC**（4B 的 comment_count 近似口径废弃，前端排序
  键同步改）。图片 Like 与商品 wanted 完全分离：community_likes 只挂在内容目标上，
  不触碰 wishlist/NotifyMe 任何逻辑。
- **Share**：纯客户端（navigator.share → 回退复制链接）+ trackEvent('community_share')，
  无后端（方案未要求服务端计数）。
- **Report**：新表 `community_reports`（0006，镜像 comment_reports：id, target_type,
  target_id, reporter_customer_id, reason, status open|resolved|dismissed, 时间/处置人）；
  `POST /api/community/report`（登录、限频 3/10min、reason 1..300、只可举报 approved 内容）
  + 管理端处置沿用 admin comments 模式。4B 的 comment_reports 不动。
- **Comment**：Shared Inspiration 详情评论 = comments target_type='community_post'
  （4B 已通，零新增）；Next Drop 建议 = §3。默认 pending 审核，公开后开放回复/举报/删除
  （4B 已具备）。
- 全部复用统一会话、sameOriginGuard、KV 限频、public_api_audit。

---

## 6. 4B 延后项并入建议

| 项 | 建议 | 说明 |
|---|---|---|
| community_approved 服务端上报 | **做**（小） | admin approve 路径内经 GA Measurement Protocol 上报（measurement_id + api_secret 走 env；未配则静默跳过）；与运营报表口径一致，一次到位 |
| R2 孤儿对象清理 | **做**（小） | 新增 Cron Trigger（wrangler.toml `[triggers]` crons 每日一次）调内部清理端点：列 community/ 前缀对象，删「无 community_post_images 引用且无未过期 KV 会话」的孤儿；逻辑放 functions/api/community/_cleanup.ts |
| Verified purchase 周期重算 | **不做**（继续延后） | 发布时点口径已裁决且无投诉面；重算涉及订单历史拉取成本，等真实数据反馈再议（4D/运营反馈） |

---

## 7. 开关

| 开关 | 默认 | 作用域 |
|---|---|---|
| SHARED_INSPIRATION_ENABLED | 关 | Shared Inspiration 类型入口/接口/卡片徽标 |
| NEXT_PUBLIC_COMMUNITY_ENABLED | 已有 | /community、/next-drop 页面生成与导航（4C 页面并入此开关，不新增） |
| COMMUNITY_REWARDS_ENABLED | **0，保持关闭** | 仅在 wrangler.example.toml 预留注释占位，本轮不实现发分 |
| 通知 | 不实现 | 方案 8.7 通知/退订本轮不做（14 节对应项标延后，验收时记录） |

---

## 8. 文件 / 页面 / 接口清单 + 实施步骤（小提交，每步可审）

| # | 内容 | 主要文件 |
|---|---|---|
| a | migration 0006（0005 加列 + drop_theme_suggestions + community_likes + community_reports）+ _community-d1 扩展 + 真实 SQLite harness（0001→0006） | migrations/0006_*.sql、functions/api/community/_community-d1.ts |
| b | Like 端点（POST/DELETE 幂等 + like_count 冗余）+ Most Loved 改口径 | functions/api/community/like.ts、posts.ts 排序键、前端卡片 Like 按钮 |
| c | Shared Inspiration：posts.ts 收 shared_inspiration 类型（开关门控、强制 similar、来源必填）+ 列表/详情类型化展示（Shared inspiration 徽标、无 verified） | posts.ts、CommunityBrowser/CommunityPdpRail |
| d | /community/new 双入口（Real home / Share an Inspiration）+ 表单分支（来源 URL/名称、授权文案差异） | CommunityNewForm |
| e | 主题建议：suggestions 端点（POST/GET/PATCH 截止校验）+ comment-thread 放开 drop_theme（建议 approved 才可回复）+ /next-drop 页面（介绍/精选/心愿商品/建议列表 #discussion）+ drop-home Next Drop 模块计数与精选 | functions/api/community/suggestions.ts、next-drop 页面、drop-home |
| f | admin：suggestions 列表/CSV、theme-summary、suggestion-status（审计同批） | functions/api/admin/community/*.ts |
| g | Report：community_reports 表端点 + 内容卡 Report 按钮（admin 处置接口） | functions/api/community/report.ts |
| h | 4B 延后项（裁决缩小）：R2 孤儿清理 = 管理端手动触发接口（dry-run 默认、?apply=1 才删）；approve 服务端 GA 上报（env 未配静默跳过，可选部署变量） | functions/api/admin/community/cleanup.ts、admin/community/moderate.ts、wrangler.example.toml 可选变量注释 |
| i | 埋点（suggestion_submit/reply/like/share）+ 全量 harness + 双关验证 | 各处 |

每步风险点：
a：ALTER TABLE 兼容（真实 SQLite 回归）；b：幂等与并发（UNIQUE 兜底 + 捕获唯一冲突返回幂等）；
c/d：类型混放（real_home 字段对 shared 必须为空的反向校验）；e：截止时间竞态（接口回读配置
410，前端同步禁用）；f：CSV 转义（引号/逗号/换行）；g：举报目标类型放开后的处置闭环；
h：Cron 在 Pages 的可用性（wrangler.toml [triggers] 对 Pages 项目的支持以 Preview 为准——
不可用则退化为管理端手动触发端点）；i：GA id 缺省静默。

---

## 9. 占位主题（店主未给）

`src/data/next-drop-theme.ts` 占位：`{ id: 'next-01', title: 'Next Drop', description: '',
themeTags: [], submissionStartsAt: null, submissionEndsAt: null, wishlistHandles: [] }`。
页面表现：标题显示 "Next Drop"，说明区显示占位文案（"Theme details coming soon."），
不显示日期（ended/between 文案口径同 4A）；心愿商品区空不渲染；建议提交仍开放
（无截止 = 不截止）。
主题到位后要改的地方（仅一处文件）：next-drop-theme.ts 的 title/description/themeTags/
两个时间/wishlistHandles → 重新构建即生效；无需动接口或表。

---

## 10. 问题与默认决策

真正卡开发的问题：**0 个**（占位主题已让全部链路可开发、可测）。
建议随下批素材一起问店主（不阻塞）：
1. 主题配置内容（名称/说明/标签/征集截止/关联心愿商品清单）——给了只改 §9 一个文件。
2. Shared Inspiration 的「图片」形态：用户自传图（默认：走 4B 上传审核链路）或外链截图
   （默认：不热链外站图片，只渲染来源域名卡片）——两默认已写进 §1，店主有偏好再改。

其余默认决策（已定，写明）：Report 仅登录用户、限频 3/10min、只可举报 approved 内容；
Like 不做匿名计数；Most Loved = like_count；shared_inspiration 无图片时卡片显示来源域名块；
drop_id 关联 Next Drop 由用户提交时选择（默认预选当前主题），运营可改；CSV 用 UTF-8 BOM +
CRLF；Comment 对 shared_inspiration/drop_theme 建议默认 pending 审核后公开（同 4B）。
