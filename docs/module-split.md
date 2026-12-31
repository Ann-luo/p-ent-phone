# 大文件拆分（v4.3.3）

原则：只在顶层语句/CSS 顶层规则边界切分，按原顺序加载；拆分前后拼接内容逐字一致，不改功能、数据键、UI、备份与救急。清单与原文件哈希见 `module-split-manifest.json`，回归测试按清单拼接读取。

已拆：`css/style.css`（10 块）、`js/memory.js`（4）、`js/desktop/shell.js`（3）、`js/core/state.js`（2）、`js/apps/forum.js`（2，懒加载顺序）、`js/apps/reverse.js`（2，懒加载顺序）、`js/features/moments.js`（2）、`js/chat/extras.js`（2）。

暂未硬拆：`js/core/play-batch2.js`、`js/apps/cottage.js`、`js/core/enhance.js`、`js/desktop/cherry.js` 是整包 IIFE，内部闭包共享状态；后续应逐个抽内部函数/子模块并回归，不能按行硬切。

## v4.6.5 UI 精修
CSS 旧 10 个分片原样保留，在其后加载 11、12、13 三个独立 UI 样式分片；记忆 UI 与桌面 shell 分片增加展示/编辑层结构，原数据/召回/导入导出核心不变。清单更新相关分片的拼接哈希。

## v4.6.6
最后追加 css/14-compact-desktop.css 补足浏览器矮屏适配与二级桌面、待办/回忆 UI。CSS 清单已同步。

## v4.6.7
追加 css/15-keyboard-anchor.css，更新聊天键盘监听、短信和论坛/群聊输入显示。CSS、桌面 shell 与论坛分片清单同步。
