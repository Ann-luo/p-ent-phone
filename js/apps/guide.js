// 新手小本本：桌面独立 App，可删（商店下载/重装回来），内容与设置→帮助同步要点。
function prGuideLegacy() {
  var el = document.getElementById('paGuideB'); if (!el) return;
  function card(t, b) {
    return '<div style="background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:12px 14px;margin:6px 12px;line-height:1.65;font-size:14px;color:var(--ink)"><div style="font-weight:700;margin-bottom:4px">' + t + '</div><div style="color:var(--ink-soft)">' + b + '</div></div>';
  }
  function sec(t) {
    return (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(t)
      : '<div style="font-weight:700;margin:14px 12px 4px;color:var(--ink)">' + t + '</div>';
  }
  var h = '';
  h += '<div style="text-align:center;padding:16px 12px 4px;color:var(--ink)"><div style="font-size:34px">📒</div><div style="font-size:18px;font-weight:700;margin-top:4px">新手小本本</div><div style="font-size:12px;color:var(--ink-soft);margin-top:4px">基础操作 + 常见问题，慢慢翻，不用一次看完</div></div>';
  h += card('📌 备注：还有个「帮助」', '这个小本本是桌面 App，看熟了可以删掉（统一去「商店」卸载，长按图标不删 App），想看时去「商店」点「📥 下载」就能装回来，删它不影响任何数据。另外「设置 → ❓ 帮助与使用说明」里还有一份更完整的帮助（全部功能、数据上限、导入导出细节都在那），找不到功能先去那翻。');
  h += sec('🚀 第一次用，照着做');
  h += card('1️⃣ 解锁进桌面', '点锁屏进桌面，左右滑翻页；长按图标进编辑模式可拖动排序、建文件夹；删 App 统一去「商店」卸载（聊天/设置/通知/相机/记忆宫殿/世界书是系统应用删不掉，其余删了都能在商店装回来）。');
  h += card('2️⃣ 先配模型（最重要）', '设置 → AI 模型管理，填你自己的接口：只支持 OpenAI 格式、Claude Messages、Gemini 原生三种，填地址 / Key / 模型名保存。没配也能逛桌面玩本地功能，但 AI 回复等要烧 API 的功能用不了。Key 只存本机，别把含 Key 的备份发给别人。');
  h += card('3️⃣ 开始聊天', '桌面点「聊天」，打开默认最新消息，上滑翻历史。想让它记住重要的事，直接说「记住……」；聊满 100 条它会自动提炼一次长期记忆，记忆宫殿里能看能删。');
  h += sec('🧭 几个容易搞混的');
  h += card('角色与话题', '一个角色多个话题，每个话题是独立世界：聊天、记忆、朋友圈、日记、AI 小手机都按话题隔离，同位体不串话。');
  h += card('世界书 / 角色卡', '快速开始去「角色卡商店」一键导入预设；有酒馆卡去「世界书」导入 JSON / PNG。世界书导入后记得勾「角色」或「本话题」才加载，重复导入会弹窗提示已有。');
  h += card('五种锁别搞混', '整 App 锁 / 桌面锁屏：真切后台回来才锁；聊天锁：退出聊天就锁；AI 小手机锁：退出它就锁；AI 锁应用：它主动锁别的 App。打开文件选择 / 相机不算切后台，不会弹锁吞导入。');
  h += card('数据与备份', '数据全本地，没有服务器，卸载或清数据就没了：设置 → 数据备份定期导出，换机导入恢复。备份可能含密钥和私人内容，当密码文件保管。');
  h += card('烧钱提醒', '带「模型 / API」字样的按钮会烧你自己的额度，本地 / 免费的不烧；设置里能设 Token 硬预算和各处上下文上限，怕超支先设上限。');
  h += sec('❓ 常见问题');
  h += card('导入没反应？', '看有没有「已经有了」弹窗（重复导入不建副本），或文件是不是酒馆卡 / 世界书 JSON、PNG。');
  h += card('世界书不生效？', '多半没勾选加载，或条目关键词没在最近 20 条聊天里出现；常驻条目才每次都带。');
  h += card('页面空白 / 卡住？', '切后台再回来或划掉重开，多数会自愈；打开聊天停在最早消息的问题已修，默认最新。');
  h += card('怎么更新？', '设置 → 检查更新，正式版可下载覆盖安装、数据不丢；测试版不走正式更新源。维护看心情，不保证更新；反馈问题前先导出备份，并说清点了什么。');
  h += '<div style="display:flex;gap:8px;margin:12px"><button class="pent-btn" style="flex:1" onclick="popenApp(\'paSettings\')">⚙️ 去设置 / 帮助</button><button class="pent-btn" style="flex:1" onclick="popenApp(\'paCardShop\')">🃏 角色卡商店</button></div>';
  h += '<div style="height:48px"></div>';
  el.innerHTML = h;
  try { el.scrollTop = 0; } catch (e) {}
}

// ===== 第10.6步 分发器 =====
function prGuide(){
  try{
    var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().guide:true;
    if(on&&window.PVuePages&&window.PVuePages.mount('guide'))return;
  }catch(e){}
  prGuideLegacy();
}
