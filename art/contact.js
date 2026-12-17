(() => {
  'use strict';
  const root = document.documentElement, section = document.getElementById('contact');
  const scene = section?.querySelector('[data-contact-desktop]');
  if (!scene) return;
  const desktop = matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const title = scene.querySelector('.contact-display');
  const stage = scene.querySelector('.contact-stage');
  const reveals = [...scene.querySelectorAll('[data-contact-reveal]')];
  const lines = [...scene.querySelectorAll('[data-contact-line]')];
  const topLink = document.querySelector('.site-footer .top-link');
  const contactLink = document.querySelector('.mast a[href="#contact"]');
  const pause = document.querySelector('.type-motion-control input');
  lines[1].style.setProperty('--contact-delay','100ms');
  const clamp = (n,a,b)=>Math.max(a,Math.min(b,n));
  const mix = (x,y,k)=>x+(y-x)*k;
  let af=0, travel=0, active=false;
  const allowsMotion = () => active && !reduce.matches && root.dataset.motion!=='off' && !pause?.checked;
  function fit() {
    if (!active) return;
    const cap = Math.max(72,Math.min(innerHeight*.304,385));
    title.style.setProperty('--contact-fs',cap+'px');
    const widest = Math.max(...lines.map(e=>e.firstElementChild.offsetWidth));
    const goal = stage.clientWidth*(7.4/12) - 4;
    if (widest>0) title.style.setProperty('--contact-fs',Math.max(45,Math.floor(Math.min(cap,cap*goal/widest)))+'px');
  }
  function queue() {if(active&&!af) af=requestAnimationFrame(paint);}
  function paint() {
    af=0;
    if(!active)return;
    const h=innerHeight, rect=section.getBoundingClientRect();
    const moving=allowsMotion();
    scene.toggleAttribute('data-contact-motion',moving);
    if(!moving){
      for(const n of [...lines,...reveals])n.classList.add('contact-on');
      scene.style.setProperty('--contact-shade','0');
      return;
    }
    for (const n of lines) {
      const r=n.getBoundingClientRect();
      if(r.top<h*.92&&r.bottom>0)n.classList.add('contact-on');
    }
    for (const n of reveals) {
      const r=n.getBoundingClientRect();
      n.classList.toggle('contact-on',r.top<h*.98&&r.bottom>0);
    }
    const enter=clamp(rect.top/h,0,1);
    scene.style.setProperty('--contact-shade',(enter*enter).toFixed(3));
  }
  function sync() {
    active=desktop.matches;
    root.toggleAttribute('data-contact-live',active);
    scene.hidden=!active;
    section.setAttribute('aria-labelledby',active?'contact-desktop-heading':'contact-heading');
    if(active){fit();queue();}
    else if(af){cancelAnimationFrame(af);af=0;}
  }
  function halt(){if(travel)cancelAnimationFrame(travel);travel=0;}
  function navigate(event,y,duration){
    if(!active || event.defaultPrevented || event.button!==0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const hash = event.currentTarget.hash;
    try { if (location.hash !== hash) history.pushState(null, '', hash); }
    catch { return; }
    event.preventDefault();
    halt();
    const from=scrollY;
    const end=clamp(y,0,Math.max(0,root.scrollHeight-innerHeight));
    if(!allowsMotion()||Math.abs(from-end)<2){scrollTo({top:end,behavior:'instant'});return;}
    const start=performance.now();
    let lastScroll = from;
    function frame(t){
      if (Math.abs(scrollY-lastScroll)>1) { travel=0; return; }
      const q=clamp((t-start)/duration,0,1);
      const e=q<.5?4*q*q*q:1-((-2*q+2)**3)/2;
      const next=mix(from,end,e);
      const done=Math.abs(end-next)<1;
      scrollTo({top:done?end:next,behavior:'instant'});
      lastScroll=scrollY;
      travel=done?0:requestAnimationFrame(frame);
    }
    travel=requestAnimationFrame(frame);
  }
  topLink?.addEventListener('click',ev=>navigate(ev,0,2600));
  contactLink?.addEventListener('click',ev=>navigate(ev,scrollY+section.getBoundingClientRect().top,1420));
  ['wheel','pointerdown','keydown','hashchange','pagehide'].forEach(e=>addEventListener(e,halt,{passive:true}));
  addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',()=>{sync();},{passive:true});
  addEventListener('pageshow',sync);
  document.addEventListener('visibilitychange',queue);
  pause?.addEventListener('change',queue);
  document.fonts?.ready.then(fit);
  desktop.addEventListener('change',sync);
  reduce.addEventListener('change',queue);
  sync();
})();
