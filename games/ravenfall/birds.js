/* Local forward is -Z. Only the player has separate ornament meshes. */
function createRavens(scene, maxFollowers, playerFlock=false) {
  const T = THREE, PI = Math.PI;
  const SHOULDER = 0.12, WRIST = 1.045;
  const dark = 0x0b0b0e, ink = 0x131419, slate = 0x1e2025, blue = 0x27282c;

  function sculpt(large) {
    const xyz = [], rgb = [], color = new T.Color();
    function tri(p, q, r, tint, value = 1) {
      xyz.push(...p, ...q, ...r);
      color.setHex(tint).multiplyScalar(value);
      for (let i=0; i<3; ++i) rgb.push(color.r,color.g,color.b);
    }
    function quad(a,b,c,d,tint,value=1) {
      tri(a,b,c,tint,value);
      tri(c,d,a,tint,value*.88);
    }
    // Loft head, beak, breast and rump together. The first two crown sections are the hooked bill.
    const anatomy = large ? [
      [-.906,.005,.046,.035],[-.834,.039,.113,.05],[-.65,.083,.161,.039],
      [-.567,.127,.223,.008],[-.455,.15,.261,-.048],[-.33,.139,.231,-.097],
      [-.19,.189,.208,-.157],[-.015,.207,.198,-.181],[.144,.193,.163,-.173],
      [.31,.148,.09,-.136],[.49,.089,.007,-.092],[.64,.018,-.046,-.067],
    ] : [
      [-.917,.002,.05,.046],[-.54,.161,.226,-.019],[-.175,.205,.198,-.151],
      [.17,.19,.147,-.155],[.595,.065,-.025,-.083]
    ];
    const sides = large ? 12 : 6;
    const rings = anatomy.map(([z,w,top,belly]) => Array.from({length:sides},(_,i) => {
      const a = i*2*PI/sides;
      return [w*Math.sin(a), (top+belly + (top-belly)*Math.cos(a))/2, z];
    }));
    for (let k=1; k<rings.length; ++k) {
      const a=rings[k-1], b=rings[k];
      for(let i=0;i<sides;++i) {
        const n=(i+1)%sides, d=Math.min(i,sides-i-1)/sides;
        const c=large && k<3 ? (d<.11?slate:dark) : d<.11?slate:d<.25?ink:dark;
        quad(a[i],b[i],b[n],a[n],c,1+.14*Math.sin(k*2+i));
      }
    }
    if (large) for (const s of [-1,1]) {
      tri([s*.14,.103,-.567],[s*.15,.15,-.484],[s*.15,.108,-.502],0x626266);
      tri([s*.123,.098,-.51],[s*.169,.068,-.36],[s*.18,-.014,-.255],blue);
    }

    // Each feather is split at its shaft, with a tapered tip and two different vane tones.
    function quill(root, tip, width, tint, span=1, curve=0) {
      const dx=tip[0]-root[0], dz=tip[2]-root[2], len=Math.hypot(dx,dz);
      function pt(t,w,lift) {
        const k=(w*width+curve*t*(1-t))/len;
        return [root[0]+t*dx-k*dz,root[1]+t*(tip[1]-root[1])+lift,root[2]+t*dz+k*dx];
      }
      const a=pt(0,-.38,0), b=pt(0,.45,0);
      const left=pt(.69,-.44,.005), right=pt(.66,.48,.005);
      if (!large) {
        tri(a,b,right,tint);
        tri(a,right,tip,tint,.86);
        tri(a,tip,left,tint);
        return;
      }
      const keel=pt(.61,0,.028), l=pt(.90,-.24,-.002), r=pt(.86,.32,-.002);
      tri(a,b,keel,tint,.93*span);
      tri(a,keel,left,tint,1.25*span);
      tri(b,right,keel,tint,.8*span);
      tri(left,keel,l,tint,span);
      tri(keel,right,r,tint,.7*span);
      tri(l,keel,tip,tint,.94*span);
      tri(keel,r,tip,tint,.61*span);
    }
    const tailStart=xyz.length, fan=large?4:2;
    for (let i=-fan;i<=fan;++i) {
      const f=i/fan;
      quill([f*.057,-.011,.343],[f*.293,-.083-.04*f*f,1.084-.15*Math.abs(f)],
        large?.104:.23, i%2?ink:slate, 1-.2*Math.abs(f));
    }
    if (large) for(let i=-2;i<=2;++i) {
      quill([i*.024,.047,.329],[i*.092,-.02,.795-.036*Math.abs(i)],.118,i%2?slate:ink);
    }
    const rightStart=xyz.length;

    if (large) {
      // Secondary feathers. The inner vanes overlap the tail; the outer ones meet the hand.
      for(let i=0;i<9;++i) {
        const t=i/8;
        quill([.142+.826*t,.066+.05*t,.105-.131*t],
          [.323+.818*t,.006+.028*t,.539-.075*t],.157,
          [ink,slate,slate][i%3],1-.17*Math.cos(i),.078);
      }
      const fingers=[
        [1.83,-.488,.005],[1.981,-.339,-.049],[1.988,-.144,-.073],
        [1.91,.045,-.092],[1.807,.192,-.091],[1.643,.323,-.068],
        [1.493,.397,-.038],[1.355,.442,-.014],[1.231,.463,.017],
      ];
      fingers.forEach(([x,z,y],i)=>{
        quill([1.016,.113+.018*Math.sin(.63*i),-.339+i*.045],[x,y,z],
          i<5?.178:.161, i%2?ink:slate,1.1-.18*Math.sin(i*2),-.14);
      });
      // Cross sections of the wing spar. Each one has a round nose, an arched top and a low keel.
      const sections = [
        [.093,-.252,.084, -.081,.154,.267,.05,.002],
        [.391,-.214,.121, -.049,.189,.242,.082,.045],
        [.714,-.262,.151, -.127,.21,.171,.109,.068],
        [WRIST,-.396,.14, -.249,.18,.106,.105,.06],
        [1.22,-.404,.091, -.266,.142,.037,.082,.044],
      ].map(([x,z,y,z1,y1,z2,y2,base])=>[[x,y,z],[x,y1,z1],[x,y2,z2],[x,base,z1]]);
      for(let j=1;j<sections.length;++j) {
        const a=sections[j-1], b=sections[j];
        for(let i=0;i<4;++i) {
          const n=(i+1)%4;
          quad(a[i],b[i],b[n],a[n],[blue,slate,ink,dark][i],j===2?1.08:.92);
        }
      }
      for (let i=0;i<7;++i) {
        const t=i/6;
        quill([.176+.718*t,.153+.053*Math.sin(t*2),-.046-.143*t],
          [.323+.789*t,.072+.044*t,.381-.116*t], .204, i%2===0?slate:blue,.95);
      }
      for (let i=0;i<5;++i) {
        quill([1.013,.174-.008*i,-.339+.086*i],
          [1.56-i*.069,.069,.333*i/4-.361+.278*i/4],.155,i%2?slate:blue);
      }
      // Short coverts break up the broad shoulder ridge.
      for(let j=0;j<9;j++){
        const u=j/8;
        quill([.15+.735*u,.17+.048*Math.sin(u*2.15),-.132-.141*u],
          [.27+.83*u,.158+.03*Math.sin(u*2.15),.104-.131*u],.139,j%2?slate:ink);
      }
    } else {
      // Small silhouettes share the same wrist pivot, with fewer primaries and no ornament.
      const a=[.08,.084,-.263], b=[.08,.021,.487], c=[WRIST,.15,-.406], d=[1.116,.013,.45];
      quad(a,b,d,c,ink);
      tri(a,c,[.59,.209,-.249],slate);
      tri(b,[.473,.012,.543],d,ink);
      const tips=[[1.84,-.484],[1.98,-.313],[1.99,-.135],[1.88,.065],[1.76,.22],[1.606,.338],[1.387,.445]];
      tips.forEach(([x,z],i) => quill([.926,.137-i*.015,-.317+i*.093],
        [x,-.066,z],.231,i%2?ink:dark));
    }
    const leftStart=xyz.length;
    for(let i=rightStart;i<leftStart;i+=3) {
      xyz.push(-xyz[i],xyz[i+1],xyz[i+2]);
      rgb.push(rgb[i],rgb[i+1],rgb[i+2]);
    }
    return {
      points:new Float32Array(xyz), colors:new T.Float32BufferAttribute(rgb,3),
      tailStart, rightStart, leftStart,
      material:large ? new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
        flatShading:true,emissive:0x050506,specular:0x151516,shininess:17}) :
        new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    };
  }

  const leader=sculpt(true), small=sculpt(false), all=[];
  function make(shape,id) {
    const body=new T.Group(), geometry=new T.BufferGeometry();
    const position=new T.BufferAttribute(shape.points.slice(),3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',position);
    geometry.setAttribute('color',shape.colors);
    geometry.boundingSphere=new T.Sphere(new T.Vector3(),2.5);
    const bird=new T.Mesh(geometry,shape.material);
    body.visible=id===0;
    body.add(bird);
    scene.add(body);
    all.push({id,body,shape,position,bird,offset:id*2.39996,rate:id ? 2.28+.33*Math.sin(id*43) : 1.91});
    return body;
  }
  const hero=make(leader,0);
  let moveGold;
  if(playerFlock){
    const model=hero.children[0];
    moveGold=attachGoldFeathers(model,SHOULDER);
    attachIronCirclet(model);
  }
  // Only the first rescued companion carries a permanent streak on the left wing.
  const guide=playerFlock?{...small,colors:small.colors.clone()}:small;
  if(playerFlock)for(let j=small.leftStart;j<small.points.length;j+=3){
    const t=T.MathUtils.smoothstep(-small.points[j],1.28,1.81);
    if(t>0)guide.colors.setXYZ(j/3,.94*t+.012,.58*t+.012,.204*t+.012);
  }
  const followers=Array.from({length:maxFollowers},(_,i)=>make(i===0?guide:small,i+1));
  const colors=[],smooth=T.MathUtils.smoothstep;
  let trails;
  // Cache each bird's own highlight so the whole flock can flare at once.
  function showReturn(geometry,id,shape,age,delay){
    if(age<0||age>=1.2){
      if(geometry.attributes.color!==shape.colors)geometry.setAttribute('color',shape.colors);
      return;
    }
    const attr=colors[id]??=shape.colors.clone().setUsage(T.DynamicDrawUsage);
    const base=shape.colors.array,lit=attr.array;
    const t=age-delay;
    for(let j=shape.rightStart;j<base.length;j+=3){
      const span=Math.abs(shape.points[j])*.5;
      const at=t-.23*span;
      const pulse=smooth(at,-.06,.055)*(1-smooth(at,.08,.38));
      const tip=smooth(span,.57,1)*smooth(t,.03,.24)*(1-smooth(t,.53,1.06));
      const sign=playerFlock&&id===1&&j>=shape.leftStart;
      lit[j]=base[j]+pulse*.68+tip;
      lit[j+1]=base[j+1]+pulse*(sign?.36:.57)+tip*(sign?.56:.85);
      lit[j+2]=base[j+2]+pulse*(sign?.09:.45)+tip*(sign?.16:.62);
    }
    attr.needsUpdate=true;
    if(geometry.attributes.color!==attr)geometry.setAttribute('color',attr);
  }
  function update(t,dive=0,joining=null,age=0,reduced=false,poses=null,signal=-1,reply=-1) {
    for(const {id,body,shape,position,bird,offset,rate} of all) {
      if (!body.visible) continue;
      const source=joining?.birds[id-1-joining.first];
      const pose=poses?.[id];
      const answering=id===1&&reply>=0&&reply<1.06;
      const light=answering?reply:pose?pose.light:source?age:id===1?signal:-1;
      showReturn(bird.geometry,id,shape,light,source?(id-1-joining.first)*.028:0);
      let d=dive,opening=0,unison=0;
      let beat=t*rate*2*PI+offset;
      if(pose){
        // Meet the first companion's upstroke, then return to independent wingbeats.
        const stroke=pose.stroke;
        d=pose.tuck;
        opening=stroke>=0?1-smooth(stroke,.26,.62):0;
        unison=smooth(stroke,0,.09)*(1-smooth(stroke,.6,1.62));
        const delta=(t-stroke)*rate*2*PI+offset+.93;
        const lead=Math.atan2(Math.sin(delta),Math.cos(delta))+stroke*(rate-1.65)*2*PI;
        beat-=unison*lead;
      }else if(source){
        // A rescued bird works its wings even if the leader is still diving.
        unison=1-smooth(age,.56,1.12);
        opening=reduced?0:1-smooth(age,.23,.39);
        d=dive*(1-unison)+opening*.62*(1-smooth(age,.065,.22));
        const shift=(t-age)*rate*2*PI+offset+1.25;
        beat-=unison*Math.atan2(Math.sin(shift),Math.cos(shift));
      }
      if(answering){
        const weight=smooth(reply,0,.11)*(1-smooth(reply,.67,.98));
        const phase=(t-reply)*rate*2*PI+offset+1.2;
        const delta=Math.atan2(Math.sin(phase),Math.cos(phase))+(rate-2.6)*reply*2*PI;
        beat-=weight*delta;
        unison=Math.max(unison,weight);
      }
      // Vary the length of the glides independently. The wrist trails the upper wing on each beat.
      const glide=smooth(Math.sin(t*2.13+offset-.9),-.35,.67);
      const force=Math.max(unison,glide)*(1-d)*(pose&&reduced?.72:1);
      const ripple=.048*Math.sin(2.7*t+offset);
      const arm=.12+ripple+(.405+.18*opening)*force*Math.sin(beat)+d*.059;
      const hand=-.102+ripple+(.70+.17*opening)*force*Math.sin(beat-.83)-d*.42;
      const sweep=.035*force*(1-Math.sin(beat-.42))+.894*d;
      const ax=Math.cos(arm)*(1-.51*d), ay=Math.sin(arm);
      const hx=Math.cos(hand)*Math.cos(sweep), hy=Math.sin(hand), hz=Math.cos(hand)*Math.sin(sweep);
      const pitch=.174*force*Math.cos(beat-.8)-.053*d;
      if(id===0&&moveGold)moveGold(d,ax,ay,pitch);
      const src=shape.points, dst=position.array;
      const tailLift=.042*Math.sin(t*2.1+offset)-.069*d-.058*force*Math.sin(beat-.24);
      bird.position.y=.017*Math.sin(2.5*t+offset)-.046*force*Math.sin(beat-.5);
      for(let i=shape.tailStart;i<shape.rightStart;i+=3) {
        dst[i]=src[i]*(1-.48*d);
        dst[i+1]=src[i+1]+(src[i+2]-.34)*tailLift;
      }
      const stride=shape.leftStart-shape.rightStart;
      for(let i=shape.rightStart;i<shape.leftStart;i+=3) {
        const armLength=Math.min(WRIST,src[i])-SHOULDER;
        const finger=Math.max(0,src[i]-WRIST);
        const x=SHOULDER+armLength*ax+finger*hx;
        const y=src[i+1]+armLength*ay+finger*hy+pitch*src[i+2]*(src[i]*.66);
        const z=src[i+2]+finger*hz+armLength*.327*d;
        dst[i]=x; dst[i+stride]=-x;
        dst[i+1]=dst[i+stride+1]=y;
        dst[i+2]=dst[i+stride+2]=z;
      }
      if(source&&age<.19){
        const blend=smooth(age,0,reduced?.19:.12);
        for(let i=0;i<dst.length;i++)dst[i]=source.pose[i]*(1-blend)+dst[i]*blend;
      }
      position.needsUpdate=true;
    }
    if(joining&&!reduced&&age<1.1){
      trails??=createWingTrails(scene,small);
      trails.trace(joining,age,followers);
    }else if(trails)trails.visible=false;
  }
  update(0,0);
  return {hero,followers,update};
}

