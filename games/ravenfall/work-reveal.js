'use strict';
function createWorkReveal(renderSky,requestFrame){
  const T=THREE,root=document.documentElement;
  const backdrop=document.getElementById('portfolio-scroll-sky');
  const desktop=matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const views=[...document.querySelectorAll('#main > section, .site-footer')].map(section=>({section,canvas:null,ctx:null}));
  const lifetime=750,limit=140,maskWidth=320,maskHeight=200;
  let trail=[],last,surface;

  function allowed(){
    return desktop.matches&&!document.hidden&&!root.dataset.entry&&!root.dataset.film&&!document.querySelector('dialog[open]');
  }
  function clear(){
    trail.length=0;
    last=null;
    for(const {canvas} of views)if(canvas)canvas.hidden=true;
  }
  function move(event){
    if(!allowed()){clear();return;}
    const x=event.clientX,y=event.clientY;
    if(event.pointerType!=='mouse'||event.buttons||x<0||x>=innerWidth||y<0||y>=innerHeight||
      !views.some(({section})=>{
        const {left,top,right,bottom}=section.getBoundingClientRect();
        return x>=left&&x<right&&y>=top&&y<bottom;
      })){
      last=null;return;
    }
    const now=performance.now();
    const t=Math.min(now,event.timeStamp||now);
    const distance=last?Math.hypot(x-last.x,y-last.y):0;
    if(last&&distance<=2)return;
    const previous=last&&t-last.t<120?last:null;
    const dx=previous?x-previous.x:0,dy=previous?y-previous.y:0;
    const seconds=previous?Math.max(t-previous.t,1)/1000:1;
    const speed=previous?distance/seconds:0;
    const radius=Math.min(innerWidth,innerHeight)*.095*(.6+.6*Math.min(speed/1600,1));
    const steps=previous?Math.min(15,Math.ceil(distance/(.35*radius))):1;
    for(let i=1;i<=steps;i++){
      const back=1-i/steps;
      trail.push({x:x-dx*back,y:y-dy*back,t,r:radius,vx:.3*dx/seconds,vy:.3*dy/seconds});
    }
    if(trail.length>limit)trail.splice(0,trail.length-limit);
    last={x,y,t};
    requestFrame();
  }
  function makeSurface(){
    const mask=document.createElement('canvas'),brush=document.createElement('canvas');
    mask.width=maskWidth;mask.height=maskHeight;
    const ctx=mask.getContext('2d');
    const radius=64;
    brush.width=brush.height=2*radius;
    const ink=brush.getContext('2d');
    if(!ctx||!ink)return null;
    const gradient=ink.createRadialGradient(radius,radius,0,radius,radius,radius);
    gradient.addColorStop(0,'#fff');
    gradient.addColorStop(.5,'#808080');
    gradient.addColorStop(1,'#000');
    ink.fillStyle=gradient;
    ink.fillRect(0,0,brush.width,brush.height);

    const texture=new T.CanvasTexture(mask),target=new T.WebGLRenderTarget();
    texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
    target.scissorTest=true;
    const camera=new T.Camera(),scene=new T.Scene();
    const uniforms={
      brushMask:{value:texture},skyFrame:{value:target.texture},screen:{value:new T.Vector2()},moment:{value:0}
    };
    const overlay=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending,extensions:{derivatives:true},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        varying vec2 v;
        uniform sampler2D brushMask,skyFrame;
        uniform vec2 screen;
        uniform float moment;
        float hash(vec2 p){
          vec3 q=fract(vec3(p.xyx)*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        float fbm(vec2 p){
          return .58*noise(p)+.28*noise(p*2.07+13.)+.14*noise(p*4.21-7.);
        }
        void main(){
          vec2 p=v*screen;
          vec2 flow=moment*vec2(.32,-.25);
          vec2 drift=vec2(fbm(p/63.+flow),fbm(p.yx/63.-flow+21.))-.5;
          float field=texture2D(brushMask,v+28.*drift/screen).r;
          float aa=max(fwidth(field),.001);
          float opening=smoothstep(.5-aa,.5+aa,field);
          float halo=.58*smoothstep(.34,.5,field)*(1.-opening);
          float core=.94*(1.-smoothstep(.016,.052,abs(field-.5)));

          vec2 grid=p/13.,cell=floor(grid);
          vec2 center=.16+.68*vec2(hash(cell+7.1),hash(cell+13.7));
          float speck=step(.95,hash(cell+3.4))*(1.-smoothstep(.045,.135,length(fract(grid)-center)));
          float blink=hash(cell+vec2(floor(moment*22.)*17.13,4.17));
          speck*=mix(.42,1.,blink)*smoothstep(.30,.43,field)*(1.-smoothstep(.49,.59,field));

          vec3 sky=texture2D(skyFrame,v).rgb;
          float copy=1.-smoothstep(.66,.82,v.x);
          halo*=mix(.55,.22,copy);
          float silver=max(core*.58,speck*.33)*mix(1.,.40,copy);
          vec4 color=mix(vec4(vec3(.43,.56,.77)*halo,halo),vec4(sky,1.),opening);
          gl_FragColor=mix(color,vec4(.86,.93,1.,1.),silver);
        }`
    }));
    overlay.frustumCulled=false;
    scene.add(overlay);
    return {ctx,brush,texture,target,camera,scene,uniforms};
  }
  function draw(renderer,W,H,now,dt){
    if(!trail.length)return false;
    trail=trail.filter(point=>now-point.t<lifetime);
    if(!trail.length||!allowed()){clear();return false;}
    surface??=makeSurface();
    if(!surface){clear();return false;}
    const {ctx,brush,texture,target,camera,scene,uniforms}=surface;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#000';
    ctx.fillRect(0,0,maskWidth,maskHeight);
    ctx.globalCompositeOperation='lighten';
    ctx.setTransform(maskWidth/W,0,0,maskHeight/H,0,0);
    let left=W,top=H,right=0,bottom=0;
    for(const point of trail){
      const age=Math.max(0,now-point.t);
      const growth=1-Math.pow(1-Math.min(age/120,1),3);
      const r=point.r*growth*(1-smooth(age,188,lifetime));
      if(!r)continue;
      const drift=(1-Math.exp(-3.4*age/1000))/3.4;
      const x=point.x+point.vx*drift,y=point.y+point.vy*drift;
      const extent=2*r;
      ctx.drawImage(brush,x-extent,y-extent,2*extent,2*extent);
      // Include the complete mask and the shader's screen-space displacement.
      const pad=extent+20;
      left=Math.min(left,x-pad);top=Math.min(top,y-pad);
      right=Math.max(right,x+pad);bottom=Math.max(bottom,y+pad);
    }
    ctx.globalCompositeOperation='source-over';
    left=Math.max(0,Math.floor(left));top=Math.max(0,Math.floor(top));
    right=Math.min(W,Math.ceil(right));bottom=Math.min(H,Math.ceil(bottom));
    if(left>=right||top>=bottom){
      for(const {canvas} of views)if(canvas)canvas.hidden=true;
      return true;
    }

    const scale=Math.min(1,Math.sqrt(1300000/(W*H)));
    let rendered=false;
    for(const view of views){
      const {section}=view,works=section.id==='work';
      const host=works?(section.querySelector('.works-pin:not([hidden])')||section):section;
      // The pinned rail sits above the crown, so its brush uses the backdrop.
      const layer=host!==section&&backdrop?backdrop:host;
      const box=host.getBoundingClientRect();
      const x=Math.max(0,box.left),y=Math.max(0,box.top);
      const w=Math.min(W,box.right)-x,h=Math.min(H,box.bottom)-y;
      const sx=Math.max(x,left),sy=Math.max(y,top);
      const sw=Math.min(x+w,right)-sx,sh=Math.min(y+h,bottom)-sy;
      if(sw<=0||sh<=0){if(view.canvas)view.canvas.hidden=true;continue;}
      if(!view.canvas){
        const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
        if(!context)continue;
        canvas.className='work-reveal';
        canvas.hidden=true;
        canvas.setAttribute('aria-hidden','true');
        view.canvas=canvas;view.ctx=context;
      }
      if(view.canvas.parentElement!==layer)layer.prepend(view.canvas);
      if(!rendered){
        texture.needsUpdate=true;
        uniforms.moment.value=now/1000;
        uniforms.screen.value.set(W,H);
        const width=Math.ceil(W*scale),height=Math.ceil(H*scale);
        target.setSize(width,height);
        const lx=Math.floor(left*width/W),ly=Math.floor((H-bottom)*height/H);
        target.scissor.set(lx,ly,Math.ceil(right*width/W)-lx,Math.ceil((H-top)*height/H)-ly);
        renderer.setRenderTarget(target);
        try{
          renderer.clear();
          renderSky(dt);
        }finally{
          renderer.setRenderTarget(null);
        }
        renderer.setScissor(left,H-bottom,right-left,bottom-top);
        renderer.setScissorTest(true);
        try{renderer.render(scene,camera);}
        finally{renderer.setScissorTest(false);}
        rendered=true;
      }
      const {canvas,ctx}=view,source=renderer.domElement;
      const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      const origin=layer===host?box:layer.getBoundingClientRect();
      canvas.style.left=x-origin.left-layer.clientLeft+'px';canvas.style.top=y-origin.top-layer.clientTop+'px';
      canvas.style.width=w+'px';canvas.style.height=h+'px';
      ctx.setTransform(width/w,0,0,height/h,-x*width/w,-y*height/h);
      ctx.clearRect(x,y,w,h);
      const px=source.width/W,py=source.height/H;
      ctx.drawImage(source,sx*px,sy*py,sw*px,sh*py,sx,sy,sw,sh);
      if(works){
        // Preserve the photos even while the horizontal rail fades in or out.
        for(const photo of host.querySelectorAll('.works-cover, .works-inset, .mo-pc__visual > img')){
          const {left,top,right,bottom,width,height}=photo.getBoundingClientRect();
          if(!width||!height||right<=sx||bottom<=sy||left>=sx+sw||top>=sy+sh)continue;
          const x0=Math.floor(left),y0=Math.floor(top);
          ctx.clearRect(x0,y0,Math.ceil(right)-x0,Math.ceil(bottom)-y0);
        }
      }
      canvas.hidden=false;
    }
    return true;
  }
  const stopSampling=()=>{last=null;};
  root.addEventListener('pointerleave',stopSampling,{passive:true});
  for(const name of ['pointerdown','pointercancel','blur'])window.addEventListener(name,stopSampling,{passive:true});
  desktop.addEventListener('change',clear);
  return {move,draw,clear,get active(){return trail.length>0;}};
}
