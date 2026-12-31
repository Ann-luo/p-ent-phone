# Vue 3 + TypeScript 渐进迁移契约（第 10.1 步）

冻结日期：2026-12-31。基线 v3.7.11（versionCode 71），冒烟 379/379。
回退版：`p-ent-phone-rollback/p-ent-phone-test-v3.7.11.apk`（同测试包名同签名，可覆盖装回）。

## 不变式（迁移期间不得破坏）

1. **UI/功能**：保留现有 UI、五主题、全部功能；一页一页迁，新旧并存，每页有开关、旧页保留。
2. **数据结构**：不改任何既有键名与字段含义。试点页备忘录仍是
   `pent_memos: Array<{ t: string; d: number; pin?: boolean }>`，经 `PStore.ls` 读写（双写影子照常）。
3. **备份兼容**：备份格式、加密备份、导入剥 Key 规则不变；旧备份能导入新版，新版备份旧版能导入
   （试点开关配置 `pent_vue_pilot_cfg` 是新增普通键，旧版导入会忽略/原样保留，不影响恢复）。
4. **话题隔离**：记忆按 `房间::话题` 隔离，Vue 层不许绕过；试点页不碰聊天/记忆数据。
5. **五锁**：整 App / 桌面 / 聊天 / AI 小手机 / AI 锁应用语义不变；Vue 组件不自建锁逻辑。
6. **原生桥**：`PentNative`（Key 密钥库等）接口不变；Vue 层不直接碰 localStorage/indexedDB，
   只经 `PStore` 与既有全局函数。
7. **包名与签名**：正式包名 `com.annluo.pentphone` 不变；测试版固定脚本
   `~/workspace/.tools/build-test-apk.sh`，包名 `com.annluo.pentphone.test`、同一 debug keystore，
   可覆盖安装不丢数据。正式签名由安染本人打包。
8. **体积预算（10.2 门槛）**：试点 bundle（Vue runtime-only，gzip 前）≤ 160KB；
   测试 APK ≤ 950KB（基线 772K）；懒加载，首屏不解析 Vue；老 WebView（minSdk 24）可跑，
   构建目标 es2017。超预算停下汇报，不硬上。

## 试点范围（10.4）

备忘录页（低风险 CRUD）：列表/搜索/新增/编辑/置顶/删除，UI 与旧页一致（同 class、同文案）。
开关 `pent_vue_pilot_cfg {memo:boolean}` 默认开；关掉或 bundle 加载失败自动回旧页，数据同一份。
聊天页最后迁，本轮不碰。

## 10.5–10.6 第一批（v3.7.13）

- 10.5 组件库：`vue-pilot/src/components.ts`（PButton/PCard/PListItem/PEmpty/
  PSectionTitle/PInput/legacyBackButton），只封装既有 class 与 `--p-*` 主题令牌，
  备忘录页已改用组件库。
- 10.6 第一批小 App：计算器（`pent_calc_hist`）、拨号（`pent_calls`，模拟通话
  仍走旧 `pdcall`）、新手小本本（静态内容）迁 Vue；bundle 改名
  `js/vue/pages-vue.js`（81.2KB，预算 ≤180KB），懒加载。
- 开关 `pent_vue_pilot_cfg {memo,calc,dialer,guide}` 每页独立、默认开，
  关掉或挂载失败回旧页，数据同一份。聊天页仍未迁，最后换。
- 桌面搜索修复：合并内存 `agents` 与持久化 `pent_agents_list`，联系人优先，
  新增/导入角色可搜。