// The centre jewel stays on the mantle. The two gold seams flex with the wings.
function attachGoldFeathers(body,shoulder){
  const T=THREE;
  const bronze=0xb48045,gold=0xe1b86c,light=0xffde98,edge=0xffebc0;
  const geo=new T.BufferGeometry(),coords=[],rgb=[],c=new T.Color();
  function face(a,b,d,hex){
    coords.push(...a,...b,...d);
    c.setHex(hex);
    for(let k=0;k<3;k++)rgb.push(c.r,c.g,c.b);
  }
  const quad=(a,b,c,d,col,col2=col)=>{face(a,b,c,col);face(c,d,a,col2);};
  function jewel(x,y,z,w,l){
    const a=[x-w,y,z],b=[x,y+.033,z-l],d=[x+w,y,z],e=[x,y-.035,z+l],o=[x,y+.044,z];
    face(a,b,o,light);face(o,b,d,edge);face(o,d,e,gold);face(e,a,o,bronze);
  }
  jewel(0,.217,.092,.056,.106);
  const firstWingVertex=coords.length/3;
  for(const s of [-1,1]){
    const marks=[[.098,.226,.151,.007],[.207,.229,.062,.055],[.278,.237,.049,.032],
      [.365,.251,.009,.091],[.426,.249,-.015,.048],[.471,.244,-.014,.079],
      [.543,.241,-.065,.031],[.69,.246,-.108,.074],[.748,.242,-.143,.03],
      [.839,.233,-.154,.028],[.949,.227,-.22,.012],[1.025,.208,-.296,.001]];
    for(let j=1;j<marks.length;j++){
      const [x,y,z,w]=marks[j-1], [X,Y,Z,W]=marks[j];
      quad([s*x,y,z-w],[s*X,Y,Z-W],[s*X,Y,Z+W],[s*x,y,z+w],
        j%4===0?bronze:light,j%3?gold:edge);
    }
    for(const [x,z,w,l] of [[.225,.069,.044,.165],[.357,.032,.061,.285],[.51,-.062,.071,.147],
      [.661,-.1,.041,.213],[.741,-.136,.035,.068],[.908,-.214,.035,.134]]){
      const a=[s*x,.254,z],b=[s*(x+.013),.249,z+w],m=[s*(x+.099),.215,z+l*.55];
      face(a,b,m,light);
      face(b,[s*(x+.073),.207,z+l*.52],m,bronze);
      face([s*(x+.073),.207,z+l*.52],m,[s*(x+.212),.173,z+l],gold);
    }
  }
  const pos=new T.Float32BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const item=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  item.frustumCulled=false;
  body.add(item);
  return (d,ax,ay,pitch)=>{
    for(let i=firstWingVertex;i<pos.count;i++){
      const j=i*3,x=coords[j],y=coords[j+1],z=coords[j+2],span=Math.abs(x);
      const len=span-shoulder;
      pos.setXYZ(i,Math.sign(x)*(shoulder+len*ax),y+len*ay+pitch*z*(span*.66),z+len*.327*d);
    }
    pos.needsUpdate=true;
  };
}

