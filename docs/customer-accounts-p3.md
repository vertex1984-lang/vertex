# Customer Accounts P3 交付记录（2026-12-15，旧社交数据幂等迁移）

> 状态：构建、本地自测与独立复测全绿；未提交、未 push/PR/部署。**领导 2026-12-16 决定：暂不提交**，再次提交须其重新明确同意。最终证据见 §4。
> 基线：`4313432d` + P1/P2 未提交改动叠加。逐文件批次归属见 docs/customer-accounts-p2.md §3。

## 1. 迁移流程（工作单 §P3 逐项）

1. **触发**：买家 verified Shopify 登录后，前端 `AccountSocialModules` 每会话一次（sessionStorage 去重）POST `/api/social/migrate`——不触碰 P0 OAuth/callback 语义；失败静默、下次登录重试，不影响账号页可用性。
2. **uid 匹配**：verified email → `emailToUid()`（`_shared.ts` 既有 P3 预留函数，normalizeEmail(trim+lowercase) → sha256 前 16 hex 位，与旧轻账号口径一致）。
3. **幂等映射**：`migratemap:{customerId}` = `{ customerId, legacyUid, email, migratedAt, done:true }`；映射存在且 done 且 uid 匹配 → 直接早退（零重复执行；响应 `previouslyMigrated:true, copied:0`）。
4. **只读复制**（旧数据绝不删除/改写）：
   - `like:{imageId}:{uid}` → `like:{imageId}:{customerId}`（目标已存在 → `target-exists` 不覆盖）
   - `comment:{sceneSlug}:{uid}` → `comment:{sceneSlug}:{customerId}`
   - `pointslog:{uid}:{entryId}` / `ent:{uid}:{entId}`（中段 uid 形态）→ 换段复制
   - `referral:{uid}` → `referral:{customerId}`
   - `ugc:{postId}`（文档内 `legacyUid` 归属）→ 复制文档补 `customerId + migratedFrom` 到 `ugc:{postId}:migrated:{customerId}`
   - 点赞复制后 `likecnt:{imageId}` 按权威记录精确重算（与 like.ts reconcile 同口径）
   - **搬运 ≠ 激活**：pointslog/ent/referral 仅复制数据记录，权益展示维持 "not enabled"（响应明示 `entitlementsActivated:false`）
5. **防重复/防覆盖**：三层——映射级早退；单条记录级（目标存在 → target-exists）；日志级（`migrationlog` 已含 sourceKey → 跳过）。harness 断言：重复迁移零复制、日志不增、计数不重复、旧键原值保持。
6. **日志与回滚依据**：预防性加固后采用逐项日志 `migrationlog:{customerId}:{sourceKey}`（每条 `{sourceKey, targetKey, at, result}`），避免并发或重试覆盖数组、真实区分 copied/skipped/failed；旧键全部原样保留（harness 逐键对比断言），回滚 = 依据日志删除复制目标即可（本批不实现自动回滚，属运维操作）。
7. **无旧数据买家**：迁移零命中 → 直接以 customerId 新键运转（键层天然支持）。
8. **明确不做**（工作单）：多邮箱绑定、订单认领、旧云心愿 `wl:*` 迁移——harness 断言 `wl:*` 原样保留且不创建新 wishlist 键。不照搬旧 OTP 分支逻辑。

## 2. 接口

- `POST /api/social/migrate`（sameOriginGuard + verified 会话；游客 200 `loggedIn:false`；跨源 403；身份降级 503 retryable；内部异常 503 诚实可重试，绝不 500 伪装成功）
- `GET /api/social/migrate`（只读：当前买家迁移状态 `{migrated, legacyUid, migratedAt}`）

## 3. 批次归属

| 文件 | 归属 |
|---|---|
| `functions/api/social/_social-store.ts` 中 `migrateLegacySocialData`/`getMigrationMap`/`getExcludedLegacyOwners`/`reconcileLikeCountFor`/`MIGRATE_MAP_PREFIX`/`MIGRATION_LOG_PREFIX`/`MIGRATE_UID_PREFIX` | **P3**（文件本身 P2 创建；计数排除 helper 为 M5 集成） |
| `functions/api/social/migrate.ts` | **P3** 新增 |
| `functions/api/social/like.ts` reconcileLikeCount | **M5 投影集成修复**（2026-12-16）：仅计数投影改用与迁移共用去重口径——**P0 安全语义零改动**（身份/action journal/防重放/本人 liked 语义未触碰；lead 明示允许） |
| `src/components/v2/AccountSocialModules.tsx` 迁移触发 effect | **P3**（文件含 P1 批次改动） |
| `scripts/customer-accounts-p0-test.cjs` P3/M5 部分 | **P3/M5** |
| `docs/customer-accounts-p3.md`、本文件 | **P3/M5** |

