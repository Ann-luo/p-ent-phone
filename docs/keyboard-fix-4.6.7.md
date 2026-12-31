# v4.6.7 聊天键盘滚动锚点修复

基于 v4.6.6，修复作者在实体 APK 中发现的键盘关闭后回到更早聊天内容问题。未改签名、包名、数据库格式、API 设置，versionName 4.6.7 / versionCode 109。

## 根因与处理

- 原监听仅在单次视觉高度下降超过 80px 时执行滚到底，忽略收起和多帧 IME 动画；主聊天输入框每次 focus 直接强制滚底；未区分历史窗口、最新尾部与其他聊天容器。
- `js/chat/scroll-btns.js` 共享键盘锚点：记录真实可见滚动区的底部跟随状态或首个可见消息行及偏移，键盘打开/关闭/动画中均恢复，记住旧高度以覆盖 Android adjustResize 和 visualViewport-only 两种行为；手动滚动时取消待执行的旧恢复，切换话题或移除 DOM 时取消过期回调。
- `js/chat/render.js` 过渡期屏蔽由程序滚动或视口变更造成的误触历史分页；真实最新尾部才跟随，旧消息窗口不当作实际末尾。
- 主消息 DOM 已有 120/400 条的有界虚拟窗口。WebView/Chromium 的 content-visibility:auto 在 IME 变化时用占位高度，造成物理锚点漂移；仅主聊天窗口使用真实布局高度，其他列表的延迟渲染保留。正常滚动不持续测量全部行，rAF 合并并用二分定位首个可见行。
- 同时处理主聊天、短信、真实群聊、语音/视频通话的打字日志、论坛帖子回复；朋友圈评论与小屋聊天输入框也使用统一可见区与阅读锚点。AI 小手机里查阅的既有聊天记录是只读展示，无独立发送输入框；不重新设计该功能。
- 短信同一会话刷新时保留输入草稿、键盘焦点和阅读位置；主动发送时仍跟进最新消息。群聊使用实际外层滚动容器而非非滚动的内层。论坛同帖刷新保留阅读位置及焦点。短键盘视口仅收紧相关输入栏冗余留白，不改变普通页面或系统权限。
- 不加载外部网络、不调用任意模型 API、不改 APK 构建签名。

## 验证

- 实际 Chromium 手机浏览器，390×844 → 410 → 844，分帧变化；输入视频通话/短信/群聊/论坛等真实 UI，以本地虚构消息测试。主聊天在最新尾部的键盘开/关、手动翻历史、键盘内手动滚动及旧分页保持；短信刷新草稿/焦点；朋友圈评论和小屋输入。35/35 检查通过。
- 单独模拟 visualViewport 的可视高度变化、window.innerHeight 不变，五主题，包含焦点仍保留或先失焦两种关闭方式。25/25 通过。此为真实浏览器 UI 中的可视视口模拟，并非真机 Android IME。
- 浏览器性能对比：120、400 条消息有界渲染窗口，各 60 帧滚动。修改前后中位约 16.7ms，p95 约 16.7–16.8ms，本次无 >50ms 滚动帧；一次性渲染耗时由约 16/46ms 增至约 68/121ms（共享云端机器的单次实测，不是实体设备 FPS 保证）。取舍为保证消息高度与锚点稳定，仍保留有界窗口。实体设备尤其低端安卓需作者再次体验。
- 原仓库 smoke 599/599、full regression 99/99、single HTML 15/15，救急入口保留。full/single 使用已有 jsdom 26.1.0 兼容运行，原锁定依赖未改。
- 测试记录见 tests/results/keyboard-467.json、keyboard-visualviewport-467.json、keyboard-performance-467.json。测试中的消息/草稿无用户真实记录，不随成品写入正常数据库。

```sh
node tools/build-single-html.mjs dist/p-ent-phone.html
python tests/keyboard-browser.py
python tests/keyboard-visualviewport-browser.py
```

需要 Python Playwright 与 Chromium，可设置 CHROMIUM_PATH, PENT_HTML, PENT_KEYBOARD_RESULTS。成品 HTML 在 dist 内，和外发 HTML 字节一致。APK 请由作者原有签名流程打包。使用实体 APK 验证：停在最后一条消息、点击输入框、输入/收起键盘/返回键，确认最后一条仍可见；再滚至较早消息按同样方式验证。