function attachIronCirclet(bird){
  const T=THREE,tau=2*Math.PI;
  const geometry=new T.BufferGeometry(),pos=[],rgb=[],c=new T.Color();
  function tri(p,q,r,tone){
    pos.push(...p,...q,...r);
    c.setHex(tone);
    for(let i=0;i<3;i++)rgb.push(c.r,c.g,c.b);
  }
  function quad(p,q,r,s,color,light=color){tri(p,q,r,color);tri(r,s,p,light)}
  const ink=0x090a0d,black=0x141419,iron=0x2c2d30,luster=0x515156,silver=0x969598;
  const point=(a,h,r)=>[r*Math.sin(a),h+.169,-.47+r*Math.cos(a)*.92];
  const profile=[[.140,0,black],[.17,.006,iron],[.18,.018,silver],[.174,.029,ink],
    [.171,.037,luster],[.171,.046,iron],[.177,.112,black],[.181,.121,luster],[.183,.13,iron],
    [.168,.136,silver],[.158,.126,black],[.145,.032,ink],[.14,0,ink]];
  for(let i=0;i<72;i++){
    const a=tau*i/72,b=tau*(i+1)/72;
    for(let j=1;j<profile.length;j++){
      const [r,h]=profile[j-1],[s,k,tone]=profile[j];
      const col=tone===silver&&i%6<3?luster:tone;
      quad(point(a,h,r),point(b,h,r),point(b,k,s),point(a,k,s),col,col);
    }
  }
  // Swept diamond leaves, interlocking ridges, projecting studs.
  function petal(a,y,lean,w,h,r){
    const lo=point(a,y,r),hi=point(a+lean,y+h,r+.005);
    const left=point(a+lean*.45-w,y+h*.43,r+.003),right=point(a+lean*.45+w,y+h*.43,r+.003);
    const mid=point(a+lean*.45,y+h*.51,r+.019);
    tri(lo,left,mid,ink);tri(left,hi,mid,luster);tri(mid,hi,right,iron);tri(mid,right,lo,black);
  }
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    petal(a,.027,0,.128,.121,.18);
    petal(a+.035,.044,.193,.085,.071,.18);
    petal(a-.035,.044,-.193,.085,.071,.18);
    petal(a+tau/24,.008,0,.066,.055,.182);
  }
  // Taper each stepped base to a needle and rake the side points outwards.
  function thorn(a,h,k,spread){
    const profile=[[0,1.16],[.037,1.09],[.064,.83],[.092,1.04],[.125,.82],[.235,.56],[1,0]];
    const tip=(t,j,r)=>{
      const theta=tau*j/6;
      const p=point(a,.102+h*t,.174+spread*t**1.26);
      p[0]+=Math.sin(theta+a)*k*r;p[2]+=Math.cos(theta+a)*k*r;
      return p;
    };
    for(let i=1;i<profile.length;i++){
      const [lo,r]=profile[i-1],[hi,s]=profile[i];
      for(let j=0;j<6;j++){
        const shade=(i===3||i===1)?luster:[black,ink,iron,black,luster,black][j];
        const p=tip(lo,j,r),q=tip(lo,j+1,r),v=tip(hi,j+1,s);
        tri(p,q,v,shade);
        if(s)tri(v,tip(hi,j,s),p,i===3?silver:shade);
      }
    }
  }
  [ .215,.132,.098,.217,.092,.163,.267,.165,.094,.204,.094,.141 ].forEach((h,i)=>{
    const a=tau*i/12-.058,main=h>.15;
    thorn(a,h,main?.036:.022,main?.082:.044);
    thorn(a+tau/24,.048+.023*Math.sin(i*3.1+1)**2,.013,.019);
  });
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  // Shrink around the top of the skull so the band still sits on the head.
  const scale=2/3;
  mesh.scale.setScalar(scale);
  mesh.position.set(0,.261,-.47).multiplyScalar(1-scale);
  bird.add(mesh);
}