## 3.1 CONCERN-M5：迁移后同逻辑买家只计 1 人（2026-12-16，提交前必修）

口径（lead 拍板）：同一逻辑买家旧 uid + 新 customerId 点赞公开计数只计 1 人；旧记录只读保留不删除不改写；迁移完成后旧记录不额外计数；新身份取消后旧记录不得复活；未迁移旧用户正常计数；本人 liked 权威实时、全局计数维持延迟收敛。

实现（最小集成）：

- 新索引 `migrateuid:{legacyUid} = customerId`：**仅在全部记录处理成功、准备标记完成时写入，且必须先于 `done:true` 成功落盘**——部分失败期间不写索引，旧记录继续正常计数（不早排除导致少计）。
- 共享计数投影 `reconcileLikeCountFor(kv, imageId, excludedOwners)`（`_social-store.ts`）：owner 用 **前缀切片** 精确比对（绝不 `lastIndexOf(':')` 解析含 gid 键 → 杜绝垃圾 likecnt 键）；完整分页；last-writer-wins 覆盖。
- `like.ts` `reconcileLikeCount` 改为调用共享口径（exclusion list 来自 `migrateuid:*` 完整分页）——日常 reconcile 与迁移 reconcile 同一去重口径，无双计分叉。
- `migrate.ts` 重算：imageId 仅从本次处理的已知 like sourceKey（`like:{imageId}:{legacyUid}` 精确去尾缀）推导，绝不全局扫描解析。

**M5 完成边界终封（lead 终审 2026-12-16）**：先成功写 migrateuid 索引、再写 done:true——索引写失败绝不标记完成（done:false + `indexFailed:true` → 端点 503 retryable 可区分 `indexFailure`，不伪造 source record copied/failed 计数）；运行锁结束即释放；重试只补索引（数据逐项日志 skip 不双报），索引补齐后 done:true 并收敛公开计数。harness 定向故障链：数据全成功 + 仅索引失败 → 503/done:false/不过早排除（计数保持 2）→ 撤故障重试 copied:0/skip/索引补齐/done:true/公开计数收敛 1 → 三跑幂等零副作用。

语义矩阵（harness 全覆盖）：迁移前旧 uid 计 1 → 迁移后物理 2 键公开仍 1（旧只读保留）→ 新身份取消 → 公开 0（旧不复活）→ 重新点赞 1 → 未迁移旧用户与另一买家计数不受影响 → 部分失败重试不双计（未完成期间旧 uid 仍计数，属延迟收敛暂态偏大）→ 无垃圾 likecnt 键 → 1100 owner 分页完整计数 1101。

## 4. 自测证据

最终主 harness：**220 passed / 0 failed**（含 M5、完成边界、原始值保真与浏览器收藏分批回归）。完整证据链六项均真实 `exit 0` 且逐项正向摘要为 `fail=0`：主 harness 220/220、对抗重放 14/14、orders proxy 14/14、hardening 24/24、FAIL-H 13/13、M5 + IndexFailKV 20/20。最终日志：`D:\opencode_workspace\report\customer-accounts-p0-verification\p2p3-regression-20261216.log`，SHA-256 `281ea514d2b16715ecbee46e5f6051695c350dda25c3d450004637a72fd950ca`。

独立验证窗口最终复测与诊断：M5 + IndexFailKV 20/20；`final-chain-diagnosis.md` 判定最新五项失败均为测试脚本自身问题而非产品回归，修正后保留并加强了原始点赞值、raw JSON、活跃锁/过期锁、done 后零新数据及 M5 计数覆盖；`favorites-batch-retest-result.md` 对最终浏览器分批增量判定 PASS。最新前端增量后完整 `next build` 重新通过（1241 pages generated），最终根/Functions strict TypeScript 均 exit 0。模拟证据不替代 H 阶段真实 Shopify/KV 验收。

## 5. 未做项与原因

- 自动回滚命令/工具：本批只提供日志依据；自动回滚属运维工具，未授权。
- 多邮箱绑定/订单认领/旧云心愿迁移：工作单明确不做（单独评审）。
- 真实旧数据迁移演练：本地全部 mock；真实 `wl:*`/旧键量级与内容属 H 阶段。
- 迁移完成后的 UI 通知：静默幂等迁移（权益未激活无 UI 差异），如需通知待领导拍板。
