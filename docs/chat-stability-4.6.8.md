# v4.6.8 聊天输出稳定性修复

## 用户反馈及修复

用户在 APK 主聊天中发现 AI 输出回复时界面偶尔抖动。基于 4.6.7，未改主题布局、模型请求策略、数据结构、签名或包名。

- 主聊天把「正在输入」移到聊天列表尾部，不再通过显示/隐藏一个独立的 flex 子项挤压消息区；发送和停止按钮统一为 44px 外框，避免状态切换时 8px 高度差。
- 连续流式块按动画帧合并 DOM 更新，首块同时切换输入状态；最终回复同步覆盖并清除待渲染草稿，保留连发节奏、标记清洗和存储逻辑。
- DOM 变更前捕获阅读锚点，贴近最新时跟随；主动翻历史时保持同一可见行及其像素偏移。原 120/400 条虚拟窗口仍保留。避免延时复钉覆盖用户手势、重复日期栏、整页重建时所有旧气泡重播入场动画。
- 短信同一会话刷新保留实际输入框、光标及滚动元素，不做卸载重挂；群聊在 100 条渲染窗口裁减时仍按行标识定位；打字通话不再因每条 AI 回复而无条件跳底。
- 论坛同帖更新保留实际输入框与滚动区域，回复按稳定 ID 定位，等待回复状态放到列表尾部；朋友圈保留打开的评论表单及搜索框，后台发帖/评论更新保持阅读位置；小屋的对话气泡和输入框未重建，验证回复同步主聊天。
- 镜像草稿栏和 MCP 工具状态变化也使用相同的主聊天锚点。所有测试均封锁外网，使用本地虚拟回复、虚拟聊天记录，不消耗模型 API。

## 验收

```bash
node tools/build-single-html.mjs dist/p-ent-phone.html
node tests/smoke.js
node tests/full-regression.mjs
node tests/single-html.mjs
# 安装 Python Playwright 及 Chromium，或设置 CHROMIUM_PATH 指定 Chromium
python tests/chat-stream-browser.py dist/p-ent-phone.html chat-stream-results.json
python tests/chat-secondary-browser.py dist/p-ent-phone.html chat-secondary-results.json
PENT_HTML=dist/p-ent-phone.html python tests/keyboard-browser.py
PENT_HTML=dist/p-ent-phone.html python tests/keyboard-visualviewport-browser.py
```

基线 4.6.7 早期 35 项输出测试中 24 项通过，复现了同一天重复日期栏以及向上翻 180px 后被新回复强行拉回底部的现象。新版测试额外覆盖了输入状态、发送/停止按钮尺寸、80 次连续流式块与键盘尺寸变化并发、连发完成、后台整页刷新。

手机尺寸 Chromium 实测不等同于 Android 实体 WebView/系统输入法。建议使用原签名打 APK 后检查：AI 长回复、快速流式块、分条连发、生成过程中上滑阅读、键盘打开和收起、停止生成、打开镜像输入框时的显示，以及短信/群聊/通话/论坛后台收到回复。不需要改动 API Key 或备份格式。

最终构建验证：5 主题主聊天 60/60；短信、群聊、通话、论坛、朋友圈、小屋 18/18；键盘尺寸变化回归 35/35、独立 visualViewport 回归 25/25；历史 smoke 599/599、full-regression 99/99、single-html 15/15。共 138 项浏览器场景检查及 713 项既有测试通过。具体浏览器结果保存在 tests/results 中。