// A short strip of the actual wingtip's last positions, in the leader's frame.
function createWingTrails(scene,shape){
  const T=THREE,steps=36,tips=10,vertices=tips*steps*2;
  const pos=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(vertices*4),4).setUsage(T.DynamicDrawUsage);
  const eye=new T.Vector3(),times=new Float32Array(steps),indices=[];
  let tip=shape.rightStart,previous=null;
  for(let i=tip;i<shape.leftStart;i+=3)if(shape.points[i]>shape.points[tip])tip=i;
  for(let i=0;i<tips;i++)for(let j=0;j<steps-1;j++){
    const k=2*(i*steps+j);
    indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',pos);geo.setAttribute('color',rgba);geo.setIndex(indices);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    transparent:true,depthWrite:false,forceSinglePass:true}));
  mesh.frustumCulled=false;
  scene.add(mesh);
  mesh.trace=(joining,t,flock)=>{
    const first=previous!==joining,smooth=T.MathUtils.smoothstep;
    previous=joining;
    const opacity=smooth(t,.04,.19)*(1-smooth(t,.54,1.1));
    if(first)times.fill(t);
    // Keep a full quarter-second of wing motion even at high frame rates in slow motion.
    const retain=times[0]-times[1]>=.24/(steps-2);
    if(retain)times.copyWithin(1,0);
    times[0]=t;
    for(let i=0;i<joining.birds.length;i++){
      const bird=flock[joining.first+i].children[0];
      bird.updateWorldMatrix(true,false);
      for(let side=0;side<2;side++){
        const k=(2*i+side)*steps*2;
        const j=tip+side*(shape.leftStart-shape.rightStart);
        eye.fromBufferAttribute(bird.geometry.attributes.position,j/3).applyMatrix4(bird.matrixWorld);
        const center=bird.parent.position;
        if(retain)pos.array.copyWithin(3*k+6,3*k,3*k+6*(steps-1));
        pos.setXYZ(k,eye.x,eye.y,eye.z);
        eye.lerp(center,.085);
        pos.setXYZ(k+1,eye.x,eye.y,eye.z);
        for(let s=0;s<steps;s++){
          const fade=opacity*(1-smooth(t-times[s],0,.24));
          if(first&&s>0)pos.array.copyWithin(3*k+s*6,3*k,3*k+6);
          rgba.setXYZW(k+2*s,1,.77,.29,fade);
          rgba.setXYZW(k+2*s+1,1,.28,.03,0);
        }
      }
    }
    geo.setDrawRange(0,joining.birds.length*12*(steps-1));
    pos.needsUpdate=rgba.needsUpdate=true;
    mesh.visible=true;
  };
  return mesh;
}

