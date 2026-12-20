(() => {
  'use strict';
  const root = document.documentElement;
  const main = document.querySelector('main');
  const lab = document.getElementById('lab'), contact = document.getElementById('contact');
  const work = document.getElementById('work');
  if (!main || !lab || !contact || !work) return;

  const mode = matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const backdrop = document.createElement('div');
  backdrop.id = 'portfolio-scroll-sky';
  backdrop.setAttribute('aria-hidden','true');
  const atmosphere = document.createElement('div');
  atmosphere.className = 'lab-atmosphere';
  backdrop.append(atmosphere);
  main.prepend(backdrop);
  root.setAttribute('data-scroll-sky-ready','');
  const tones = {
    paper:[[239,238,232],[239,238,232]],
    dusk:[[91,107,130],[155,165,176]],
    night:[[14,23,36],[23,37,54]],
    dawn:[[147,162,178],[218,208,191]]
  };
  const clamp = (n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
  const ease = t=>t*t*(3-2*t);
  const step = (start,end,n)=>ease(clamp((n-start)/(end-start)));
  const interpolate = (x,y,k)=>x.map((v,i)=>v+(y[i]-v)*k);
  const colors = (from,to,k)=>from.map((rgb,i)=>interpolate(rgb,to[i],k));
  const rgb = vals=>'rgb('+vals.map(Math.round).join(',')+')';
  const chase = (li,hi,n)=>n<.5?colors(tones.paper,li,n*2):colors(li,hi,(n-.5)*2);
  const tone = (blend,at)=>{
    const p=interpolate(blend[0],blend[1],clamp(at));
    const l=p.map(v=>{const s=v/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;});
    return l[0]*.2126+l[1]*.7152+l[2]*.0722>.195
      ? ['#1b1c19','#383a36'] : ['#f4f2ed','#d9d9e4'];
  };
  const save = new Map();
  function write(el,k,v) {
    if(!save.has(el))save.set(el,{});
    const cache=save.get(el);
    if(cache[k]!==v){el.style.setProperty(k,v);cache[k]=v;}
  }
  function clear() {
    root.removeAttribute('data-scroll-sky');
    delete lab.dataset.copyFading;
    for(const [el,props] of save) for(const key of Object.keys(props)) el.style.removeProperty(key);
    save.clear();
  }
  function paint() {
    pending=0;
    if(!mode.matches||root.classList.contains('dark')||root.dataset.motion==='off') {
      if(root.hasAttribute('data-scroll-sky'))clear();
      return;
    }
    const h=innerHeight||1, a=lab.getBoundingClientRect(), c=contact.getBoundingClientRect();
    // Start the paper layer before the lab can peek through at the viewport edge.
    // The dusk curve itself must still start at .95h.
    if(a.top>h*1.035){if(root.hasAttribute('data-scroll-sky'))clear();return;}
    const enter = step(.95,-.05,a.top/h);
    // This portfolio has no extra Awards chapter. Reserve a dark hold without adding scroll length.
    const returnStart = clamp((c.top-a.top)/h-.24,.35,.92);
    const returnProgress = step(returnStart,.18,c.top/h);
    const amount=enter*(1-returnProgress);
    const blend=colors(chase(tones.dusk,tones.night,enter),chase(tones.dawn,tones.night,1-returnProgress),returnProgress);
    write(backdrop,'--sky-top',rgb(blend[0]));
    write(backdrop,'--sky-bottom',rgb(blend[1]));
    const skyReveal=step(.69,.0,a.top/h)*(1-step(.86,.29,c.top/h));
    const labScroll=clamp(-a.top/Math.max(1,a.height-h));
    const copy=step(.51,.06,a.top/h)*(1-step(.80,.24,c.top/h));
    lab.toggleAttribute('data-copy-fading',copy<.24);
    write(backdrop,'--lab-atmosphere',skyReveal.toFixed(3));
    write(backdrop,'--lab-drift',((.5-labScroll)*3.6).toFixed(2)+'%');
    write(backdrop,'--sky-grid-alpha',(1-.93*skyReveal).toFixed(3));
    write(lab,'--lab-copy-alpha',copy.toFixed(3));
    write(lab,'--lab-copy-rise',((1-copy)*12).toFixed(2)+'px');
    const opacity=(.073-(.073-.052)*amount).toFixed(3);
    write(backdrop,'--sky-grid',amount>.58?'rgba(215,218,255,'+opacity+')':'rgba(48,50,41,'+opacity+')');
    for (const [el,label,position] of [[work,'work',.66],[lab,'lab',a.top/h+.36],[contact,'contact',c.top/h+.46]]) {
      const [ink,muted]=tone(blend,position);
      write(el,'--sky-'+label+'-ink',ink);
      write(el,'--sky-'+label+'-muted',muted);
    }
    if(!root.hasAttribute('data-scroll-sky')) root.setAttribute('data-scroll-sky','');
  }
  let pending=0;
  function queue(){if(!pending)pending=requestAnimationFrame(paint);}
  addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',queue,{passive:true});
  addEventListener('pageshow',queue,{passive:true});
  addEventListener('hashchange',queue,{passive:true});
  document.addEventListener('lx:opening-end',queue);
  mode.addEventListener('change',queue);
  new MutationObserver(queue).observe(root,{attributes:true,attributeFilter:['class','data-motion']});
  if('ResizeObserver' in window)new ResizeObserver(queue).observe(main);
  paint();
})();
