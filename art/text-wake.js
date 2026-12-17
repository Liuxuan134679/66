(() => {
  'use strict';

  const desktop = matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const root = document.documentElement;
  const pause = document.querySelector('.type-motion-control input');
  const scene = document.querySelector('#contact [data-contact-desktop]');
  if (!scene) return;
  const targets = [...scene.querySelectorAll('[data-contact-line]')];
  if (!targets.length) return;

  // Pointer impulses disperse into a coarse displacement field. The two
  // renderers use the same field and leave the document flow untouched.
  const CELL = 8, LIFE = 1050, PAD = 56, MAX_SHIFT = 44, BYTE_SCALE = 2.75, LIMIT = 240;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const stamps = [];
  const cache = new Map();
  const hidden = new Set();
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity:'grapheme' }) : null;
  let w = 0, h = 0, dpr = 1, cols = 0, rows = 0;
  let fieldX, fieldY, weights, coverage, encoded, canvas, renderer, prev, velocity = 0, frame = 0, isPressed = false;

  function allowed() {
    return desktop.matches && !pause?.checked && !root.dataset.entry && root.dataset.motion!=='off' && !isPressed &&
      !document.hidden && !document.querySelector('dialog[open]') &&
      (window.getSelection()?.type !== 'Range');
  }

  function measure() {
    const W = root.clientWidth, H = root.clientHeight, D = Math.min(1.5, devicePixelRatio || 1);
    if (w === W && h === H && dpr === D) return;
    w = W; h = H; dpr = D;
    cols = Math.ceil(w / CELL) + 1; rows = Math.ceil(h / CELL) + 1;
    fieldX = new Float32Array(cols * rows);
    fieldY = new Float32Array(cols * rows);
    weights = new Float32Array(cols * rows);
    coverage = new Float32Array(cols * rows);
    encoded = new Uint8Array(cols * rows * 4);
    if (canvas) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    invalidate();
  }

  function invalidate() {
    for (const img of cache.values()) renderer?.drop?.(img);
    cache.clear();
  }
  function restore() {
    for (const node of hidden) node.classList.remove('text-wake-source');
    hidden.clear();
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    prev = null;
    velocity = 0;
    stamps.length = 0;
    if (canvas) canvas.hidden = true;
    restore();
  }

  // Replay recent mouse direction, not a permanent :hover target. Short,
  // softer impulses spread with age; overlapping wakes blend, not stack.
  function updateField(now) {
    fieldX.fill(0); fieldY.fill(0); weights.fill(0); coverage.fill(0);
    while (stamps.length && now - stamps[0].t > LIFE) stamps.shift();
    for (const p of stamps) {
      const age = clamp((now - p.t) / LIFE, 0, 1);
      const fade = Math.exp(-3.1 * age) * (1 - clamp((age - .7) / .3, 0, 1));
      const r = p.r + age * (5 + p.r * .24);
      const x = p.x + p.dx * age * 0.33, y = p.y + p.dy * age * 0.33;
      for (let j = Math.max(0, Math.floor((y-r)/CELL)); j <= Math.min(rows-1, Math.ceil((y+r)/CELL)); j++) {
        for (let i = Math.max(0, Math.floor((x-r)/CELL)); i <= Math.min(cols-1, Math.ceil((x+r)/CELL)); i++) {
          const a = (i * CELL - x) / r, b = (j * CELL - y) / r;
          const dist = a*a + b*b;
          if (dist >= 1) continue;
          const k = (1-dist) ** 2 * fade, id = j*cols+i;
          const curl = (0.15 + age * 0.25) * p.force;
          fieldX[id] += (p.dx - b * curl) * k;
          fieldY[id] += (p.dy + a * curl) * k;
          weights[id] += k;
          coverage[id] = Math.max(coverage[id], k);
        }
      }
    }
    for (let i = 0; i < weights.length; i++) {
      // Average direction, but use the strongest local envelope for amplitude.
      // Higher mouse polling must not multiply the drag or keep it at full power.
      const gain = weights[i] ? coverage[i] / weights[i] : 0;
      fieldX[i] = clamp(fieldX[i]*gain, -MAX_SHIFT, MAX_SHIFT);
      fieldY[i] = clamp(fieldY[i]*gain, -MAX_SHIFT, MAX_SHIFT);
      encoded[i*4] = Math.round(128 + fieldX[i]*BYTE_SCALE);
      encoded[i*4+1] = Math.round(128 + fieldY[i]*BYTE_SCALE);
      encoded[i*4+3] = 255;
    }
  }

  function glyphs(node, box) {
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const marks = [];
    for (let text = walk.nextNode(); text; text = walk.nextNode()) {
      if (!text.data.trim()) continue;
      const style = getComputedStyle(text.parentElement);
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      let at = 0;
      const chars = segmenter ? Array.from(segmenter.segment(text.data), x => x.segment) : Array.from(text.data);
      for (const ch of chars) {
        range.setStart(text, at);
        range.setEnd(text, at += ch.length);
        const rect = range.getBoundingClientRect();
        if (!ch.trim() || !rect.width || !rect.height) continue;
        marks.push({text:ch, font, color:style.color, size:parseFloat(style.fontSize),
          x:rect.left-box.left, y:rect.top-box.top, w:rect.width, h:rect.height});
      }
    }
    return marks;
  }

  function picture(node, box, style) {
    const key = [box.width.toFixed(1), box.height.toFixed(1), style.font, style.letterSpacing, style.color].join('/');
    const old = cache.get(node);
    if (old?.key === key) return old;
    const marks = glyphs(node, box);
    if (!marks.length) return null;
    const left = Math.floor(Math.min(...marks.map(m => m.x))) - PAD;
    const top = Math.floor(Math.min(...marks.map(m => m.y))) - PAD;
    const right = Math.ceil(Math.max(...marks.map(m => m.x+m.w))) + PAD;
    const bottom = Math.ceil(Math.max(...marks.map(m => m.y+m.h))) + PAD;
    const src = document.createElement('canvas');
    src.width = Math.ceil((right-left)*dpr);
    src.height = Math.ceil((bottom-top)*dpr);
    const ctx = src.getContext('2d', {willReadFrequently: renderer?.name === '2d'});
    if (!ctx) return null;
    ctx.scale(dpr, dpr);
    ctx.textBaseline = 'alphabetic';
    const metrics = new Map();
    for (const m of marks) {
      ctx.font = m.font;
      ctx.fillStyle = m.color;
      if (!metrics.has(m.font)) metrics.set(m.font, ctx.measureText('国Hg'));
      const g = metrics.get(m.font);
      const asc = g.fontBoundingBoxAscent || m.size*.8;
      const desc = g.fontBoundingBoxDescent || m.size*.2;
      ctx.fillText(m.text, m.x-left, m.y-top+(m.h-asc-desc)/2+asc);
    }
    const img = {key, src, ctx, left, top, width:src.width/dpr, height:src.height/dpr,
      tint: new Uint8ClampedArray(3)};
    // Used only for reconstructing pixels in the software fallback.
    ctx.fillStyle = style.color;
    const rgb = ctx.fillStyle.match(/[\d.]+/g);
    if (ctx.fillStyle[0] === '#') {
      const hex = ctx.fillStyle.slice(1);
      img.tint.set([0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)));
    } else if (rgb) img.tint.set(rgb.slice(0,3).map(Number));
    if (old) renderer?.drop?.(old);
    cache.set(node, img);
    return img;
  }

  function createLayer() {
    const layer = document.createElement('canvas');
    layer.className = 'text-wake-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.width = Math.round(w*dpr);
    layer.height = Math.round(h*dpr);
    layer.hidden = true;
    return layer;
  }

  function createGPU(layer) {
    const gl = layer.getContext('webgl', {alpha:true, antialias:false, premultipliedAlpha:true,
      depth:false, stencil:false, preserveDrawingBuffer:false});
    if (!gl) return null;
    const shader = (type, code) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, code); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    const v = shader(gl.VERTEX_SHADER, `
      attribute vec2 point;
      uniform vec2 view;
      uniform mediump vec4 box;
      varying mediump vec2 uv;
      varying mediump vec2 px;
      void main(){
        uv=point;px=box.xy+point*box.zw;
        gl_Position=vec4(px.x/view.x*2.0-1.0,1.0-px.y/view.y*2.0,0.0,1.0);
      }`);
    const f = shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform sampler2D textMap;
      uniform sampler2D wakeMap;
      uniform vec2 grid;
      uniform mediump vec4 box;
      uniform float fade;
      varying mediump vec2 uv;
      varying mediump vec2 px;
      void main(){
        vec2 offset=(texture2D(wakeMap,(px/${CELL.toFixed(1)}+0.5)/grid).rg*255.0-128.0)/${BYTE_SCALE.toFixed(2)};
        vec4 clean=texture2D(textMap,uv);
        float strength=smoothstep(0.8,14.0,length(offset));
        vec2 stepUV=offset/box.zw;
        vec4 smear=vec4(0.0);
        for(int i=0;i<12;i++){
          smear+=texture2D(textMap,uv-stepUV*(float(i)/11.0));
        }
        smear/=12.0;
        vec4 ink=mix(clean,smear,strength*0.84);
        float coral=max(0.0,texture2D(textMap,uv-stepUV*1.12).a-ink.a)*strength*0.23;
        float cyan=max(0.0,texture2D(textMap,uv+stepUV*0.26).a-ink.a)*strength*0.19;
        ink.rgb+=vec3(0.99,0.20,0.43)*coral+vec3(0.0,0.74,0.96)*cyan;
        ink.a=min(1.0,ink.a+coral+cyan);
        gl_FragColor=ink*fade;
      }`);
    const program = gl.createProgram();
    gl.attachShader(program,v); gl.attachShader(program,f); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.deleteShader(v); gl.deleteShader(f); gl.useProgram(program);
    const uni = Object.fromEntries(['view','box','grid','textMap','wakeMap','fade'].map(k=>[k,gl.getUniformLocation(program,k)]));
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,0,1,1,0,1,1]),gl.STATIC_DRAW);
    const at=gl.getAttribLocation(program,'point');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);
    const texture = () => {
      const t=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,t);
      for (const key of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
      for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      return t;
    };
    const flow=texture();
    let fieldSize=0;
    gl.uniform1i(uni.textMap,0); gl.uniform1i(uni.wakeMap,1);
    gl.clearColor(0,0,0,0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    layer.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      if (layer !== canvas) return;
      stop(); invalidate(); layer.remove();
      canvas=createLayer(); renderer=createSoftware(canvas);
      canvas.dataset.textWake=renderer?.name || 'unavailable';
      document.body.append(canvas);
    });
    return {
      name:'webgl',
      begin(){
        gl.viewport(0,0,layer.width,layer.height); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(uni.view,w,h); gl.uniform2f(uni.grid,cols,rows);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,flow);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
        if (fieldSize !== cols*65536+rows) {
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,cols,rows,0,gl.RGBA,gl.UNSIGNED_BYTE,encoded);
          fieldSize=cols*65536+rows;
        } else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,cols,rows,gl.RGBA,gl.UNSIGNED_BYTE,encoded);
      },
      draw(img,x,y,alpha){
        gl.activeTexture(gl.TEXTURE0);
        if (!img.gpu) {
          img.gpu=texture();
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img.src);
        } else gl.bindTexture(gl.TEXTURE_2D,img.gpu);
        gl.uniform4f(uni.box,x,y,img.width,img.height);
        gl.uniform1f(uni.fade,alpha); gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      },
      drop(img){if (img.gpu) gl.deleteTexture(img.gpu);}
    };
  }

  function createSoftware(layer) {
    const ctx = layer.getContext('2d');
    if (!ctx) return null;
    const patch = document.createElement('canvas');
    const out = patch.getContext('2d');
    const composite = document.createElement('canvas');
    const blend = composite.getContext('2d');
    if (!out || !blend) return null;
    const sample = (pixels,width,height,x,y) => {
      const ix=Math.round(x), iy=Math.round(y);
      return ix>=0&&iy>=0&&ix<width&&iy<height ? pixels[(iy*width+ix)*4+3] : 0;
    };
    return {
      name:'2d',
      begin(){
        ctx.setTransform(dpr,0,0,dpr,0,0);
        ctx.globalAlpha=1;ctx.clearRect(0,0,w,h);
      },
      draw(img,x,y,alpha,area){
        ctx.globalAlpha=alpha;
        const L=clamp(Math.floor((area.left-x)*dpr),0,img.src.width);
        const T=clamp(Math.floor((area.top-y)*dpr),0,img.src.height);
        const R=clamp(Math.ceil((area.right-x)*dpr),0,img.src.width);
        const B=clamp(Math.ceil((area.bottom-y)*dpr),0,img.src.height);
        if (R<=L||B<=T) {ctx.drawImage(img.src,x,y,img.width,img.height);return;}
        const W=img.src.width,H=img.src.height;
        img.pixels ||= img.ctx.getImageData(0,0,W,H).data;
        const src=img.pixels;
        const rw=R-L,rh=B-T;
        if(patch.width<rw)patch.width=rw;
        if(patch.height<rh)patch.height=rh;
        const tile=out.createImageData(rw,rh), dst=tile.data;
        for(let j=T;j<B;j++){
          const gy=clamp((y+(j+.5)/dpr)/CELL,0,rows-1.001), iy=Math.floor(gy), fy=gy-iy;
          for(let i=L;i<R;i++){
            const gx=clamp((x+(i+.5)/dpr)/CELL,0,cols-1.001), ix=Math.floor(gx), fx=gx-ix;
            const k=iy*cols+ix;
            const dx=((fieldX[k]*(1-fx)+fieldX[k+1]*fx)*(1-fy)+(fieldX[k+cols]*(1-fx)+fieldX[k+cols+1]*fx)*fy)*dpr;
            const dy=((fieldY[k]*(1-fx)+fieldY[k+1]*fx)*(1-fy)+(fieldY[k+cols]*(1-fx)+fieldY[k+cols+1]*fx)*fy)*dpr;
            const at=(j*W+i)*4, d=((j-T)*rw+i-L)*4, base=src[at+3];
            let strength=clamp((Math.sqrt(dx*dx+dy*dy)/dpr-.8)/13.2,0,1);
            if(strength<.01) {
              dst[d]=src[at];dst[d+1]=src[at+1];dst[d+2]=src[at+2];dst[d+3]=base;continue;
            }
            strength*=strength*(3-2*strength);
            let smear=base;
            for(let tap=1;tap<=5;tap++) smear+=sample(src,W,H,i-dx*tap/5,j-dy*tap/5);
            const ink=base+(smear/6-base)*strength*.84;
            const c=Math.max(0,sample(src,W,H,i-dx*1.12,j-dy*1.12)-ink)*strength*.23;
            const b=Math.max(0,sample(src,W,H,i+dx*.26,j+dy*.26)-ink)*strength*.19;
            const a=ink+c+b;
            if(a<=0)continue;
            const r=base?src[at]:img.tint[0],g=base?src[at+1]:img.tint[1],bl=base?src[at+2]:img.tint[2];
            dst[d]=(r*ink+252*c)/a;dst[d+1]=(g*ink+51*c+189*b)/a;dst[d+2]=(bl*ink+110*c+245*b)/a;dst[d+3]=a;
          }
        }
        out.putImageData(tile,0,0);
        // Compose offscreen so neighbouring lines can never erase each other.
        if(composite.width<W)composite.width=W;
        if(composite.height<H)composite.height=H;
        blend.clearRect(0,0,W,H);
        blend.drawImage(img.src,0,0);
        blend.clearRect(L,T,rw,rh);
        blend.drawImage(patch,0,0,rw,rh,L,T,rw,rh);
        ctx.drawImage(composite,0,0,W,H,x,y,img.width,img.height);
      }
    };
  }

  function ensureRenderer(){
    if (canvas) return !!renderer;
    canvas=createLayer();
    try { renderer=createGPU(canvas); } catch { renderer=null; }
    if(!renderer){canvas=createLayer();renderer=createSoftware(canvas);}
    canvas.dataset.textWake=renderer?.name || 'unavailable';
    document.body.append(canvas);
    return !!renderer;
  }

  function tick(now) {
    frame=0;
    if (!allowed()) return stop();
    measure();
    while (stamps.length && now-stamps[0].t>LIFE) stamps.shift();
    if (!stamps.length) return stop();
    const area={left:w,top:h,right:0,bottom:0};
    for(const p of stamps){
      const r=p.r+34;
      area.left=Math.min(area.left,p.x-r);area.right=Math.max(area.right,p.x+r);
      area.top=Math.min(area.top,p.y-r);area.bottom=Math.max(area.bottom,p.y+r);
    }
    const draw=[];
    for (const node of targets) {
      const box=node.getBoundingClientRect();
      if(box.bottom<=Math.max(area.top,0)||box.top>=Math.min(area.bottom,h)||
         box.right<=Math.max(area.left,0)||box.left>=Math.min(area.right,w)) continue;
      const style=getComputedStyle(node);
      const alpha=Number(style.opacity);
      // Preserve the original blurred scroll reveal; start only as it settles.
      if(alpha<.015||style.visibility!=='visible'||style.filter!=='none') continue;
      if (!ensureRenderer()) return stop();
      const img=picture(node,box,style);
      if(!img) continue;
      const x=box.left+img.left,y=box.top+img.top;
      if(x+img.width-10<=area.left||x+10>=area.right||y+img.height-10<=area.top||y+10>=area.bottom) continue;
      draw.push([node,img,Math.round(x*dpr)/dpr,Math.round(y*dpr)/dpr,alpha]);
    }
    if (draw.length){
      updateField(now);
      canvas.hidden=false;renderer.begin();
      for(const [node,img,x,y,alpha] of draw){
        renderer.draw(img,x,y,alpha,area);
        if(!hidden.has(node)){node.classList.add('text-wake-source');hidden.add(node);}
      }
      const active=new Set(draw.map(item=>item[0]));
      for (const node of hidden) if (!active.has(node)) {node.classList.remove('text-wake-source');hidden.delete(node);}
    } else {
      if(canvas) canvas.hidden=true;
      restore();
    }
    frame=requestAnimationFrame(render);
  }

  function render(now){try{tick(now);}catch{stop();}}

  function onMove(ev) {
    if (ev.pointerType!=='mouse'||ev.buttons||!allowed()) return;
    const now=performance.now();
    const events=ev.getCoalescedEvents?.();
    const samples=events?.length ? events : [ev];
    const anchor=prev?.t ?? now-16;
    for(let k=0;k<samples.length;k++){
      const e=samples[k], x=e.clientX,y=e.clientY;
      const last=prev;
      const raw=e.timeStamp;
      const valid=Number.isFinite(raw)&&Math.abs(now-raw)<1000;
      let t=valid?Math.min(now,raw):now;
      if(samples.length>1&&(!valid||t<=last?.t)){
        t=Math.max(t,anchor+(now-anchor)*(k+1)/samples.length);
      }
      prev={x,y,t};
      if(!last||t-last.t>420){velocity=0;continue;}
      const dx=x-last.x,dy=y-last.y,d=Math.hypot(dx,dy);
      if(d<.25)continue;
      // True event time, including the OS/browser's coalesced samples.
      const dt=Math.max(1,t-last.t);
      const instant=Math.min(5000,d*1000/dt);
      velocity+=(instant-velocity)*(1-Math.exp(-dt/28));
      const speed=Math.max(0,velocity-14);
      if(speed<5)continue;
      const force=MAX_SHIFT*(1-Math.exp(-Math.pow(speed/505,1.16)));
      const radius=12+66*(1-Math.exp(-Math.pow(speed/490,1.24)));
      const count=Math.min(30,Math.max(1,Math.ceil(d/7)));
      for(let i=1;i<=count;i++){
        const q=i/count;
        stamps.push({x:last.x+dx*q,y:last.y+dy*q,t:t-Math.min(dt,40)*(1-q),
          dx:dx/d*force,dy:dy/d*force,force,r:radius});
      }
    }
    if(stamps.length>LIMIT)stamps.splice(0,stamps.length-LIMIT);
    if(stamps.length&&!frame)frame=requestAnimationFrame(render);
  }

  function sync(){
    stop();
    scene.removeEventListener('pointermove',onMove);
    if(desktop.matches)scene.addEventListener('pointermove',onMove,{passive:true});
    else invalidate();
  }
  desktop.addEventListener('change',sync);
  pause?.addEventListener('change',stop);
  window.addEventListener('pointerdown',()=>{isPressed=true;stop();},{passive:true});
  window.addEventListener('pointerup',()=>{isPressed=false;},{passive:true});
  window.addEventListener('pointercancel',()=>{isPressed=false;stop();},{passive:true});
  window.addEventListener('blur',()=>{isPressed=false;stop();});
  document.addEventListener('visibilitychange',stop);
  scene.addEventListener('pointerleave',()=>{prev=null;velocity=0;});
  document.fonts?.ready.then(invalidate);
  document.fonts?.addEventListener('loadingdone',invalidate);
  new MutationObserver(records=>{
    if(records.some(r=>r.attributeName==='class')){stop();invalidate();}
  }).observe(root,{attributes:true,attributeFilter:['class']});
  sync();
})();
