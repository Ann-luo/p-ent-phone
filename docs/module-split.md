# 大文件拆分（v4.3.3）

原则：只在顶层语句/CSS 顶层规则边界切分，按原顺序加载；拆分前后拼接内容逐字一致，不改功能、数据键、UI、备份与救急。清单与原文件哈希见 `module-split-manifest.json`，回归测试按清单拼接读取。

已拆：`css/style.css`（10 块）、`js/memory.js`（4）、`js/desktop/shell.js`（3）、`js/core/state.js`（2）、`js/apps/forum.js`（2，懒加载顺序）、`js/apps/reverse.js`（2，懒加载顺序）、`js/features/moments.js`（2）、`js/chat/extras.js`（2）。

暂未硬拆：`js/core/play-batch2.js`、`js/apps/cottage.js`、`js/core/enhance.js`、`js/desktop/cherry.js` 是整包 IIFE，内部闭包共享状态；后续应逐个抽内部函数/子模块并回归，不能按行硬切。
