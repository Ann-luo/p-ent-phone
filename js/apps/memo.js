// 备忘录数据层（Vue 页读写同一 pent_memos）；旧页面实现已于第10.10步删除。
function pmemoAll(){try{var a=PStore.ls.getJSON('pent_memos',[]);return Array.isArray(a)?a.filter(function(m){return m&&typeof m==='object'&&typeof m.t==='string'}):[]}catch(e){return[]}}
function pmemoSave(a){PStore.ls.setJSON('pent_memos',a)}
function prMemo(){pentVueMount('memo');}
