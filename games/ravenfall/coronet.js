'use strict';
// Reconstruct both faces on a flared annulus. The texture coordinates are the
// orthographic projection of each 3D surface into the approved B artwork.
function makeCoronet(T,artwork){
  const tau=2*Math.PI,group=new T.Group();
  const surface=new T.Texture(artwork);
  surface.anisotropy=4;surface.needsUpdate=true;
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const rotation=.145,tilt=.197;
  const ca=Math.cos(rotation),sa=Math.sin(rotation),ct=Math.cos(tilt),st=Math.sin(tilt);
  const uv=(x,y)=>[(635+ca*x-sa*y)/1254,1-(841-sa*x-ca*y)/1254];
  const polar=(a,y,r)=>V(Math.sin(a)*r,y,Math.cos(a)*r);
  const uniforms={atlas:{value:surface},time:{value:0},turn:{value:0},shine:{value:0},night:{value:0},glint:{value:0},front:{value:0}};
  function metal(stamped=false){
    return new T.ShaderMaterial({
      side:T.DoubleSide,uniforms,alphaToCoverage:stamped,defines:stamped?{STAMP:1}:{},
      vertexShader:`
      varying vec2 tc;
      varying vec3 P,N,E;
      varying float alloy;
      attribute float k;
      attribute vec3 faceOn;
      uniform float front;
      void main(){
        tc=uv;P=mix(position,faceOn,front);alloy=k;
        vec4 mv=modelViewMatrix*vec4(P,1.);
        E=-mv.xyz;N=normalMatrix*normal;
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader:`
      uniform sampler2D atlas;
      uniform float time,turn,shine,night,glint;
      varying vec2 tc;
      varying vec3 P,N,E;
      varying float alloy;
      float band(float d,float width){float x=d/width;return exp(-x*x);}
      float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      void main(){
        vec3 eye=normalize(E),normal=normalize(N);
        vec3 r=reflect(-eye,normal);
        float f=pow(1.-clamp(abs(dot(eye,normal)),0.,1.),3.6);
        float lathe=sin(atan(P.z,P.x)*49.)*.02;
        float strip=r.x-.29*r.z+.15*r.y;
        float line=.48*band(strip+.63,.096)+.62*band(strip-.23,.038)+.29*band(r.y+.62+lathe,.057)
          +.29*band(r.y-.51,.21)*(.8+.2*r.x)+.14*band(r.z+.54,.07);
        float noise=hash(floor(P*320.));
        vec3 ivory=vec3(.98,.95,.878),silver=vec3(.86,.92,1.),amber=vec3(1.,.69,.274);
        float sweep=band(.99*P.x-.36*P.y+1.53-3.13*shine,.127);
        float ray=.99*P.x-.31*P.y+1.83-3.51*smoothstep(2.5,4.8,mod(time,9.7));
        float glintLine=glint*(band(ray,.048)+.39*band(ray,.21));
        #ifdef STAMP
          vec4 enamel=texture2D(atlas,tc);
          if(enamel.a<.17)discard;
          vec3 color=enamel.rgb;
          float edge=clamp(length(vec2(dFdx(color.r),dFdy(color.r)))*1.6,0.,1.);
          float shade=dot(color,vec3(.282,.624,.094));
          float gem=1.-smoothstep(.048,.092,distance(tc,vec2(.505,.527)));
          float side=smoothstep(.18,.82,turn);
          float roll=.5+.5*sin(3.7*P.x-1.61*P.z+time*.68);
          color*=1.+(roll-.5)*.19+.08*night;
          color+=mix(silver,ivory,roll)*(.036+edge*.34)*(line+.35*f)*(.44+turn);
          color+=mix(ivory,amber,gem)*sweep*(.10+.24*shade+.115*edge);
          color+=mix(silver,amber,.21+.61*gem)*glintLine*(.024+.27*shade+.24*edge+.041*line);
          color+=silver*night*edge*.14+amber*.18*gem*shade;
          color=mix(color,color*vec3(.58,.63,.69)+.064*line,.72*side);
          gl_FragColor=vec4(color,smoothstep(.18,.63,enamel.a));
        #else
          float l=.064+.049*normal.y+.37*f+line*.89+.045*(noise-.45);
          l*=.6+alloy*.61;
          vec3 color=mix(vec3(.025,.023,.025)+silver*l,
             amber*(.19+.91*l+line)+ivory*(.145+.45*line),smoothstep(.76,.91,alloy));
          color+=amber*.14*sweep+silver*night*(.02+.1*f);
          color+=mix(silver,amber,alloy)*glintLine*(.025+line*.13);
          gl_FragColor=vec4(color,1.);
        #endif
      }`
    });
  }
  const print=metal(true),black=metal(false);
  // Keep the artwork pinned to the metal as its tips line up. Leave the rim circular.
  const tips=[];
  const tipProgress=(tip,y)=>clamp((y-.292)/(tip.high-.292));
  const shellRadius=h=>1+.218*Math.max(0,h)+.241*smooth(h,.23,1.05);
  function shell(back){
    const positions=[],aligned=[],tex=[],faces=[],types=[];
    const nx=132,ny=64;
    for(let j=0;j<=ny;j++){
      const h=j/ny*(back?.267:1.585)-.026;
      const curve=shellRadius(h);
      const align=smooth(h,.04,.29);
      // Use the same base-to-apex path as the relief, including the lean of each tip.
      const row=[[-Math.PI/2,-Math.PI/2,h]];
      if(!back)for(const tip of tips){
        const u=tipProgress(tip,h);
        row.push([mix(tip.base,tip.tip,u),mix(tip.start,tip.end,u),
          tip.central?h:h+u*(tip.height-tip.high)]);
      }
      row.push([Math.PI/2,Math.PI/2,h]);
      let col=1;
      for(let i=0;i<=nx;i++){
        const a=(i/nx-.5)*Math.PI;
        const p=polar(a,h,curve);
        if(back)p.z*=-1;
        const v=ct*p.y+st*p.z;
        const relief=.007*Math.sin(24*a+.4)*(.5+.45*Math.sin(39*h));
        const b=1+relief;
        positions.push(p.x*b,p.y,p.z*b);
        while(a>row[col][0])col++;
        const [lo,left,y0]=row[col-1],[hi,right,y1]=row[col],f=(a-lo)/(hi-lo);
        const angle=mix(a,mix(left,right,f),align),y=mix(y0,y1,f),r=shellRadius(y)*b;
        aligned.push(Math.sin(angle)*r,y,Math.cos(angle)*r*(back?-1:1));
        tex.push(...uv(p.x*470,v*470));
        types.push(0);
        if(i&&j){
          const k=j*(nx+1)+i;
          faces.push(k-nx-2,k-nx-1,k,k-nx-2,k,k-1);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('faceOn',new T.Float32BufferAttribute(aligned,3));
    for(const [name,a,n] of [['position',positions,3],['uv',tex,2],['k',types,1]])g.setAttribute(name,new T.Float32BufferAttribute(a,n));
    g.setIndex(faces);g.computeVertexNormals();
    group.add(new T.Mesh(g,print));
  }
  // Solid swept rails, bezels, carved scallops, quills, and the relief of the spires.
  const positions=[],normals=[],types=[],frontal=[];
  let crest=null;
  function add(g,k){
    const p=g.attributes.position,n=g.attributes.normal,ix=g.index;
    for(let j=0,size=ix?ix.count:p.count;j<size;j++){
      const i=ix?ix.getX(j):j;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      positions.push(x,y,z);
      if(!crest)frontal.push(x,y,z);
      else{
        // Keep the thickness and facets of each forged tip, but align the feet
        // and tips pairwise around the pendant once the crown is face-on.
        const u=tipProgress(crest,y);
        const angle=mix(crest.base,crest.tip,u),target=mix(crest.start,crest.end,u);
        const height=mix(.292,crest.height,u);
        const radius=h=>shellRadius(h)-.027;
        const breadth=crest.central?2.7:1;
        frontal.push((x-Math.sin(angle)*radius(y))*breadth+Math.sin(target)*radius(height),
          height,z+Math.cos(target)*radius(height)-Math.cos(angle)*radius(y));
      }
      normals.push(n.getX(i),n.getY(i),n.getZ(i));types.push(k);
    }
    g.dispose();
  }
  function rail(y,r,thick,k){
    const g=new T.TorusGeometry(r,thick,10,168);
    g.rotateX(Math.PI*.5).translate(0,y,0);add(g,k);
  }
  rail(.005,.977,.029,.16);
  rail(-.016,.997,.009,.54);
  rail(-.019,.985,.0035,.85);
  rail(.043,.998,.012,.37);
  rail(.013,.948,.009,.49);
  const tube=(points,size,k,n=10)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(points),n,size,6,false),k);
  // The tips have asymmetrical heights. Keep their trailing ridges behind the painted edges.
  function spire(a,high,width,lean,rear){
    const verts=[],S=9,bottom=rear?.199:.292;
    const R=t=>1+.218*t+.241*smooth(t,.23,1.05);
    const profile=[[0,.76],[.14,.81],[.215,1.02],[.28,.78],[.55,.432],[.84,.131],[1,.005]];
    function point(t,w,k){
      const y=bottom+t*(high-bottom),ang=a+lean*t,phase=k*tau/S+.38*t;
      const depth=R(y)-(rear?.017:.027);
      const P=polar(ang,y,depth);
      const p=polar(phase+ang,0,w*width*(1+.23*Math.sin(3*phase)));
      P.add(p);return P;
    }
    for(let i=0;i<profile.length-1;i++){
      const [t,w]=profile[i],[t1,w1]=profile[i+1];
      for(let j=0;j<S;j++){
        const p=point(t,w,j),q=point(t,w,j+1),r=point(t1,w1,j+1),s=point(t1,w1,j);
        verts.push(p,q,r,p,r,s);
      }
    }
    const g=new T.BufferGeometry().setFromPoints(verts);g.computeVertexNormals();
    add(g,rear?.09:.12);
    if(high>.93)tube([point(.249,.82,2),point(.29,.95,3),point(.271,.86,3.5),point(.308,.82,4)],.003,.95,6);
  }
  // Coordinates are in the frontal plane of the B asset, at base and apex.
  for(const [u,h,width,from,side] of [[-515,552,.045,-449,-3],[-159,669,.052,-128,-1],[348,705,.049,226,1],[649,490,.038,536,3],[-326,455,.026,-283,-2],[45,460,.019,41,0],[443,427,.022,372,2]]){
    let y=h/470;
    const R=y=>1+.218*y+.241*smooth(y,.23,1.05);
    for(let k=0;k<9;k++)y=(h/470-st*Math.sqrt(Math.max(0,R(y)**2-(u/470)**2)))/ct;
    const ang=Math.asin(clamp(u/(470*R(y)),-.984,.984));
    const foot=Math.asin(clamp(from/(470*R(.292)),-.971,.971));
    const [base,tip,height]=[[0,0,1.53],[.255,.286,1.13],[.546,.59,.719],[.946,.966,.91]][Math.abs(side)];
    crest={base:foot,tip:ang,high:y-.055,start:Math.sign(side)*base,end:Math.sign(side)*tip,height,central:side===0};
    tips.push(crest);
    spire(foot,y-.055,width,ang-foot,false);
  }
  tips.sort((a,b)=>a.tip-b.tip);
  shell(false);shell(true);
  crest=null;
  for(let i=0;i<=10;i++){
    const a=Math.PI/2+Math.PI*i/10;
    spire(a,[.45,.54,.37,.47,.361,.414,.285,.453,.391,.502,.438][i],i%2?.047:.03,.018,true);
  }
  const lobes=24;
  for(let i=0;i<lobes;i++){
    const a=tau*i/lobes,da=tau/lobes;
    const q=(u,y,r)=>polar(a+da*u,y,r);
    const inner= Math.cos(a)>.01;
    if(inner){
      for(const side of [-1,1]){
        tube([q(0,.039,.981),q(.24*side,.057,.968),q(.42*side,.126,.97),q(.5*side,.204,1.02)],.014,.18);
        tube([q(0,.049,.965),q(.15*side,.09,.966),q(.26*side,.118,.972),q(.189*side,.154,.985),q(.114*side,.119,.99)],.009,.29);
      }
    }else{
      for(const side of [-1,1])tube([q(0,.134,1.021),q(.185*side,.22,1.047),q(.395*side,.236,1.08),q(.501*side,.34,1.09)],.016,.18);
    }
    for(const side of [-1,1]){
      const a0=side*.47;
      tube([q(0,.024,.95),q(a0*.4,.061,.95),q(a0*.76,.076,.958),q(a0,.129,.966)],.006,.28,8);
    }
    const v=new T.OctahedronGeometry(.016,0);
    v.scale(.74,1.72,1).translate(...q(0,.038,.946).toArray());add(v,i%6===0?.96:.44);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('faceOn',new T.Float32BufferAttribute(frontal,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('k',new T.Float32BufferAttribute(types,1));
  group.add(new T.Mesh(g,black));
  const gem=V(.068,.318,1.106);
  return {group,gem,uniforms,rotation,tilt};
}
