'use strict';
// Real seconds, counted only while playing. Reach the first upstroke in slow motion.
function rescuePace(t,reduced){
  if(t>=1.2)return 1;
  const smooth=THREE.MathUtils.smoothstep;
  return 1-(reduced?.35:.75)*smooth(t,0,.06)*(1-smooth(t,.4,1.2));
}
const touchLayout=matchMedia('(pointer: coarse), (max-width: 680px)');
function showFlightPrompts(ui,p,missed='',rehold=false,rearm=false,keyboard=false,space=false){
  const pending=ui.getElementById('pending'),cue=ui.getElementById('finalCue');
  const coach=p.coach,e=p.events[p.next],phone=touchLayout.matches;
  const back=coach?.bankAt!=null&&p.time-coach.bankAt<1;
  const note=back?'+1  已归队':p.pending?'+'+p.pending+(coach?(p.deployed?'  同伴护送中':'  召回中'):'  松开召回'):missed;
  if(pending.textContent!==note)pending.textContent=note;
  pending.hidden=!note;
  const f=p.finale;
  const hint=ui.getElementById('lesson'),stage=p.lesson?.stage;
  let action=stage==='release'&&!rehold?'release':stage==='wait'||(rehold&&p.lesson)?'hold':'';
  let label=action==='release'?'松开展翅':phone?'长按俯冲':'按住左键俯冲';
  if(rearm){
    action='send';label=phone?'重新按住「放飞」':'重新按住右键或 E';
  }else if(coach?.stage==='send'&&p.time-coach.signalAt>.14){
    action='send';label=phone?'先按住「放飞」':keyboard?'先按住 E 放飞':'先按住右键或 E 放飞';
  }else if(coach?.stage==='dive'){
    action='hold';label=phone?'保持放飞，按住「俯冲」':keyboard?'保持放飞，按住空格俯冲':'保持放飞，按住左键俯冲';
  }else if(coach?.stage==='escort'&&coach.stillDiving&&p.time-p.pendingAt>.24){
    action='release';label=phone?'松开「俯冲」，保持放飞':space?'松开空格，保持放飞':'松开左键，保持放飞';
  }else if(coach?.stage==='recall'){
    action='recall';label=phone?'松开「放飞」召回':keyboard?'松开 E 召回':'松开右键召回';
  }else if(coach?.stage==='gate'&&coach.stillDiving){
    action='release';label=phone?'松开「俯冲」滑翔':space?'松开空格滑翔':'松开左键滑翔';
  }else if(e?.reminder&&e.faltered&&e.dz>9&&!p.deployed){
    action='send';label=phone?'按住「放飞」':'按住右键或 E 放飞';
  }else if(e?.reminder&&e.guided!=null&&e.dz>9&&!p.holding){
    action='hold';label=phone?'按住「俯冲」':keyboard?'按住空格俯冲':'按住左键俯冲';
  }else if(p.pending&&!coach&&p.events[p.next-1]?.reminder&&p.deployed){
    action='recall';label=phone?'松开「放飞」召回':keyboard?'松开 E 召回':'松开右键召回';
  }
  if((action==='release'?space:keyboard)&&!phone&&action&&!stage)action='key';
  if(action){
    const message=ui.getElementById('lessonText');
    if(message.textContent!==label)message.textContent=label;
    hint.dataset.action=action;
  }
  hint.hidden=!action;
  let prompt='';
  if(rehold&&f||f?.stage==='follow'&&f.time>=DIVE_AT-.15){
    prompt=(rehold?'':'跟上它，')+(touchLayout.matches?'长按俯冲':'按住左键或空格俯冲');
  }else if(f?.stage==='dive'&&f.signalAt!==null){
    prompt='松手';
  }
  cue.style.color=prompt==='松手'?'var(--gold)':'';
  if(cue.textContent!==prompt)cue.textContent=prompt;
  cue.hidden=!prompt;
}
function createRavenGame(host,view,sound,soundSwitch,exit,requestFrame){
const ui=host.attachShadow({mode:'open'});
ui.innerHTML="<style>:host{--ivory:#f8f7f4;--ink:#1d1e21;--gold:#f1d299;--serif:\"Songti SC\",\"STZhongsong\",\"SimSun\",\"Noto Serif CJK SC\",serif;--g:clamp(22px,4vw,74px);font-family:\"Segoe UI\",\"Microsoft YaHei\",sans-serif;color:var(--ivory)}\n*{box-sizing:border-box}:host{margin:0;overflow:hidden;width:100%;height:100%;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none}\n[hidden],.phone{display:none!important}button{appearance:none;font:inherit;color:inherit;background:none;border:0;cursor:pointer;outline-offset:5px;touch-action:none;-webkit-tap-highlight-color:transparent;transition:background-color .18s,transform .18s,color .18s}button:hover{transform:translateY(-2px)}button:active{transform:translateY(1px)}\nsvg{width:24px;height:24px;display:block;pointer-events:none}\n#world,#vignette,.layer,#hud,#hurt{position:absolute;inset:0;width:100%;height:100%}\n#vignette,#hurt,#hud{pointer-events:none}\n#vignette{background:linear-gradient(#13151a20,transparent 21%,transparent 74%,#11121729),radial-gradient(ellipse at center,transparent 50%,#18191d17)}\n#hurt{box-shadow:inset 0 0 100px 18px #f3451f;opacity:0}\n#tools{position:absolute;z-index:6;top:max(26px,env(safe-area-inset-top));right:var(--g);display:flex;gap:10px}\n#tools button,.maneuver{display:grid;place-items:center;padding:0;width:44px;height:44px;border:1px solid #ffffff85;border-radius:50%;background:#14151aa1;backdrop-filter:blur(7px)}\n#tools button:hover,.maneuver.held{background:var(--ink)}\n#tools svg{width:20px;height:20px}#sound[aria-pressed=true] #mute,:host(:not([data-mode=play])) #stop{display:none}\nh2,p{margin:0}\n.sup{display:flex;align-items:center;gap:15px;font-weight:600;letter-spacing:.36em}\n.window p{font-size:clamp(14px,1.2vw,19px);font-weight:500;letter-spacing:.06em;line-height:1.96}\n.primary,.minor{min-height:54px;display:inline-flex;justify-content:center;align-items:center;padding:0 28px;font-size:16px;gap:27px;font-weight:600;letter-spacing:.11em}\n.primary{background:var(--ivory);color:var(--ink);border-radius:3px}\n.primary svg{width:29px;height:20px;transition:transform .25s}\n.primary:hover svg{transform:translateX(5px)}.primary:hover{background:#e9d5ae}\n:host([data-mode=play]) #world{cursor:none}\n#hud{text-shadow:0 1px 6px #091929bd,0 1px 18px #0919299c;font-size:14px;font-variant-numeric:tabular-nums}\n#lesson{position:absolute;bottom:max(9.2vh,var(--mode-clearance));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:13px;white-space:nowrap;font-size:clamp(15px,1.24vw,19px);letter-spacing:.095em;text-shadow:0 1px 5px #0f0f10,0 1px 12px #0f0f10;isolation:isolate}\n#lesson:before{content:\"\";position:absolute;inset:-16px -70px;background:radial-gradient(ellipse,#101014a6 14%,#15151985 40%,transparent 71%);z-index:-1}\n#lesson svg{width:26px;height:36px;filter:drop-shadow(0 1px 3px #151519)}\n#lesson .leftKey{fill:var(--gold);animation:pressKey 1.35s ease-in-out infinite}\n#lesson:is([data-action=send],[data-action=recall]) .mouse{transform:scaleX(-1)}\n#lesson:is([data-action=release],[data-action=recall]){color:var(--gold)}\n#lesson:is([data-action=release],[data-action=recall]) .leftKey{animation:none;fill:transparent}\n#lesson[data-action=key] svg{display:none}\n#lesson .tap{display:none}\n@keyframes pressKey{0%,90%,100%{opacity:.28}23%,68%{opacity:1}}\n.stats,.speed{position:absolute;left:var(--g)}\n.stats{top:max(24px,env(safe-area-inset-top))}\n#pending{position:absolute;left:0;top:calc(100% + 6px);font-weight:600;color:var(--gold);white-space:nowrap;text-shadow:0 1px 4px #151519,0 0 9px #151519}\n#finalCue{position:absolute;left:50%;top:max(13vh,76px);transform:translateX(-50%);font-weight:600;letter-spacing:.07em;font-size:clamp(15px,1.5vw,22px);white-space:nowrap;text-shadow:0 1px 5px #151519,0 0 15px #151519}\n.counter{display:flex;gap:8px;align-items:center}.counter svg{width:39px;height:30px;filter:drop-shadow(0 1px 3px #17171965)}\n.counter strong,.speed b{font-size:36px;font-weight:550;line-height:1.1}\n.counter span{margin-top:10px;font-size:13px}\n\n.route{position:absolute;left:50%;top:max(32px,env(safe-area-inset-top));transform:translateX(-50%);text-align:center;width:clamp(160px,16vw,266px);letter-spacing:.07em;color:#27272b;text-shadow:0 0 4px #fff,0 0 16px #fff}\n.route::before{content:\"\";position:absolute;inset:-20px -56px;background:radial-gradient(ellipse,#faf9f7b3,transparent 70%);z-index:-1}\n\n#distance{font-size:12px;letter-spacing:.14em;font-weight:600}\n.rail{height:2px;background:#22242b73;position:relative;margin-top:12px}\n.rail em{display:block;height:100%;background:var(--ink);width:0}\n.rail i,.rail em:after{position:absolute;top:50%;width:7px;height:7px;background:#454548;box-shadow:0 0 3px #fff;transform:translate(-50%,-50%) rotate(45deg)}\n\n.speed{bottom:5vh}.speed small{font-size:11px;letter-spacing:.13em}.speed b{font-style:italic;font-size:28px}\n.maneuver{display:none;pointer-events:auto;position:absolute;bottom:max(5vh,env(safe-area-inset-bottom));width:73px;height:73px;background:#18181cb7;font-size:13px;align-content:center;gap:4px}\n#fold{right:var(--g)}#deploy{left:var(--g)}\n#flockHint .pc,#flockHint .phone{color:var(--gold)}\n.layer{display:grid;place-items:center;text-align:center;z-index:5;background:#0e0e12d6;backdrop-filter:blur(9px);overflow:auto;padding:30px 4vw;touch-action:pan-y}\n.window{animation:pop .28s ease-out both}.sup{justify-content:center;color:var(--gold);font-size:13px}\nh2{font-family:var(--serif);font-size:clamp(36px,5vw,68px);font-weight:700;letter-spacing:.085em;margin:2vh 0 3vh}\n.row,.metrics,#options{display:flex;gap:18px;align-items:center;justify-content:center}\n.row{margin:5vh auto 0}.minor{border:1px solid #fff7;border-radius:3px}.minor:hover,:is(#upgrade,#pause) .back:hover{color:var(--gold)}\n:is(#upgrade,#pause) .back{margin-top:2.2vh;padding:10px 18px;opacity:.85}\n.metrics{margin:4vh 0;gap:0;font-size:14px}\n.metrics div{padding:0 2.5vw}.metrics div+div{border-left:1px solid #fff5}\n.metrics b{display:block;font-size:clamp(21px,2.8vw,38px);font-weight:500;margin-top:6px}\n#record{letter-spacing:.1em;color:var(--gold)}\n#diveStats{font-size:14px;margin:0 auto 12px}\n#options{margin:5vh auto 0;align-items:stretch}\n#options button{width:clamp(200px,20vw,290px);padding:22px 16px 34px;background:#29292dd9;border:1px solid #e2dcd661;border-radius:4px}\n#options button:hover,#options button:focus-visible{background:#404045;border-color:var(--gold);transform:translateY(-6px)}\n#options span{display:block;font-size:14px;line-height:1.75}#options em{display:block;color:var(--gold);font-size:13px;font-style:normal;letter-spacing:.24em}\n#options strong{display:block;font-size:28px;font-family:var(--serif);letter-spacing:.08em;margin-bottom:10px}\n#options svg{stroke:var(--gold);stroke-width:1.3;fill:none;margin:26px auto;width:72px;height:72px}\n.tip{font-size:14px;margin-top:4vh;opacity:.8}\n@keyframes pop{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}\n@media(pointer:coarse),(max-width:680px){\n  #lesson .mouse{display:none}#lesson .tap{display:block}#lesson{bottom:max(17vh,var(--mode-clearance));gap:9px}\n  #hud:has(#deploy:not([hidden])) #lesson{bottom:max(17vh,calc(5vh + 80px),var(--mode-clearance))}\n  #hud:has(#lesson[data-action=send]:not([hidden])) #deploy,\n  #hud:has(#lesson[data-action=hold]:not([hidden])) #fold,\n  #hud:has(#lesson[data-action=recall]:not([hidden])) #deploy{color:var(--gold);border-color:currentColor}\n  .pc{display:none!important}p.phone{display:block!important}#flockHint .phone{display:inline!important}\n  .maneuver{display:grid}#deploy:not([hidden])+.speed{bottom:calc(max(5vh,env(safe-area-inset-bottom)) + 82px)}\n}\n@media(max-width:750px){\n#tools{top:19px;gap:7px;right:16px}#tools button{width:39px;height:39px}\n#options{flex-direction:column;gap:12px;margin-top:3vh}#options button{width:min(86vw,410px);display:grid;grid-template-columns:52px 1fr;align-items:center;text-align:left;padding:17px;column-gap:13px}\n#options svg{width:45px;height:45px;margin:0;grid-row:1/3}#options strong{font-size:23px;margin:0 0 4px}#options span{font-size:13px}#options em{display:none}\n.primary,.minor{min-height:50px;padding:0 18px;font-size:15px;gap:12px}\n\n.stats{top:19px;left:16px}.counter strong{font-size:26px}.counter svg{width:31px}\n\n.route{top:26px;width:32vw}#distance{font-size:10px}.rail{margin-top:7px}\n\n#speed{font-size:23px}\n}\n@media(max-height:550px){\n\n\n#options{flex-direction:row;gap:10px;margin-top:2vh}#options button{display:block;width:27vw;text-align:center;padding:13px 8px}#options svg{width:40px;height:40px;margin:10px auto}\n#options strong{font-size:22px}#options span{font-size:12px}#options em{display:none}\n.route{top:20px;width:30vw}.stats{top:16px}#tools{top:16px}\n#speed{font-size:21px}h2{font-size:31px}.layer{padding:18px}\n  #upgrade h2{margin:.25em 0}#flockHint,#stormHint{line-height:1.5;font-size:13px}\n  #finalCue{top:8vh}\n  #upgrade .tip{margin-top:2vh}#options button{padding:8px}\n}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}\n.stats{display:flex;gap:20px;align-items:center}\n#cover{display:flex;gap:6px;align-items:center;font-size:16px}\n#cover svg{width:18px;height:18px}\n\n@media(max-width:600px){\n  .metrics{font-size:12px}.metrics b{font-size:clamp(16px,5vw,21px)}.metrics div{padding:0 2vw}\n  #outcome{font-size:min(9vw,36px)}\n  #flockHint,#stormHint{font-size:13px}\n  #pending{font-size:12px;top:calc(100% + 3px)}\n  #finish .row{flex-wrap:wrap;gap:10px}\n  #retry:not([hidden])~.back{width:100%;opacity:.85;border:none}\n  #retry:not([hidden])~#again svg{display:none}\n  \n  .route{top:71px;width:42vw}\n  .stats{gap:11px}\n  .speed{bottom:3.3vh}\n}\n@media(max-width:460px){\n  #lesson:before{inset:-17px -40px}\n  #lesson:not([hidden])~#deploy:not([hidden])+.speed{visibility:hidden}\n}\n\n\n.stats,.speed{text-shadow:0 1px 3px #141416,0 1px 10px #141416bd}\n.stats:before,.speed:before{position:absolute;inset:-24px -54px;content:\"\";background:radial-gradient(ellipse,#0f0f1378,transparent 73%);z-index:-1}\n.stats,.speed{isolation:isolate}\n\n@media(min-width:920px){\n .route{left:var(--g);top:calc(max(24px,env(safe-area-inset-top)) + 73px);text-align:left;transform:none;color:var(--ivory);text-shadow:0 1px 3px #111,0 0 9px #111}\n .route:before{background:radial-gradient(ellipse,#1414197a,transparent 74%)}\n .route .rail{margin-top:8px;background:#ffffff56}\n .route .rail em,.route .rail i,.route .rail em:after{background:var(--ivory);box-shadow:0 1px 4px #111}\n .stats:not(:has(#pending:not([hidden])))~.route{margin-top:-19px}\n .route{transition:margin-top .19s ease}\n}\n:host{position:fixed;inset:0;outline:none;line-height:1.4;font-weight:400;text-align:left;touch-action:auto}\n#world{touch-action:none;outline:none}\n.layer{overscroll-behavior:contain;place-items:safe center;padding-block-end:var(--mode-clearance)}\n.mission{color:var(--gold);margin-bottom:12px}\n#tools{pointer-events:none}#tools button{pointer-events:auto}\n:focus-visible{outline:2px solid var(--gold)}\n@media(max-height:560px){.window p{font-size:13px;line-height:1.5}#tools{top:9px;right:10px}\n#tools button{width:36px;height:36px}.metrics{margin:3vh auto}\nh2{margin:0 0 2vh}.row{margin-top:2vh}.minor,.primary{min-height:42px}\n:is(#upgrade,#pause) .back{margin-top:0}}</style>\n<svg aria-hidden=\"true\" width=\"0\" height=\"0\" style=\"position:absolute\"><defs>\n<symbol id=\"raven\" viewBox=\"0 0 56 32\"><path fill=\"currentColor\" d=\"M0 3l14 1 10 5 4 6 4-6 11-6L56 1 44 8l7-1-13 7 5 1-11 5-4 10-4-10-12-4 6-1L5 8l9 1Z\"/></symbol>\n<symbol id=\"arrow\" viewBox=\"0 0 30 20\"><path d=\"M0 10h29M19 1l10 9-10 9\" stroke=\"currentColor\" stroke-width=\"1.6\" fill=\"none\"/></symbol>\n<symbol id=\"vol\" viewBox=\"0 0 24 24\"><path d=\"M3 9h4l6-5v16l-6-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/></symbol>\n</defs></svg>\n<div id=\"vignette\"></div><div id=\"hurt\"></div>\n<div id=\"world\" aria-label=\"在空中石塔之间带领鸦群飞行\"></div>\n<div id=\"tools\">\n<button id=\"sound\" title=\"声音 M\" aria-label=\"关闭声音\" aria-pressed=\"false\"><svg viewBox=\"0 0 24 24\"><use href=\"#vol\"/><path id=\"mute\" d=\"M2 2L22 22\" stroke=\"currentColor\" stroke-width=\"2\"/></svg></button>\n<button id=\"stop\" title=\"暂停 Esc\" aria-label=\"暂停\"><svg viewBox=\"0 0 24 24\"><path d=\"M8 5v14m8-14v14\" stroke=\"currentColor\" stroke-width=\"3\"/></svg></button>\n</div>\n<div id=\"hud\" hidden>\n<div class=\"stats\" id=\"stats\">\n  <div class=\"counter\" aria-label=\"同行同伴\"><svg id=\"flockIcon\"><use href=\"#raven\"/></svg><strong id=\"count\">0</strong><span> / <span id=\"goal\"></span></span></div>\n  <div id=\"cover\" aria-label=\"剩余掩护\" hidden><svg viewBox=\"0 0 24 24\"><path d=\"M12 2L21 6L20 16L12 22L4 16L3 6Z\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\"/></svg><span id=\"shields\"></span></div>\n  <div id=\"pending\" role=\"status\" hidden></div>\n</div>\n<div id=\"finalCue\" role=\"status\" hidden></div>\n<div id=\"lesson\" role=\"status\" hidden>\n  <svg class=\"mouse\" viewBox=\"0 0 28 40\" aria-hidden=\"true\">\n    <path d=\"M14 3A11 11 0 0 0 3 14v3h11Z\" class=\"leftKey\"/>\n    <path d=\"M14 2C7 2 2 7 2 14v12a12 12 0 0 0 24 0V14C26 7 21 2 14 2Zm0 0v16M2 18h24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"/>\n  </svg>\n  <svg class=\"tap\" viewBox=\"0 0 34 34\" aria-hidden=\"true\"><circle cx=\"17\" cy=\"17\" r=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"/><circle class=\"leftKey\" cx=\"17\" cy=\"17\" r=\"8\"/></svg>\n  <strong id=\"lessonText\"></strong>\n</div>\n<div class=\"route\" id=\"route\"><span id=\"distance\"></span><div class=\"rail\"><em id=\"progress\"></em><i></i><i></i></div></div>\n<button id=\"deploy\" class=\"maneuver\" aria-label=\"按住放飞鸦群，可同时滑动转向\" hidden><svg><use href=\"#raven\"/></svg>放飞</button>\n<div class=\"speed\" id=\"velocity\"><b id=\"speed\">72</b> <small>KM/H</small></div>\n<button id=\"fold\" class=\"maneuver\" aria-label=\"按住俯冲\"><svg viewBox=\"0 0 24 20\"><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" d=\"M2 2l10 7 10-7M2 10l10 7 10-7\"/></svg>俯冲</button>\n</div>\n<section id=\"upgrade\" class=\"layer\" hidden>\n<div class=\"window\">\n<div class=\"sup\" id=\"level\"></div><h2>选择一项能力</h2>\n<p id=\"flockHint\" hidden>前方有两只乌鸦同时坠落。<br>留意最先获救的同伴，它会帮你救另一只。</p>\n<p id=\"stormHint\" hidden>带至少 <span id=\"stormGoal\"></span> 只同伴穿过风暴。同行越多，拉升的时机越宽裕。<br>留意左侧最先获救的同伴。跟它俯冲，等它展翅再松手。</p>\n<div id=\"options\"></div>\n<div class=\"tip pc\">按 1、2、3 或点击选择</div>\n<button class=\"back\">返回网站</button>\n</div></section>\n<section class=\"layer\" id=\"pause\" hidden>\n<div class=\"window\"><div class=\"sup\">RAVENFALL</div><h2>暂停飞行</h2>\n<p class=\"mission\">带至少 <span id=\"homeGoal\"></span> 只同伴回家。</p>\n<p id=\"finalHelp\" hidden></p>\n<div id=\"routeHelp\">\n<p class=\"pc\">鼠标、WASD 或方向键转向<br>协救时先按住右键或 E 放飞，再按住左键或空格俯冲<br>松开俯冲键拉平，过障碍前松开放飞键召回<br>每救回 8 只获得一次掩护，最多保留一次</p>\n<p class=\"phone\">滑动转向，按住俯冲键向下追赶<br>协救时先按住放飞，再按住俯冲<br>赶在障碍前松开放飞键，召回同伴<br>每救回 8 只获得一次掩护，最多保留一次</p>\n</div>\n<div class=\"row\"><button class=\"primary\" id=\"resume\">继续飞行 <svg><use href=\"#arrow\"/></svg></button><button class=\"minor reset\">重新开始</button></div>\n<button class=\"back\">返回网站</button></div>\n</section>\n<section class=\"layer\" id=\"finish\" hidden>\n<div class=\"window\"><div class=\"sup\" id=\"endstage\"></div><h2 id=\"outcome\"></h2>\n<p id=\"recap\"></p><div class=\"metrics\"><div>共救回<b id=\"saved\"></b></div><div>其中协救<b id=\"assists\"></b></div><div>仍失散<b id=\"lost\"></b></div><div>同行同伴<b id=\"returned\"></b></div></div>\n<p id=\"diveStats\" hidden></p>\n<div id=\"record\"></div>\n<div class=\"row\"><button id=\"retry\" class=\"primary\" hidden>重试这一段</button><button id=\"again\" class=\"primary reset\">再飞一次 <svg><use href=\"#arrow\"/></svg></button><button class=\"minor back\">返回网站</button></div>\n</div></section>";
const $=id=>ui.getElementById(id);
const text=(id,value)=>{const el=$(id),next=String(value);if(el.textContent!==next)el.textContent=next;};
const canvas=$('world'),keys=new Set();
const control={x:0,y:0,fold:false,deploy:false};
for(const id of ['homeGoal','goal','stormGoal'])text(id,RESCUE_GOAL);
ui.querySelectorAll('.rail i').forEach((el,i)=>el.style.left=(100*RESTS[i]/ROUTE_LENGTH)+'%');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let mode='idle',flight,p,enabled=false,drag=null,clock=0;
let mouseId=null,buttons=0,foldId=null,deployId=null;
const canDeploy=()=>!p.finale&&p.phase>=1&&p.bond&&p.count>1&&p.next<p.events.length;
const active=()=>!p.finale||['glide','follow','dive'].includes(p.finale.stage);
let rehold=false,rearm=false;
let sinceRescue=Infinity,missedUntil=0;
let catchSpeed=1;
function routePace(t){
  if(catchSpeed===1||t>=.4)return rescuePace(t,reduced);
  return mix(catchSpeed,reduced?.65:.25,smooth(t,0,.12));
}
function neutral(){
  mouseId=foldId=deployId=drag=null;buttons=0;keys.clear();
  control.fold=control.deploy=false;
  $('fold').classList.remove('held');
  $('deploy').classList.remove('held');
}
function show(m){
  mode=m;host.dataset.mode=m;
  for(const layer of ['upgrade','finish','pause'])$(layer).hidden=layer!==m;
  $('hud').hidden=m!=='play';neutral();
  if(m==='play')hud();
  if(!host.hidden)host.focus({preventScroll:true});
  requestFrame();
  sound.mix(0,0,false);
}
function takeOff(arrival=null){
  rehold=rearm=false;
  control.x=p.finale?0:p.x;control.y=p.finale?0:p.y;
  clock=p.time;sinceRescue=Infinity;missedUntil=0;
  view.reset();
  if(arrival)view.arrive(p,arrival.leader,arrival.guide,arrival.clock);
  show('play');
  sound.enable(enabled);
  if(!arrival)sound.cue('start');
  view.draw(p,p.time,0);
}
function start(arrival=null){
  // The introductory flight already covered the greeting. Recreate that exact
  // part of the tutorial without triggering a second call or moving the skyline.
  let entering=true;
  flight=createFlight((...args)=>{if(!entering)dispatch(...args);},Math.floor(Math.random()*4294967296),createOpening(),createCoach);
  p=flight.state;
  if(arrival){
    const neutralInput={x:0,y:0,fold:false,deploy:false};
    // The greeting happens at 5.62 s in the transition and at 2.12 s on the route.
    const elapsed=arrival.elapsed-5.62+2.12;
    const steps=Math.ceil(elapsed*90);
    for(let k=0;k<steps;k++)flight.step(elapsed/steps,neutralInput);
    p.runIn=arrival.clock*20-p.m;
  }
  entering=false;
  takeOff(arrival);
}
function begin(arrival){
  host.hidden=false;
  view.scene.visible=true;
  enabled=soundSwitch.getAttribute('aria-pressed')==='true';
  syncSound();
  start(arrival);
}
function stop(){
  neutral();mode='idle';host.hidden=true;delete host.dataset.mode;
  sound.mix(0,0,false);sound.enable(false);
}
function retry(){
  if(mode!=='finish'||$('retry').hidden)return;
  flight.retry();takeOff();
}
function pause(){
  if(mode==='play'){
    rehold=(p.finale?.stage==='dive'||p.lesson?.stage==='release');
    rearm=!!p.coach&&!!p.pending&&p.deployed;
    $('routeHelp').hidden=!!(p.finale||p.lesson||rearm);
    $('finalHelp').hidden=!$('routeHelp').hidden;
    text('finalHelp',rearm?'继续后重新按住放飞，松开就能召回同伴。':p.lesson?(rehold?'继续后重新按住俯冲，再松开展翅。':'追上坠落的同伴后，松开展翅。'):
      rehold?'继续后重新按住俯冲，听到短鸣时松手。':'跟着最早获救的同伴俯冲，等它展翅鸣叫时松手。');
    show('pause');
  }else if(mode==='pause')show('play');
}
function toggle(){
  soundSwitch.click();
  enabled=soundSwitch.getAttribute('aria-pressed')==='true';
  sound.enable(enabled);syncSound();
}
function syncSound(){
  $('sound').setAttribute('aria-pressed',String(enabled));$('sound').setAttribute('aria-label',enabled?'关闭声音':'开启声音');
}
$('sound').onclick=toggle;$('stop').onclick=pause;$('resume').onclick=pause;
$('retry').onclick=retry;
ui.querySelectorAll('.reset').forEach(b=>b.onclick=()=>start());
ui.querySelectorAll('.back').forEach(b=>b.onclick=exit);
const signs={
  call:'M8 32Q16 19 25 32M39 32Q48 19 56 32M16 38Q32 20 48 38M32 24v22M28 42l4 6 4-6',
  kin:'M3 20q11-1 15 8 5-9 15-8M31 33q11-1 15 8 5-9 15-8M7 41q10-1 13 7 5-8 14-7',
  ward:'M32 3L55 15 51 41 32 60 13 41 9 15ZM32 14L44 21 42 37 32 46 22 37 20 21ZM32 22v16',
  slip:'M3 32h25q16 0 16-10C44 8 28 13 31 22M15 38h30q13 0 13-9 0-8-8-8M7 44h22c16 0 12 15 1 11',
  gleam:'M32 2Q34 29 60 32 34 35 32 62 29 35 4 32 29 29 32 2ZM11 10l10 11M43 43l10 11M11 54l10-11M43 21l10-11'
};
function choose(i){if(mode==='upgrade')flight.choose(i);}
function upgrade(choices){
  show('upgrade');text('level',p.phase===1?'01   /   高塔之间':'02   /   风暴将至');
  $('flockHint').hidden=p.phase!==1;
  $('stormHint').hidden=p.phase!==2;
  $('options').replaceChildren();
  choices.forEach(([type,name,desc],i)=>{
    const el=document.createElement('button');
    el.innerHTML='<em>0'+(i+1)+'</em><svg viewBox="0 0 64 64" aria-hidden="true"><path d="'+signs[type]+'"/></svg><strong>'+name+'</strong><span>'+desc+'</span>';
    el.onclick=()=>choose(i);
    $('options').appendChild(el);
  });
}
function finish(result){
  show('finish');
  const n=Math.max(0,p.count-1),win=result==='win',miss=result==='missDive';
  const results={
    sync:['一同冲出风暴','你和最先获救的同伴同时展开了翅膀。'],
    assist:['它们托起了你','鸦群多振了一次翅，带你越过风暴。'],
    early:['松手太早了','再多俯冲一会儿，等前方的同伴展翅鸣叫。'],
    late:['错过了拉升','听到第一声短鸣时，松手和鸦群一起展翅。'],
    short:['还差 '+(p.goal-n)+' 只同伴','先放飞同伴去救另一侧，再俯冲，过障碍前松开召回。'],
    lose:['鸦群失散了','在 '+Math.floor(p.m)+' 米处失去队伍。每救回 8 只可抵挡一次碰撞。']
  };
  const [title,recap]=results[p.finale?.outcome||result];
  text('endstage',win?'RAVENFALL   /   归途':miss?'RAVENFALL   /   坠神':'RAVENFALL   /   飞行结束');
  text('outcome',title);
  text('recap',recap);
  $('diveStats').hidden=!p.finale;
  if(p.finale)text('diveStats','俯冲极速 '+Math.round(p.finale.peak*3.6)+' km/h　拉升 '+Math.round(p.finale.ascent)+' 米');
  text('saved',p.saved+' 只');text('assists',p.assists+' 只');
  text('lost',p.saved-n+' 只');text('returned',n+' / '+p.goal);
  $('retry').hidden=win||!p.retryAt;
  text('retry',p.retryAt===p.length?'重试破云':p.retryAt===RESTS[1]?'重试风暴':'重试协救');
  $('again').className=($('retry').hidden?'primary':'minor')+' reset';
  let best=n;
  try{best=Math.max(Number(localStorage.getItem('ravenfall-best-flock-9'))||0,n);localStorage.setItem('ravenfall-best-flock-9',String(best));}catch{}
  text('record','最多同行 '+best+' 只');
}
function dispatch(event,data={}){
  if(event!=='missDive'){
    const cue={block:'graze',short:'lose',diveFailed:'missDive'}[event]||event;
    sound.cue(cue,data.n);
  }
  switch(event){
    case 'finale':
      control.x=control.y=0;
      control.deploy=false;
      sinceRescue=Infinity;
      break;
    case 'leftBehind':missedUntil=p.time+1.15;break;
    case 'graze':case 'pass':
      if(p.coach){control.x=p.x;control.y=p.y;}
      break;
    case 'rescue':case 'bank':
      if(event==='rescue'){
        sinceRescue=0;
        catchSpeed=data.e.opening?p.lesson.pace:1;
        if(data.e.opening){
          control.x=p.x;control.y=p.y;
        }
        view.reunite(p,data.e,data.n);
      }
      $('count').parentElement.animate([
        {color:'#ffca64',textShadow:'0 0 16px #ffaf3f,0 1px 5px #172935',offset:0},
        {color:'#ffda82',offset:.58},
        {color:'var(--ivory)'}
      ],{duration:1450});
      if(!reduced)$('count').animate([{transform:'scale(1)'},{transform:'scale(1.4)',offset:.21},
        {transform:'scale(1)'}],{duration:560,easing:'ease-out'});
      break;
    case 'hit':
      view.burst(p,event);
      $('hurt').animate([{opacity:1},{opacity:0}],{duration:470});break;
    case 'flockShield':case 'block':view.burst(p,event);break;
    case 'upgrade':upgrade(data.options);break;
    case 'choose':show('play');break;
    case 'win':case 'lose':case 'short':case 'missDive':finish(event);break;
  }
}
function hud(){
  const ending=!!p.finale;
  const opening=!!p.lesson||p.next===1&&p.events[0].opening&&sinceRescue<1.25;
  $('stats').hidden=$('route').hidden=ending||opening;
  $('velocity').hidden=opening||ending&&p.finale.cleared;
  text('speed',Math.round((p.finale||p).speed*3.6));
  $('fold').hidden=opening||!active();
  $('deploy').hidden=!active()||!canDeploy();
  showFlightPrompts(ui,p,p.time<missedUntil?'未能召回':'',rehold,rearm,
    keys.has('KeyE')||keys.has('Space')&&!(buttons&2),keys.has('Space'));
  if(p.finale)return;
  $('flockIcon').style.color=p.fan>.5?'var(--gold)':'';
  text('count',p.count-1);
  const shields=p.guard+p.shields;
  $('cover').hidden=!shields;
  text('shields',shields);
  text('distance',Math.floor(p.m)+' / '+p.length+' M');
  $('progress').style.width=(100*p.m/p.length)+'%';
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function steer(e){
  if(!drag)drag={id:e.pointerId,x:e.clientX,y:e.clientY,x0:control.x,y0:control.y};
}
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play'||!active()||(e.button!==0&&e.button!==2))return;
  canvas.setPointerCapture(e.pointerId);
  if(e.pointerType==='touch'){
    steer(e);
    if((p.finale||p.lesson)&&foldId===null)foldId=e.pointerId;
  }
  else{mouseId=e.pointerId;buttons=e.buttons;}
});
// Chording left and right produces only one pointerdown and one final pointerup.
function chord(e){if(mouseId!==null)buttons=e.buttons;}
addEventListener('mousedown',chord);addEventListener('mouseup',chord);
function move(e){
  if(mode!=='play'||!active())return;
  if(e.pointerType==='touch'){
    if(!drag||drag.id!==e.pointerId)return;
    control.x=clamp(drag.x0+(e.clientX-drag.x)*23/innerWidth,-8,8);
    control.y=clamp(drag.y0-(e.clientY-drag.y)*16/innerHeight,-4.5,4.5);
  }else{
    if(mouseId===e.pointerId)buttons=e.buttons;
    control.x=clamp((e.clientX/innerWidth-.5)*19,-8,8);
    control.y=clamp((.5-e.clientY/innerHeight)*11,-4.5,4.5);
  }
}
canvas.addEventListener('pointermove',move);
$('fold').addEventListener('pointerdown',e=>{
  if(mode!=='play'||!active()||foldId!==null)return;
  $('fold').setPointerCapture(e.pointerId);foldId=e.pointerId;$('fold').classList.add('held');
});
$('deploy').addEventListener('pointerdown',e=>{
  if(mode!=='play'||!active()||!canDeploy()||deployId!==null)return;
  $('deploy').setPointerCapture(e.pointerId);deployId=e.pointerId;$('deploy').classList.add('held');
  // The left thumb can still steer while holding the flock out.
  if(e.pointerType==='touch')steer(e);
});
$('deploy').addEventListener('pointermove',move);
function up(e){
  if((e.type==='pointercancel'||e.type==='lostpointercapture')&&mode==='play'&&p.coach&&p.pending&&p.deployed&&
    (deployId===e.pointerId||mouseId===e.pointerId&&buttons&2)){
    pause();return;
  }
  if((e.type==='pointercancel'||e.type==='lostpointercapture')&&mode==='play'&&(p.finale?.stage==='dive'||p.lesson?.stage==='release')&&
    (mouseId===e.pointerId||foldId===e.pointerId)){
    pause();return;
  }
  if(drag?.id===e.pointerId)drag=null;
  if(mouseId===e.pointerId){mouseId=null;buttons=0;}
  if(foldId===e.pointerId){foldId=null;$('fold').classList.remove('held');}
  if(deployId===e.pointerId){deployId=null;$('deploy').classList.remove('held');}
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])addEventListener(event,up);
addEventListener('blur',()=>{if(mode==='play')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause();});
host.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{
  if(mode==='idle'||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Escape'&&mode==='finish'){if(!e.repeat)exit();return;}
  if(e.key==='Escape'&&mode==='upgrade'){if(!e.repeat)$('upgrade').querySelector('.back').focus();return;}
  if((e.code==='Space'||e.code==='Enter')&&(ui.activeElement?.tagName==='BUTTON'||document.activeElement?.tagName==='BUTTON'))return;
  if(e.key==='Escape'||e.code==='KeyP'){if(!e.repeat)pause();return;}
  if(e.code==='KeyM'){if(!e.repeat)toggle();return;}
  if(e.code==='Enter'&&!e.repeat){
    if(mode==='finish'&&!$('retry').hidden)retry();
    else if(mode==='finish')start();else if(mode==='pause')pause();return;
  }
  if(mode==='upgrade'&&/^[123]$/.test(e.key)&&!e.repeat){choose(+e.key-1);return;}
  if(mode!=='play')return;
  if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
  if(!e.repeat)keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
const pressed=(a,b)=>Number(keys.has(a)||keys.has(b));
function draw(dt){
  if(mode!=='play'){view.paint();return;}
  {
    const dx=pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft'),dy=pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown');
    control.fold=active()&&(!!(buttons&1)||foldId!==null||keys.has('Space'));
    if(rehold&&!control.fold){
      view.paint();return;
    }
    rehold=false;
    control.deploy=active()&&canDeploy()&&(!!(buttons&2)||deployId!==null||keys.has('KeyE'));
    if(rearm&&!control.deploy){view.paint();return;}
    rearm=false;
    // Sample each substep so a catch partway through a frame starts the ramp immediately.
    const steps=Math.ceil(dt*90),wall=dt/steps;
    for(let i=0;i<steps&&mode==='play';i++){
      const speed=p.lesson?openingPace(p.lesson,wall,control.fold,reduced)
        :p.finale?flightPace(p.finale,reduced):routePace(sinceRescue+wall*.5)*(p.coach?coachPace(p.coach,wall,reduced):1);
      const step=wall*speed;
      sinceRescue+=wall;
      if(dx&&active())control.x=clamp(control.x+dx*11*step,-8,8);
      if(dy&&active())control.y=clamp(control.y+dy*9*step,-4.5,4.5);
      flight.step(step,control);
    }
    const elapsed=p.time-clock;
    clock=p.time;
    if(mode==='play'){
      const f=p.finale;
      const pace=p.lesson?p.lesson.pace:f?flightPace(f,reduced):routePace(sinceRescue)*(p.coach?.pace??1);
      hud();
      if(f){
        const climbing=clamp(-f.down/150,0,1);
        const wind=f.stage==='rise'?.68+.32*climbing:1;
        sound.mix(clamp((f.speed-20)/72,0,1)*pace*wind,f.storm,true,Math.max(f.tuck,climbing)*pace);
      }else sound.mix(p.rush*pace,p.storm,true,p.pitch/.77*pace);
      view.draw(p,clock,elapsed,pace);
    }
  }
}
return {begin,stop,draw,playing:()=>mode==='play'};
}
