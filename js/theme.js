/* 5 themes; wallpaper decoupled: theme controls icon/UI palette,
   custom wallpaper (pent_wp) only replaces desktop background. */
var pTHEME_BG={
  moonlight:'radial-gradient(90% 55% at 85% 0%,#3a5a94 0%,rgba(27,53,96,.55) 45%,rgba(8,22,48,0) 75%),linear-gradient(180deg,#0a1c3d 0%,#10294f 48%,#1a3560 80%,#27436e 100%) center/cover',
  matcha:'radial-gradient(70% 40% at -5% 18%,rgba(168,191,126,.55),rgba(168,191,126,0) 70%),radial-gradient(65% 36% at 108% 40%,rgba(190,207,150,.6),rgba(190,207,150,0) 70%),linear-gradient(170deg,#f8f5e2 0%,#f0f1d7 50%,#e3eac6 100%) center/cover',
  pixel:'radial-gradient(80% 45% at 50% 0%,rgba(107,79,174,.55),rgba(107,79,174,0) 70%),linear-gradient(180deg,#2c1a5c 0%,#241547 55%,#180d36 100%) center/cover',
  mist:'radial-gradient(80% 40% at 50% 0%,rgba(255,255,255,.9),rgba(255,255,255,0) 70%),linear-gradient(180deg,#f2f7fa 0%,#e2edf4 55%,#c9dcea 100%) center/cover',
  cherry:'radial-gradient(60% 34% at 105% 0%,rgba(232,84,84,.28),rgba(232,84,84,0) 70%),linear-gradient(180deg,#fff8ee 0%,#fff1e2 60%,#fde3d2 100%) center/cover'
};
var pTHEME_NAMES={moonlight:'🌙 月夜星尘',matcha:'🍵 抹茶奶盖',pixel:'👑 像素王宫',mist:'🌊 雾蓝海盐',cherry:'🍒 樱桃汽水'};
var pTHEMES=pTHEME_BG; /* back-compat */
function pNormalizeTheme(t){
  if(pTHEME_BG[t])return t;
  if(t==='dark')return 'moonlight';
  if(t==='light')return 'mist';
  return 'matcha'; /* blue / unknown / first run -> default matcha */
}
function pCurrentTheme(){return pNormalizeTheme(PStore.ls.getRaw('pent_theme'))}
function psetTheme(name){
  name=pNormalizeTheme(name);
  PStore.ls.setRaw('pent_theme',name);
  document.body.dataset.ptheme=name;
  document.body.classList.toggle('p-has-wp',!!PStore.ls.getRaw('pent_wp'));
  /* Decoupled: only paint theme background when no custom wallpaper.
     A custom wallpaper is never overwritten by switching theme. */
  if(!PStore.ls.getRaw('pent_wp')&&typeof _pdt!=='undefined'&&_pdt){
    _pdt.style.background=pTHEME_BG[name];
  }
  if(typeof prSettings==='function'){try{prSettings()}catch(e){}}
  if(typeof pnotify==='function')pnotify({title:PI18n.t("adea897d37ce06"),text:PI18n.s(pTHEME_NAMES[name]),icon:'🎨'});
}
function papplyTheme(){
  var t=pCurrentTheme();
  document.body.dataset.ptheme=t;
  document.body.classList.toggle('p-has-wp',!!PStore.ls.getRaw('pent_wp'));
  if(!PStore.ls.getRaw('pent_wp')&&typeof _pdt!=='undefined'&&_pdt){
    _pdt.style.background=pTHEME_BG[t];
  }
}
