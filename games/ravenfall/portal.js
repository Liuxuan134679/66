'use strict';
(()=>{
  const modeSwitch=document.getElementById('mode-switch');
  modeSwitch.hidden=false;
  if(!window.THREE||typeof makeCoronet!=='function'){
    const warn=()=>{const notice=document.getElementById('flight-notice');notice.firstElementChild.textContent='未能加载群鸦，请刷新网页后重试。';notice.hidden=false;};
    document.querySelector('#flight-notice button').onclick=()=>document.getElementById('flight-notice').hidden=true;
    document.querySelectorAll('#mode-switch,#crown-poster,[data-enter-sky]').forEach(b=>b.onclick=warn);
    return;
  }
  const T=THREE,$=q=>document.querySelector(q),root=document.documentElement;
  const layer=$('#stage'),cast=$('#cast'),go=$('#touch'),badge=$('#dock'),experience=$('#ravenfall');
  const passage=$('#passage'),back=$('#return-site'),host=$('#flight'),poster=$('#crown-poster');
  const notice=$('#flight-notice'),sound=$('.ref-sound'),sky=$('#skyline');
  const audio=createFlightAudio();
  const anchor=$('.ring-anchor'),work=$('#work'),lab=$('.lab-art'),about=$('#about-heading');
  const contact=$('#contact'),landing=$('.contact-crown');
  let journey;
  const heroScale=Number(getComputedStyle(anchor).getPropertyValue('--crown-scale'))||1;
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  const stay=[...document.querySelectorAll('body > main,body > header,body > footer')];
  const v3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),pi=Math.PI,deg=pi/180,S=(a,b,t)=>smooth(t,a,b),bell=(x,s)=>Math.exp(-(x*x)/(s*s));
  const span=7.8,windowShot=2.08,previewScale=.8;
  let resume=0,rate=1;
  // Only the rim inherits hover progress. The bird always starts at the pendant.
  function rimTime(t){
    const u=clamp(t/3.4);
    return t+(resume*(1+2*u)+(rate-1)*t)*(1-u)*(1-u);
  }
  const previewShot=u=>windowShot*(u+.87*u*u*(1-u));
  const previewRate=p=>windowShot*p.velocity*(1+.87*p.position*(2-3*p.position));
  let preview=null,hoverTimer=0,leaveTimer=0;
  let sceneryOffset=0;
  let W,H,ratio,unit,clock=0,aimX=0,aimY=0,eyeX=0,eyeY=0,hover=0,hot=0;
  let request=0,prev=0,dirty=true,ready=false,queued=false,moveSpace,air,coronet,view,game;
  let loading=null,failed=false,playing=false,ownsHistory=false;
  let viewing=false,returning=null,from,originY,trigger,at=0;
  const portalScene=new T.Scene(),birdsScene=new T.Scene(),city=new T.Scene(),foyer=new T.Scene(),maskScene=new T.Scene();
  const lens=new T.PerspectiveCamera(33,1,.021,355);
  const camera=new T.PerspectiveCamera(53,1,.042,295),flat=new T.Camera();
  const workCamera=new T.PerspectiveCamera(53,1,.042,295);
  workCamera.position.set(0,3.5,10);
  workCamera.rotation.set(-.20,-.055,0,'YXZ');
  workCamera.updateMatrixWorld();
  let workTime=0;
  const workReveal=createWorkReveal(drawWorkSky,ask);
  const actors=new T.Group(),flock=createRavens(actors,1,true),hero=flock.hero,guide=flock.followers[0];
  city.add(actors);
  birdsScene.add(guide);
  const spot=v3(),path=v3(),start=v3(),destination=v3();
  const stencil=new T.MeshBasicMaterial({side:T.DoubleSide,depthTest:false,depthWrite:false,colorWrite:false,
    stencilWrite:true,stencilRef:1,stencilFunc:T.AlwaysStencilFunc,stencilZPass:T.ReplaceStencilOp});
  const aperture=new T.Mesh(new T.CircleGeometry(1,196),stencil);
  aperture.geometry.rotateX(-pi/2);portalScene.add(aperture);
  const pointer=new T.Vector2(),ray=new T.Raycaster();
  const clearOutside=new T.ShaderMaterial({
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'void main(){gl_FragColor=vec4(0.);}',
    depthTest:false,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:T.NotEqualStencilFunc,
    transparent:false,blending:T.NoBlending
  });
  const curtain=new T.Mesh(new T.PlaneGeometry(2,2),clearOutside);curtain.frustumCulled=false;maskScene.add(curtain);
  // Fade the sky inside the physical rim. A blurred mist front covers the type underneath.
  const mistMat=new T.ShaderMaterial({
    uniforms:{density:{value:0},cloud:{value:null},moment:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D cloud;
      uniform float density,moment;
      varying vec2 v;
      void main(){
        float f=texture2D(cloud,v*.71+vec2(.137,.067+.045*moment)).r;
        float n=texture2D(cloud,v*.43+vec2(.109,.25-.08*moment)).r;
        float a=smoothstep(.06,.88,1.47*density-.165*(1.-v.y)+.68*(.5-f)+.28*(.5-n));
        gl_FragColor=vec4(0.,0.,0.,1.-a);
      }`,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor,
    transparent:true,depthTest:false,depthWrite:false
  });
  const mist=new T.Mesh(curtain.geometry,mistMat);mist.frustumCulled=false;maskScene.add(mist);
  const gleam=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    depthWrite:false,depthTest:false,transparent:true,uniforms:{amount:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float amount;void main(){
      float q=length(v);float a=pow(max(0.,1.-q),3.5);
      float star=(.8*exp(-98.*abs(v.x))+.6*exp(-160.*abs(v.y)))*max(0.,1.-q);
      gl_FragColor=vec4(mix(vec3(1.,.65,.16),vec3(1.,.99,.84),smoothstep(.25,.8,a)),clamp(amount*(a+.66*star),0.,1.));
    }`
  }));
  gleam.renderOrder=10;foyer.add(gleam);
  let renderer;
  function resize(){
    W=innerWidth;H=innerHeight;ratio=W/H;unit=Math.min(1,ratio*.83);
    camera.aspect=lens.aspect=ratio;camera.updateProjectionMatrix();
    workCamera.aspect=ratio;workCamera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio||1,W<600?1.5:1.17),1.8,Math.sqrt(2360000/(W*H))));
    renderer.setSize(W,H,false);
    if(from)from=readPage();
    mark();
  }
  function readPage(){
    const activeRail=work.classList.contains('works-enhanced')&&!reduce.matches;
    root.toggleAttribute('data-journey',activeRail);
    const a=anchor.getBoundingClientRect(),w=work.getBoundingClientRect(),r=lab.getBoundingClientRect();
    const exit=root.hasAttribute('data-contact-live')?1-contact.getBoundingClientRect().top/H:0;
    const wide=W>=800,j=1-S(wide?.50:.76,.95,about.getBoundingClientRect().top/H);
    const stop=wide?1-S(.07,.66,w.top/H):j;
    const focus=wide?j:0,mid=exit>0 ? .5 : (r.top+.5*r.height)/H;
    const night=(1-S(wide?.54:.74,1.16,mid))*S(-.19,.41,mid);
    const dock=stop*(1-night),edge=W<640?41:58;
    const size=mix(mix(mix(a.width,Math.min(W*.246,H*.46),focus),edge*1.18,stop),Math.min(r.width||W*.55,H*.66),night)/H;
    const center=mix(a.left+.5*a.width,W*.807,focus);
    const cy=mix(a.top+.5*a.height+scrollY,H*.515,focus);
    const x=mix(mix(center,W-edge,stop),r.left+r.width*.5,night)/W;
    const y=mix(mix(cy,H-edge-8,stop),r.top+r.height*.5,night)/H;
    const t=clock,active=(1-dock)*(reduce.matches?0:1);
    const idle=active*(1-focus)*(1-night),weight=idle*(W<640?.63:1);
    const breath=Math.sin(t*1.08-.34);
    const lift=active*.0052*breath+weight*(.0085*breath+.0027*Math.sin(t*2.16+.8));
    const roll=.145+8*deg-focus*.52*(1-night)+active*.017*Math.sin(t*.91)
      +weight*(.035*Math.sin(t*.75+.47)+.013*Math.sin(t*1.37)-.024*eyeX);
    const tilt=-.197+active*(.024*Math.sin(t*.71)+.045*eyeY)+.092*focus*(1-night)
      +weight*(.042*Math.sin(t*.96-.8)+.012*Math.sin(t*1.51));
    const pan=active*(.043*Math.sin(t*.55)+.087*eyeX)+focus*(1-night)*.35
      +weight*(.062*Math.sin(t*.57+.33)+.017*Math.sin(t*1.27)+.043*eyeX);
    const zoom=1+(heroScale-1)*(1-focus)*(1-stop)*(1-night);
    const base={x,y:y+lift,lift,w:size,roll,tilt,pan,dock,night,focus,idle,zoom};
    let p=base;
    if(activeRail){
      journey??=createJourney(T,travel);
      p=journey.sample(base,W,H,clock,eyeX,eyeY,exit);
    }
    if(exit<=0)return p;
    const box=landing.getBoundingClientRect(), u=S(.18,.92,exit);
    // Approach the moving grid slot on a shallow arc, then follow it down to the footer.
    const ahead=Math.max(0,1-exit);
    const targetY=(box.top+box.height*.5)/H-ahead+.13*Math.tanh(ahead/.13);
    const sway=active*.006*Math.sin(t*1.08);
    p.x=mix(p.x,(box.left+box.width*.5)/W,u);
    p.y=mix(p.y,targetY+sway,u);
    p.w=mix(p.w,box.width*1.06/H,u);
    p.roll=mix(p.roll,.165+active*.018*Math.sin(t*.77),u)-.21*Math.sin(pi*u);
    p.tilt=mix(p.tilt,-.215+active*(.016*Math.sin(t*.65)+.028*eyeY),u);
    p.pan=mix(p.pan,-.21+active*(.045*Math.sin(t*.74)+.085*eyeX),u);
    p.night*=1-S(.10,.82,exit);
    p.lift=mix(p.lift,sway,u);
    p.across=1-.70*u;
    p.landing=u;
    return p;
  }
  function pageUI(p,progress=0){
    // Keep the hit target anchored to the page, independent of the animated silhouette.
    const x=p.x*W+'px',y=(p.y-p.lift)*H+'px',w=p.w*H*p.zoom;
    for(const el of [go,badge]){el.style.left=x;el.style.top=y;}
    const base=w*(.89+.05*p.idle),open=p.zoom*previewScale*Math.min(.74*H,.92*W);
    const hit=mix(base,Math.max(base,open),S(.02,.78,progress));
    go.style.setProperty('--size',(p.zoom>1?Math.min(hit,W,Math.max(240,H-132)):hit)+'px');
    go.hidden=p.dock>.825||(p.weight===1&&p.end<.81)||p.landing>.02;
    cast.style.width=w*(.63-2.4*p.lift)+'px';cast.style.left=x;cast.style.top=(p.y-p.lift)*H+w*.41+'px';
    cast.style.opacity=(1-p.dock)*(1-p.night)*(.79+12*p.lift)*(1-(p.across||0));
    badge.hidden=p.dock<.79;
    badge.style.opacity=S(.79,.98,p.dock);
    badge.style.pointerEvents='';
  }
  // Shift the optical centre rather than sliding a tipped ring across the lens.
  function pose(p,t,closing=false){
    const r=coronet.group;
    const align=S(.03,1.48,t),roll=S(.48,2.05,t);
    const frame=preview||resume?S(.6,2.04,t)*(1-S(windowShot,3.6,t)):0;
    const large=Math.min(.263,.323*ratio)*mix(1,previewScale,frame);
    const scale=p.w*.915*470/1254*(1-.99*S(.76,.98,p.dock));
    const opening=mix(scale,large,align)*(1-.062*Math.sin(pi*S(0,.62,t)));
    const travel=S(2.15,3.69,t);
    const fov=mix(2.6,17,S(.63,2.87,t))+7*S(2.61,3.76,t);
    const radius=opening/Math.max(.038,1-.969*travel);
    const distance=.5/(Math.tan(fov*deg*.5)*radius);
    const centered=mix(align,S(0,.68,t),p.dock);
    // Give the tallest spikes headroom only while the crown turns edge-on.
    const clearance=(p.zoom-1)*S(.31,1.04,t)*(1-S(1.31,2.05,t));
    const x=mix(p.x+.0275*p.w*p.zoom*(1-p.dock)/ratio,.5,centered)-.04*unit/ratio*Math.sin(pi*S(.24,2.07,t));
    const y=mix(p.y+.194*p.w*p.zoom*(1-p.dock),.495+.035*frame,mix(S(.04,1.88,t),S(.0,.68,t),p.dock))+.021*Math.sin(pi*S(.56,1.93,t))+.11*clearance;
    lens.zoom=mix(p.zoom,1,travel)-.51*clearance;
    lens.fov=fov;lens.updateProjectionMatrix();
    lens.projectionMatrix.elements[8]=1-2*x;lens.projectionMatrix.elements[9]=2*y-1;
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    r.position.set(0,0,-distance);
    r.rotation.set(mix(p.tilt,-pi*.5,roll),
      mix(p.pan,0,roll)+.18*Math.sin(pi*roll)-.07*travel,
      mix(mix(p.roll,.13,align)+.43*roll+.12*travel,0,frame),'ZXY');
    r.updateMatrixWorld();
    aperture.quaternion.copy(r.quaternion);
    aperture.position.copy(r.position);
    aperture.scale.setScalar(.972);
    spot.copy(coronet.gem).applyMatrix4(r.matrixWorld);
    gleam.position.copy(spot);
    const pulse=p.idle*(.52*bell((clock+1.6)%9.7-5.3,.45)+.32*bell((clock+3.3)%13.1-4.32,.64));
    const spark=viewing?(closing?0:bell(at-.347,.135)):(p.weight ? .93*bell(p.end-1.124,.129) : 0);
    gleam.scale.setScalar(.86+.48*spark+.3*pulse);
    gleam.material.uniforms.amount=(.15+.28*hot+pulse)*(1-S(.55,1.49,t))+1.32*spark;
    const {time,turn,shine,night}=coronet.uniforms;
    time.value=clock+t;turn.value=roll;
    shine.value=closing?0:S(.02,.89,t);
    coronet.uniforms.glint.value=p.idle*(1-S(0,.3,t));
    coronet.uniforms.front.value=preview||resume?S(.55,1.94,t):0;
    night.value=p.night;
    r.visible=t<3.7&&radius>.002;
    gleam.visible=r.visible&&(t<1.49||spark>.001);
    return {x,y,radius:radius*lens.zoom};
  }
  function drawWorkSky(dt){
    workTime+=dt*.6;
    const actorsWereVisible=actors.visible;
    actors.visible=false;
    try{
      moveSpace(29+workTime*13,workTime,-.16,0,ratio,0,0,0,13,0,workCamera);
      renderer.render(city,workCamera);
    }finally{
      actors.visible=actorsWereVisible;
    }
  }
  function rest(dt=0){
    const p=readPage();
    root.toggleAttribute('data-crown-rail',p.approach>0&&p.end<1);
    pageUI(p);
    if(game&&p.open>0){
      // Share the hover aperture and flight hand-off, but let scrolling turn the rim.
      from=p;
      preview={scroll:true,position:p.open,shot:windowShot*p.open,velocity:0};
      sceneryOffset+=dt*.61;
      sceneAt(0,preview.shot);
      aimAtSky(preview.shot);
    }else{
      if(preview?.scroll)endPreview();
      renderer.clear();
      pose(p,0);
      if(p.dock<.98)renderer.render(foyer,lens);
    }
    if(p.weight)journey.draw(renderer,p,clock,ratio);
    return p.dock<.985;
  }
  // Single guide, from the pendant to the far side of the circle.
  // Tangents remain continuous where the bird banks, folds its wings and glides.
  function travel(samples,t){
    let i=0;
    while(i<samples.length-2&&samples[i+1][0]<t)i++;
    const a=samples[i],b=samples[i+1],u=samples[Math.max(i-1,0)],v=samples[Math.min(i+2,samples.length-1)];
    const len=b[0]-a[0],x=clamp((t-a[0])/len),x2=x*x,x3=x2*x;
    return a.slice(1).map((val,k)=>{
      const j=k+1,va=(b[j]-u[j])/(b[0]-u[0]),vb=(v[j]-a[j])/(v[0]-a[0]);
      return mix(val,b[j],3*x2-2*x3)+(va*(x3-2*x2+x)+vb*(x3-x2))*len;
    });
  }
  // Units are fractions of the short side. The depth increases as the guide crosses the lip.
  const sweep=[
    [0,0,.48,0,3.5,0,0,0],
    [.28,.01,.467,0,3.5,-.3,-.2,.24],
    [.48,.066,.364,.155,3.35,-.61,-.42,.32],
    [.77,.211,.228,.284,3.02,-.64,-.36,.196],
    [1.13,.30,.208,.248,3.7,-.01,.52,-.054],
    [1.43,.27,.274,.242,4.5,.63,.86,-.37],
    [1.78,.142,.396,.225,6.16,.58,.58,-.37],
    [2.08,.017,.492,.207,7.84,.265,.195,-.188],
    [2.38,-.044,.512,.16,10.29,.166,.016,-.08],
    [2.93,-.096,.485,.128,13.84,.098,-.13,-.015],
    [3.47,-.12,.436,.145,14.65,.026,-.21,.025],
    [4.37,-.19,.413,.20,11.37,.092,-.08,-.073],
    [5.21,-.236,.447,.217,9.08,0,0,-.08]
  ];
  const nod=t=>.63*S(0,.15,t)*(1-S(.15,.36,t))+S(.32,.51,t)*(1-S(.57,.92,t));
  function fly(t,shot){
    const turn=S(2.73,4.85,t),wide=S(.47,1.19,ratio),lean=1-wide;
    const rush=bell(t-3.25,.50),accel=S(2.1,3.6,t);
    const clock=t-3.09,beside=S(3.93,5.28,t)*(1-S(6.83,8.32,t));
    const hello=t-5.62,tip=nod(hello);
    const above=3.32-.38*beside-.31*(1-turn);
    const behind=9.55+Math.max(0,1.02-ratio)*4.9-1.44*beside+1.59*(1-turn);
    camera.position.set(-.45*beside,above,behind);
    camera.fov=53+Math.max(0,1.1-ratio)*22+4.8*rush;
    camera.rotation.set(-.174+.092*(1-turn),-.018*beside+.025*(1-accel),-.043*bell(t-2.2,.81)+.032*rush,'YXZ');
    // Share the real skyline and keep the same lens on both sides of the click.
    const windowView=preview||resume?1-S(windowShot,3.25,shot):0;
    camera.zoom=mix(1,.54*from.zoom,windowView);
    camera.updateProjectionMatrix();
    if(windowView){
      camera.projectionMatrix.elements[9]=.06*windowView;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    camera.updateMatrixWorld();
    const m=20*clock+7*(accel-1);
    const pitch=-.27*(1-turn);
    if(shot>.60)air(m,clock,pitch,0,ratio,camera.rotation.z,Math.max(0,-m*.11),0,20,0,camera,0);
    if(preview){
      hero.visible=guide.visible=false;
      return;
    }
    const rise=S(2.03,4.08,t);
    hero.visible=t>2.1;
    hero.position.set(.11*(1-rise),.046*Math.sin(clock*2.9)-3.55*(1-rise),.12+3.32*(1-rise));
    hero.rotation.set(-.085+.141*(1-rise),-.067*(1-rise),.025*Math.sin(clock*2.4)+.071*(1-rise)+.18*nod(hello-.29),'YXZ');
    hero.scale.setScalar(.76);
    const [dx,dy,width,z,yaw,bank,climb]=travel(sweep,t);
    const size=Math.min(1,ratio*.916);
    const g=mix(Math.min(1,ratio*1.13),Math.min(1,ratio*1.21),S(1.48,2.15,t));
    const v=2*z*Math.tan(camera.fov*deg*.5)/camera.zoom;
    const exit=S(3.71,5.14,t);
    const leave=S(6.72,8.33,t);
    start.copy(spot).project(lens);
    const takeoff=S(.25,.63,t);
    const ax=mix(start.x*.5*ratio,dx*size,takeoff);
    const ay=mix(start.y*.5,(.5-dy)*mix(.783,1,wide),takeoff);
    path.set(ax*v,(ay+.03*windowView)*v,-z).applyMatrix4(camera.matrixWorld);
    destination.set(-2.65+lean*1.07-.89*leave,.87+.13*Math.sin(clock*2.8)+1.4*leave,-.67-4.81*leave);
    guide.position.lerpVectors(path,destination,exit);
    guide.rotation.set(climb+.18*tip,yaw-.46*tip,bank-.69*tip,'YXZ');
    guide.scale.setScalar(mix(width*v/3.97*g,.50,exit));
    guide.visible=t>.281;
    const tuck=.52*bell(t-1.98,.255);
    const stroke=t-.33;
    // The companion leads with its marked left wing. The player opens both wings later.
    const gestures=t<3.71?[null,{tuck,stroke,light:-1}]:null;
    flock.update(clock,.54*(1-S(2.41,3.65,t)),null,0,false,gestures,-1,hello);
  }
  function sceneAt(t,shot=rimTime(t)){
    const p=from;
    renderer.clear();
    const rim=pose(p,shot,!!returning||!!preview?.closing);
    if(!playing)fly(t,shot);
    const show=shot>.61,inside=shot>3.59;
    // Let the guide cross the rim once. Afterwards the same stencil cuts the guide and the clouds.
    const through=!!returning||t>=2.03;
    cast.style.opacity=(1-p.night)*(1-p.dock)*(.79+12*p.lift)*(1-S(.02,1.04,shot));
    if(show){
      // Limit the city's fragment work from the first glimpse, even during rotation.
      const crop=shot<3.02;
      if(crop){
        const d=Math.ceil(rim.radius*H*1.12)+3;
        renderer.setScissor(Math.floor(W*rim.x)-d,Math.floor(H*(1-rim.y))-d,2*d,2*d);
        renderer.setScissorTest(true);
      }
      renderer.render(city,camera);
      if(through&&!playing&&guide.visible){renderer.clearDepth();renderer.render(birdsScene,camera);}
      if(!inside){
        renderer.clearDepth();
        renderer.render(portalScene,lens);
        mist.visible=shot<1.73;
        mistMat.uniforms.density.value=S(.68,1.6,shot);
        mistMat.uniforms.moment.value=shot;
        renderer.render(maskScene,flat);
      }
      if(crop)renderer.setScissorTest(false);
    }
    if(!inside){renderer.clearDepth();renderer.render(foyer,lens);}
    if(!playing&&!through&&guide.visible){
      renderer.clearDepth();renderer.render(birdsScene,camera);
    }
  }

  const cues=[[.21,'choose'],[.504,'deploy'],[1.63,'guide'],[2.82,'start'],[5.61,'hello']];
  function soundAt(last,now){
    if(sound.getAttribute('aria-pressed')!=='true')return;
    const rush=bell(now-3.19,.45);
    audio.mix(.25*S(.73,3.3,now)+.69*rush,0,now>.89,.48*rush);
    for(const [t,name] of cues)if(last<t&&now>=t)audio.cue(name);
  }
  function message(text){
    notice.firstElementChild.textContent=text;
    notice.hidden=false;
  }
  function setModeSwitch(flight,busy=false){
    modeSwitch.setAttribute('aria-checked',String(flight));
    modeSwitch.disabled=busy;
  }
  function setModal(active){
    stay.forEach(el=>el.inert=active);
    if(active){
      experience.setAttribute('role','dialog');
      experience.setAttribute('aria-modal','true');
      experience.setAttribute('aria-label','群鸦');
    }else{
      for(const attr of ['role','aria-modal','aria-label'])experience.removeAttribute(attr);
    }
  }
  function cancel(){
    notice.hidden=true;
    if(!queued)return;
    queued=false;
    setModeSwitch(false);
    trigger?.focus({preventScroll:true});trigger=null;
    audio.enable(false);
  }
  notice.querySelector('button').onclick=cancel;
  function prepare(){
    if(loading)return loading;
    sky.src=sky.dataset.src;
    loading=sky.decode().then(()=>{
      const texture=new T.Texture(sky);
      texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
      mistMat.uniforms.cloud.value=texture;
      moveSpace=buildAirspace(city);
      // Carry the sky travelled during hover into the game, without spending tutorial time.
      air=(m,time,...args)=>moveSpace(m+20*sceneryOffset,time+sceneryOffset,...args);
      view=createView(renderer,city,camera,air);
      game=createRavenGame(host,view,audio,sound,exit,mark);
      // Touch the mist, both birds and flight materials before the first click.
      from=readPage();
      try{sceneAt(1.42);}
      finally{
        renderer.setScissorTest(false);
        view.scene.visible=false;from=null;rest();
      }
      if(queued)enter();
    }).catch(err=>{
      const showError=queued||!notice.hidden;
      loading=null;queued=false;failed=true;audio.enable(false);
      setModeSwitch(false);
      console.error(err);
      if(showError)message('群鸦载入失败，请刷新页面后重试。');
    });
    return loading;
  }
  function enter(event){
    if(viewing)return;
    workReveal.clear();
    if($('dialog[open]')){
      if(queued)cancel();
      return;
    }
    if(failed){message('无法加载群鸦，请检查 WebGL 和本地资源后刷新。');return;}
    if(event?.currentTarget)trigger=event.currentTarget;
    if(sound.getAttribute('aria-pressed')==='true')audio.enable(true);
    if(!ready||!game){
      queued=true;setModeSwitch(false,true);message('正在准备云海…');
      if(ready)prepare();
      return;
    }
    queued=false;notice.hidden=true;
    originY=scrollY;
    scrollTo({top:originY,behavior:'instant'});
    clearHover();
    resume=preview?.shot??0;
    rate=resume?Math.max(.32,previewRate(preview)):1;
    if(!preview)from=readPage();
    if(!trigger||trigger.hidden)trigger=document.activeElement;
    if(location.hash!=='#fly'){
      try{
        history.pushState({ravenfall:true},'','#fly');
        ownsHistory=true;
      }catch{ownsHistory=false;}
    }
    setModal(true);
    setModeSwitch(true,true);
    root.dataset.film='intro';viewing=true;
    endPreview(true);
    go.hidden=badge.hidden=true;
    passage.hidden=false;back.focus({preventScroll:true});
    actors.visible=true;view.scene.visible=false;
    if(!resume)prev=performance.now();
    at=0;returning=null;
    mark();
  }
  function beginFlight(){
    // Both scenes use the same WebGL context, sky, sound and input focus.
    actors.visible=false;passage.hidden=true;
    root.dataset.film='play';
    playing=true;
    game.begin({leader:hero,guide,elapsed:span,clock:span-3.09});
    setModeSwitch(true);
    mark();
  }
  function exit(){
    if(!viewing||returning)return;
    if(ownsHistory&&location.hash==='#fly'&&history.state?.ravenfall){
      history.back();
    }else if(location.hash==='#fly'){
      try{history.replaceState(null,'',location.pathname+location.search);}catch{}
    }
    leave();
  }
  function leave(){
    if(!viewing||returning)return;
    ownsHistory=false;
    passage.hidden=true;
    if(playing)game.stop();
    audio.enable(false);
    setModeSwitch(false,true);
    const shot=Math.min(3.59,rimTime(at));
    returning={shot,begin:shot,clock:0,span:.34+.42*shot,early:at<2.09};
    root.dataset.film='return';prev=0;
    experience.focus({preventScroll:true});
    mark();
  }
  function finish(){
    viewing=playing=false;returning=null;
    resume=0;rate=1;
    view.scene.visible=false;actors.visible=true;
    delete root.dataset.film;
    setModal(false);
    setModeSwitch(false);
    if(Math.abs(scrollY-originY)>1)scrollTo({top:originY,behavior:'instant'});
    if(!from?.open)sceneryOffset=0;
    from=null;prev=0;
    rest();
    const focus=trigger!==document.body&&trigger?.getClientRects().length?trigger:modeSwitch;
    focus.focus({preventScroll:true});trigger=null;mark();
    if(location.hash==='#fly')enter();
  }
  function ask(){if(!request&&!document.hidden)request=requestAnimationFrame(tick);}
  function mark(){dirty=true;ask();}
  function clearHover(){
    clearTimeout(hoverTimer);clearTimeout(leaveTimer);hover=0;
    go.removeAttribute('data-aim');
  }
  function canPreview(){
    return ready&&!viewing&&!failed&&!queued&&!reduce.matches&&
      !document.hidden&&!root.dataset.entry&&scrollY<.28*H&&!$('dialog[open]');
  }
  function endPreview(commit=false){
    if(!preview)return;
    go.removeAttribute('data-aim');
    preview=null;delete root.dataset.preview;
    if(!commit){
      sceneryOffset=0;from=null;
    }
  }
  function closePreview(){
    clearHover();
    if(preview&&!preview.scroll&&!preview.closing){
      preview.closing=true;
      root.dataset.preview='closing';
    }
    mark();
  }
  async function startPreview(){
    if(!hover||!canPreview())return;
    if(!game)await prepare();
    if(!game||!hover||!canPreview())return;
    if(!preview){
      from=readPage();
      preview={position:0,shot:0,velocity:.62,closing:false};
    }
    preview.closing=false;
    root.dataset.preview=preview.position>=1?'open':'opening';
    mark();
  }
  function drawPreview(dt){
    const p=preview;
    const velocity=p.closing?-1/.78:1/1.63;
    p.velocity=mix(p.velocity,velocity,1-Math.exp(-dt*28));
    p.position=clamp(p.position+dt*p.velocity);
    if(p.closing&&p.position<=0){
      endPreview();rest();return;
    }
    const u=p.position;
    p.shot=previewShot(u);
    // A separate flight clock keeps the scenery moving while the rim settles.
    sceneryOffset+=dt;
    if(u===1&&!p.closing&&root.dataset.preview!=='open')root.dataset.preview='open';
    if(u<1||dirty||p.closing)pageUI(from,u);
    sceneAt(0,p.shot);
    aimAtSky(p.shot);
  }
  function aimAtSky(shot){
    // The click target extends beyond the opening. Only replace the cursor over the sky.
    if(hover&&shot>1.08){
      ray.setFromCamera(pointer,lens);
      go.toggleAttribute('data-aim',ray.intersectObject(aperture,false).length>0);
    }else go.removeAttribute('data-aim');
  }
  function tick(now){
    request=0;
    if(document.hidden||!ready)return;
    const elapsed=prev?Math.max(0,now-prev)/1000:0,dt=Math.min(elapsed,.088);
    if(viewing){
      dirty=false;prev=now;
      if(returning){
        const r=returning;
        r.clock+=dt;
        if(r.clock>=r.span){finish();return;}
        const u=S(0,1,r.clock/r.span);
        r.shot=mix(r.begin,from.open?resume:0,u);
        if(r.early)sceneAt(at*(1-u),r.shot);
        else{at+=dt;sceneAt(at,r.shot);}
      }else if(playing){
        game.draw(Math.max(.00001,dt));
        if(!game.playing())return;
      }else{
        const previous=at;
        at=Math.min(span,at+dt);
        soundAt(previous,at);sceneAt(at);
        if(at>=span)beginFlight();
      }
      ask();return;
    }
    const still=reduce.matches;
    if(preview&&!preview.scroll&&(still||$('dialog[open]')))endPreview();
    if(!dirty&&still)return;
    if(!dirty&&!root.hasAttribute('data-crown-rail')&&!preview&&!workReveal.active&&elapsed<.025){ask();return;}
    // Copy the brush to its section canvases before the crown draws on the shared renderer.
    const revealing=workReveal.draw(renderer,W,H,now,dt);
    if(preview&&!preview.scroll){
      drawPreview(dt);prev=now;dirty=false;ask();return;
    }
    if(!still)clock+=dt;
    const gl=1-Math.exp(-dt*7);
    eyeX=mix(eyeX,aimX,gl);eyeY=mix(eyeY,aimY,gl);hot=mix(hot,hover,gl);
    const draw=rest(dt);prev=now;dirty=false;
    if(!still&&(draw||revealing))ask();
  }
  for(const el of [poster,go,badge,$('[data-enter-sky]')])el.addEventListener('click',enter);
  modeSwitch.addEventListener('click',event=>{
    if(viewing)exit();
    else enter(event);
  });
  go.onpointerenter=go.onpointermove=e=>{
    if(e.pointerType!=='mouse')return;
    pointer.set(2*e.clientX/W-1,1-2*e.clientY/H);
    go.style.setProperty('--mx',(e.clientX-parseFloat(go.style.left))+'px');
    go.style.setProperty('--my',(e.clientY-parseFloat(go.style.top))+'px');
    if(preview?.scroll){hover=1;mark();return;}
    if(hover||e.buttons||!canPreview())return;
    clearHover();hover=1;mark();
    if(preview)startPreview();
    else hoverTimer=setTimeout(startPreview,150);
  };
  go.onpointerleave=()=>{
    clearHover();
    if(preview&&!preview.scroll&&!preview.closing){
      if(preview.position<1)closePreview();
      else leaveTimer=setTimeout(closePreview,150);
    }
    mark();
  };
  window.addEventListener('blur',closePreview);
  back.onclick=exit;
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||$('dialog[open]'))return;
    if(!viewing){
      if(e.key==='Escape'){cancel();closePreview();}
      return;
    }
    if(!playing&&e.key==='Escape'){e.preventDefault();exit();return;}
    if(!playing&&e.code==='Space'&&e.target!==back){e.preventDefault();return;}
    if(e.key==='Tab'){
      const panel=playing?host.shadowRoot:passage;
      const items=[...panel.querySelectorAll('button'),modeSwitch].filter(b=>b.getClientRects().length&&!b.disabled);
      const first=items[0],last=items.at(-1);
      const focus=panel.activeElement||document.activeElement;
      if(!items.includes(focus)||focus===(e.shiftKey?first:last)){
        e.preventDefault();(e.shiftKey?last:first)?.focus();
      }
    }
  },true);
  window.addEventListener('wheel',e=>{
    if(!viewing)return;
    if(e.cancelable&&(!playing||game.playing()))e.preventDefault();
    e.stopPropagation();
  },{passive:false,capture:true});
  window.addEventListener('pointermove',e=>{
    if(viewing||reduce.matches)return;
    aimX=clamp(e.clientX/W*2-1,-1,1);aimY=clamp(e.clientY/H*2-1,-1,1);
    if(ready&&game&&!failed&&!queued)workReveal.move(e);
  },{passive:true});
  window.addEventListener('scroll',()=>{
    if(viewing)return;
    if(preview?.scroll){mark();return;}
    if(preview){
      if(scrollY>.45*H)endPreview();
      else from=readPage();
    }
    closePreview();
  },{passive:true});
  reduce.addEventListener('change',mark);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearHover();endPreview();workReveal.clear();}
    if(viewing)audio.enable(!document.hidden&&!returning&&sound.getAttribute('aria-pressed')==='true');
    prev=0;mark();
  });
  window.addEventListener('hashchange',()=>{
    if(location.hash==='#fly'){
      ownsHistory=!!history.state?.ravenfall;
      enter();
    }else{
      if(queued)cancel();
      leave();
    }
  });
  layer.addEventListener('webglcontextlost',event=>{
    clearHover();endPreview();workReveal.clear();
    delete root.dataset.journey;delete root.dataset.crownRail;
    delete root.dataset.crownReady;
    event.preventDefault();failed=true;ready=queued=false;
    audio.enable(false);setModeSwitch(false);
    if(viewing){
      if(playing)game.stop();
      viewing=playing=false;returning=null;
      setModal(false);delete root.dataset.film;
      if(Math.abs(scrollY-originY)>1)scrollTo({top:originY,behavior:'instant'});
      modeSwitch.focus({preventScroll:true});
    }
    passage.hidden=go.hidden=badge.hidden=cast.hidden=true;
    poster.hidden=false;
    message('3D 画面已中断，请刷新页面重试。');
  });
  async function boot(){
    if(location.protocol==='file:'){
      await new Promise((resolve,reject)=>{
        const data=document.createElement('script');
        data.onload=resolve;data.onerror=reject;
        data.src='games/ravenfall/offline.js';document.head.append(data);
      });
    }
    // Let WebGL see the full source dimensions independently of the responsive poster.
    const artwork=new Image();
    artwork.src=$('#iron').src;
    await Promise.all([artwork.decode(),document.fonts.ready]);
    renderer=new T.WebGLRenderer({canvas:layer,stencil:true,alpha:true,antialias:true,powerPreference:'high-performance'});
    renderer.setClearColor(0,0);renderer.autoClear=false;
    resize();window.addEventListener('resize',resize);
    coronet=makeCoronet(T,artwork);foyer.add(coronet.group);
    root.dataset.crownReady='';
    rest();poster.hidden=true;ready=true;mark();
    if(queued||location.hash==='#fly')enter();
    else if(window.requestIdleCallback)requestIdleCallback(prepare,{timeout:1800});
    else setTimeout(prepare,400);
  }
  boot().catch(err=>{
    failed=true;audio.enable(false);
    setModeSwitch(false);
    if(queued||location.hash==='#fly')message('无法加载群鸦，请检查 WebGL 和本地资源后刷新。');
    queued=false;
    console.error(err);
  });
})();