function buckleWing(points,side,twist,slip){
  const c=Math.cos(twist),s=Math.sin(twist);
  for(let j=0;j<points.length;j+=3){
    const span=side*points[j]-.34;
    if(span<=0)continue;
    const h=points[j+1]-.09;
    points[j]=side*(.34+span*c+h*s);
    points[j+1]=.09+h*c-span*s;
    points[j+2]+=.32*span*slip;
  }
}

function createStrandedRavens(parent, max=5, mirror=1) {
  const T=THREE, flock=createRavens(parent,Math.min(5,max)), birds=flock.followers;
  flock.hero.visible=false;
  // Offsets in world space, not a camera-facing formation. Centre the active subset on the catch.
  const poses=[
    [-1.98,.37,-.97, .98,-1, .24],
    [1.90,1.21,-.5, .92,1, 1.82],
    [-.33,-1.53,1.33, .93,1, 5.04],
    [-.62,2.94,-2.74, .88,-1, 4.68],
    [2.18,-2.11,2.72, .82,-1, 1.23]
  ];
  // A few loose, curved flight feathers tumble much more slowly than the birds.
  const vane=new T.BufferGeometry();
  vane.setAttribute('position',new T.Float32BufferAttribute([
    0,-.34,0, -.098,-.1,.015, .018,.013,.046, .066,-.14,0,
    -.052,.18,-.018, .093,.119,.012, .083,.335,-.072
  ],3));
  vane.setIndex([0,1,2,0,2,3,1,4,2,2,4,6,2,6,5,2,5,3]);
  const plumes=new T.InstancedMesh(vane,new T.MeshBasicMaterial({color:0x17171b,side:T.DoubleSide}),8);
  plumes.frustumCulled=false;
  plumes.count=0;
  parent.add(plumes);
  const stamp=new T.Object3D(), origins=Array.from({length:8},()=>new T.Vector3());
  let last=-1, lastCount=0;
  function shed(age,count) {
    const step=.44-.043*count;
    const newest=Math.floor((age-.065)/step);
    if(newest<last || count!==lastCount) last=-1;
    lastCount=count;
    plumes.count=0;
    for(let j=newest;j>=0 && j>newest-8;j--) {
      const t=age-.065-j*step;
      if(t>1.49) break;
      const i=(3*j+Math.floor(j/3))%count, side=poses[i][4], start=origins[j%8];
      if(j>last) {
        birds[i].updateMatrix();
        start.set(side*1.26,.035,.22).applyMatrix4(birds[i].matrix);
      }
      stamp.position.copy(start);
      stamp.position.x+=side*(.87*t+.26*Math.sin(6*t+j)*t);
      stamp.position.y+=t*(.44+t*(3.7+.93*Math.min(3,j*step)));
      stamp.position.z+=t*(.88*Math.sin(j*2.78)+.36*Math.sin(6*t));
      stamp.rotation.set(t*5.7+j,t*3.4-j*.9,t*4.26*side+j);
      stamp.scale.setScalar((.86+.14*Math.cos(j*5))*Math.min(1,t*13,(1.49-t)*2.7));
      stamp.updateMatrix();
      plumes.setMatrixAt(plumes.count++,stamp.matrix);
    }
    last=newest;
    plumes.instanceMatrix.needsUpdate=true;
  }
  function update(age,amount,breakAt,tilt=0,opening=null,arrival=0) {
    const n=Math.max(0,Math.min(amount|0,birds.length));
    let cx=0,cy=0,cz=0;
    for(let i=0;i<birds.length;++i) {
      birds[i].visible=i<n;
      if(i<n){cx+=poses[i][0]; cy+=poses[i][1]; cz+=poses[i][2];}
    }
    if(!n){plumes.count=0;last=-1;return;}
    const fall=age-breakAt;
    const stumble=opening?T.MathUtils.smoothstep(fall,-.09,.35):1;
    flock.update(age*1.08+arrival+Math.max(0,fall)*.19,0,null,0,false,null,-1,opening?.greeting);
    for(let i=0;i<n;i++) {
      const bird=birds[i], [x,y,z,size,dir,phase]=poses[i];
      const side=dir*mirror;
      const t=age*(3.21+.17*i)+phase+(mirror<0?1.64:0);
      // Failed recovery: one wing gives way, the body tips, then it tries to right itself.
      // A distinct failed wingbeat just as lift gives out. Stagger the roll within a flock.
      const beat=fall-.09*i;
      const falter=T.MathUtils.smoothstep(beat,-.08,.25)*(1-T.MathUtils.smoothstep(beat,.31,.85));
      const slip=Math.max(falter,(.32+.68*T.MathUtils.smoothstep(beat,.65,1.3))*Math.pow(.5+.5*Math.sin(t-1.69),4));
      const tumble=T.MathUtils.smoothstep(beat,.2,1.1);
      const twist=.125+.19*Math.sin(t*3.9)+.89*slip+.4*tumble;
      bird.position.set(x-cx/n+.44*Math.sin(t*.83)-side*.27*slip,
        y-cy/n+.34*Math.sin(t+.31)+.092*Math.sin(t*4.65)-.39*slip,
        z-cz/n+.42*Math.cos(.72*t+phase));
      bird.rotation.set(.46-.26*Math.sin(tilt)+.14*Math.sin(1.35*t)-.23*slip-(mirror<0?1.96:.15)*tumble,
        .31*Math.sin(.83*t+phase)+side*.29*slip,
        .29*Math.sin(1.2*t)-side*(.13+.91*slip+.59*tumble),'YXZ');
      if(opening){
        const turn=T.MathUtils.smoothstep(age,.6,2);
        bird.position.multiplyScalar(stumble);
        bird.rotation.set(
          (-.08+.17*Math.sin(Math.PI*T.MathUtils.smoothstep(age,3.7,breakAt)))*(1-stumble)+bird.rotation.x*stumble,
          -.31*(1-turn)+bird.rotation.y*stumble,
          -.4*(1-turn)+bird.rotation.z*stumble,'YXZ');
      }
      bird.scale.setScalar(opening?opening.scale:size);
      // The shared animation writes fresh local coordinates for each wing every frame.
      if(stumble)buckleWing(bird.children[0].geometry.attributes.position.array,side,twist*stumble,slip*stumble);
    }
    if(fall>0) shed(fall,n);
    else {plumes.count=0;last=-1;}
  }
  update.birds=birds;
  return update;
}
