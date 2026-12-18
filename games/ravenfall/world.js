'use strict';
function buildAirspace(scene) {
  const T=THREE,PI=Math.PI;
  let seed=911;
  function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  const range=(a,b)=>a+(b-a)*random();
  const haze=new T.Color(0xe9e6e2),stormHaze=new T.Color(0x8b8a8e);
  const fog=new T.Color(0x9aafc9),stormFog=new T.Color(0x897c9b),dawnFog=new T.Color(0xf4e0c4);
  scene.fog=new T.FogExp2(fog,.013);
  const hemi=new T.HemisphereLight(0xf5f4f5,0x96939b,1.35);
  const sun=new T.DirectionalLight(0xfff9f3,1.8);
  sun.position.set(5,8,-5);scene.add(hemi,sun);

  // The distant skyline is a single matte. The towers, pennants and clouds
  // in front of it have their own world-space depth and motion.
  const image=document.getElementById('skyline'),skyline=new T.Texture(image);
  skyline.minFilter=T.LinearFilter;skyline.generateMipmaps=false;
  const loaded=()=>{skyline.needsUpdate=true;u.ready.value=1;};
  // A periodic fractal field supplies smaller scales of stone and mist.
  function field(){
    const size=256,field=new Float32Array(size*size),data=new Uint8Array(size*size*4);
    let gain=.52;
    for(let n=4;n<=256;n*=2){
      const grid=Float32Array.from({length:n*n},()=>random());
      for(let y=0;y<size;y++){
        const v=y*n/size,i=v|0;
        let t=v-i;t=t*t*(3-2*t);
        for(let x=0;x<size;x++){
          const u=x*n/size,j=u|0,b=(j+1)%n;
          let s=u-j;s=s*s*(3-2*s);
          const row=i*n,next=((i+1)%n)*n;
          field[y*size+x]+=gain*((grid[row+j]*(1-s)+grid[row+b]*s)*(1-t)+(grid[next+j]*(1-s)+grid[next+b]*s)*t);
        }
      }
      gain*=.52;
    }
    for(let i=0;i<field.length;i++){
      data[i*4]=Math.min(255,255*field[i]);data[i*4+1]=255*random();
      data[i*4+2]=Math.min(255,255*field[(i+10304)%field.length]);data[i*4+3]=255;
    }
    const tex=new T.DataTexture(data,size,size);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipMapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
    return tex;
  }
  const u={sky:{value:skyline},field:{value:field()},ready:{value:0},aspect:{value:1.6},roll:{value:0},
    storm:{value:0},liftLight:{value:0},dawn:{value:0},pitch:{value:0},flash:{value:0},mist:{value:0},fogTint:{value:new T.Color()},
    clearance:{value:0},clock:{value:0},distanceFlown:{value:0},descent:{value:0},yaw:{value:0},
    windowLens:{value:new T.Vector2(1,0)}};
  if(image.complete&&image.naturalWidth)loaded();
  else image.addEventListener('load',loaded,{once:true});
  const paletteCode=`
    uniform float storm,liftLight,dawn;
    vec3 airColor(vec3 source,vec2 screen){
      float light=dot(source,vec3(.24,.66,.10));
      vec2 axis=(screen-vec2(.50,.70))*vec2(1.77,1.);
      float shaft=exp(-dot(axis,axis)*8.);
      float horizon=smoothstep(.11,.71,screen.y);
      float value=clamp(.90*light+.08*horizon+.06*shaft,0.,1.);

      vec3 indigo=mix(vec3(.054,.075,.148),vec3(.21,.32,.49),smoothstep(.10,.81,value));
      vec3 blue=mix(indigo,vec3(.60,.76,.89),pow(clamp((value-.56)*2.27,0.,1.),1.57));
      float high=smoothstep(.856,1.,light);
      blue=mix(blue,vec3(1.,.866,.755),(.67*shaft+.15*horizon)*high);
      blue+=vec3(.10,.112,.122)*pow(clamp(light,0.,1.),13.)*(.30+.70*horizon);

      vec3 sky=blue;
      if(storm>.04){
        // Keep a lighter channel through the storm so the falling crows read in silhouette.
        float lane=1.-smoothstep(.07,.42,abs(screen.x-.5));
        vec3 plum=mix(vec3(.098,.070,.143),vec3(.44,.36,.51),smoothstep(.06,.64,value));
        vec3 crimson=mix(plum,vec3(.58,.252,.26),.70*(1.-lane)*smoothstep(.15,.68,value));
        vec3 stormLight=mix(vec3(.69,.46,.47),vec3(.73,.71,.80),lane);
        vec3 stormColor=mix(crimson,stormLight,smoothstep(.20,.72,value));
        stormColor+=.16*high;
        vec3 liftColor=mix(indigo,blue,.84);
        stormColor=mix(stormColor,liftColor,liftLight);
        sky=mix(blue,stormColor,smoothstep(.04,.86,storm));
      }
      if(dawn<=0.)return sky;

      vec3 morning=mix(vec3(.55,.62,.73),vec3(1.,.967,.884),smoothstep(.14,.92,value));
      morning=mix(morning,vec3(1.,.997,.956),.55*shaft*smoothstep(.57,.97,value));
      return mix(sky,morning,dawn);
    }`;
  const skyCode=paletteCode+`
    uniform sampler2D sky,field;
    uniform float aspect,roll,pitch,flash,mist,clearance,clock,distanceFlown,descent,yaw,ready;
    uniform vec3 fogTint;
    uniform vec2 windowLens;
    // Keep the skyline and tower haze aligned with the crown preview camera.
    vec2 skyUV(vec2 v){
      return (v-.5+vec2(0.,windowLens.y))/windowLens.x+.5;
    }
    vec3 heaven(vec2 v){
      vec2 q=v-.5;
      q.x*=aspect;
      q=mat2(1.,-roll,roll,1.)*q;
      q.x=q.x/1.77778-yaw*.34;
      q*=min(.932,1.64/aspect);
      q.y+=pitch;
      float ay=abs(q.y);
      if(ay>.38)q.y=sign(q.y)*(.38+.12*(1.-exp(-8.33*(ay-.38))));
      vec3 col=mix(vec3(.92,.91,.9),texture2D(sky,q+.5).rgb,ready);
      col=mix(col,vec3(dot(col,vec3(.27,.63,.10))),.52);
      col=mix(col,col*vec3(.51,.52,.55)+.055,storm)+flash*.43;
      float height=clearance+45.*(v.y-.5);
      float haze=mist*smoothstep(-150.,-34.,height)*(1.-smoothstep(-9.,12.,height));
      // Two scales of drifting mist at the foot of the distant skyline.
      vec2 p=vec2((v.x-.5)*aspect,v.y-.5+pitch);
      p.y-=.25*abs(p.x)+.085*sin(p.x*7.);
      vec2 f=p*vec2(.46,1.1)+vec2(.005*clock,.0012*distanceFlown-.003*descent);
      vec3 bank=texture2D(field,f).rgb;
      float w=.68*bank.r+.32*texture2D(field,2.3*f+.11*bank.b).b;
      float air=(1.-smoothstep(-.5,.2,p.y))*(1.-mist);
      col+=air*(w-.53)*.15;
      return mix(col,fogTint,haze);
    }
    float grain(){
      return texture2D(field,gl_FragCoord.xy/256.).g-.5;
    }`;
  const skyMat=new T.ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader:skyCode+`
      varying vec2 v;
      void main(){gl_FragColor=vec4(airColor(heaven(skyUV(v)),v)+grain()*.019,1.);}`
  });
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),skyMat);sky.frustumCulled=false;sky.renderOrder=-1000;scene.add(sky);

  // Material codes: cut stone, slate roofs, metal trim, cloth and rubble.
  const stone=new T.ShaderMaterial({
    uniforms:u,side:T.DoubleSide,
    vertexShader:`
      uniform float clock;
      attribute vec3 finish;
      varying vec3 surf,obj,world,normalW;
      varying vec4 clip;
      varying float height;
      void main(){
        surf=finish;
        obj=position;
        if(finish.y>2.5&&finish.y<3.5){
          float h=finish.z;
          float wave=clock*2.23+h*5.7+position.x*1.27;
          obj.z+=h*(.67*sin(wave)+.24*sin(2.64*wave+.9*cos(position.x)));
          obj.x+=h*(.24*sin(clock*1.5+h*4.)+.18*cos(wave*.65));
        }
        height=modelMatrix[3].y;
        world=(modelMatrix*vec4(obj,1.)).xyz;
        normalW=normal;
        clip=projectionMatrix*viewMatrix*vec4(world,1.);
        gl_Position=clip;
      }`,
    fragmentShader:skyCode+`
      varying vec3 surf,obj,world,normalW;
      varying vec4 clip;
      varying float height;
      void main(){
        vec2 screen=skyUV(clip.xy/clip.w*.5+.5);
        vec3 bg=heaven(screen);
        float d=clip.w;
        vec3 n=normalize(normalW);
        vec2 p=abs(n.y)>.72?obj.xz:vec2(abs(n.z)>abs(n.x)?obj.x:obj.z,obj.y);
        vec3 noise=texture2D(field,p*vec2(.23,.135)).rgb;
        vec3 fleck=texture2D(field,p*1.75).rgb;
        float tone=surf.x;
        if(surf.y<1.5){
          vec2 stone=p*(surf.y<.5?vec2(.66,1.58):vec2(2.45,3.85));
          stone.y+=.089*(noise.r+fleck.b-1.);
          stone.x+=floor(stone.y)*.57+.154*noise.b+.058*fleck.b;
          vec2 joint=abs(fract(stone)-.5);
          float seam=max(joint.x,joint.y);
          float stain=texture2D(field,p*vec2(1.13,.087)).b;
          float chip=smoothstep(.41,.86,.59*noise.b+.41*fleck.r);
          tone+=.073*(noise.b-.5)+.071*(fleck.r-.5)+.048*(fleck.g-.5);
          tone+=.041*(fract(sin(dot(floor(stone),vec2(16.12,42.31)))*4362.)-.5);
          tone-=.046*smoothstep(.468-.1*chip,.50,seam);
          tone+=.105*chip*smoothstep(.33,.45,seam)*(1.-smoothstep(.45,.5,seam));
          tone+=.053*chip-.046*smoothstep(.45,.78,stain);
        }else if(surf.y<2.5){
          tone+=.075*(fleck.g-.5);
        }else if(surf.y<3.5){
          tone+=.04*sin(obj.x*6.+clock+.2*obj.y)+.027*noise.r;
        }else tone+=.14*(noise.r-.5);
        vec3 col=max(.035,tone)*vec3(.965,.974,1.0);
        // Billowing banks of fog pass in front of stone at its actual depth.
        vec3 local=world+vec3(0.,-descent,-distanceFlown);
        vec2 f=vec2(local.x+.33*local.z,local.y-.12*local.x);
        vec3 bank=texture2D(field,f*vec2(.014,.026)+clock*vec2(.005,-.001)).rgb;
        float vapour=.56*bank.r+.29*bank.b+.15*texture2D(field,f*.093).r;
        float cloud=smoothstep(.38,.95,vapour-.009*world.y);
        float falloff=1.-exp(-pow(max(.0,d-10.)*.0116,1.58));
        float fog=clamp(falloff+(.172*cloud+.08*smoothstep(6.,39.,-world.y))*smoothstep(6.,38.,d),0.,1.);
        fog=max(fog,smoothstep(.42,.87,vapour-.024*obj.y-.30)*.70*smoothstep(7.,42.,d));
        fog=max(fog,smoothstep(99.,151.,d));
        fog=max(fog,smoothstep(45.,100.,world.y));
        fog=max(fog,smoothstep(51.,96.,-world.y));
        fog=max(fog,smoothstep(27.,48.,-obj.y));
        fog=max(fog,smoothstep(40.,76.,height));
        col=mix(col,bg,fog);
        col=mix(col,fogTint,mist*smoothstep(-92.,-22.,clearance));
        gl_FragColor=vec4(airColor(col,clip.xy/clip.w*.5+.5)+grain()*.026,1.);
      }`
  });
  const rubble=new T.DodecahedronGeometry(1,0).attributes.position;
  const spans=[];
  function district(side,x,w,top,style,bridge,banner,outer){
    // Merge each stretch of the city into one draw call, including the banner.
    const vertices=[],normals=[],finish=[];
    const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3();
    function face(p,q,r,s,tone,kind=0,wave=0,end=0){
      a.set(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
      b.set(r[0]-p[0],r[1]-p[1],r[2]-p[2]);
      n.crossVectors(a,b).normalize();
      const light=.94+.23*n.x+.34*n.y-.08*n.z+.18*Math.max(0,n.y);
      const v=tone*light;
      function corner(point,h){
        vertices.push(...point);normals.push(n.x,n.y,n.z);finish.push(v,kind,h);
      }
      corner(p,wave);corner(q,wave);corner(r,end);
      if(s){corner(r,end);corner(s,end);corner(p,wave);}
    }
    function rect(x,y,z,w,h,d,tone,kind=0){
      const l=x-w/2,r=x+w/2,f=z+d/2,k=z-d/2,t=y+h/2,g=y-h/2;
      const A=[l,t,f],B=[r,t,f],C=[r,t,k],D=[l,t,k];
      const E=[l,g,f],F=[r,g,f],G=[r,g,k],H=[l,g,k];
      face(A,B,C,D,tone+.065,kind);face(E,H,G,F,tone*.62,kind);
      face(E,F,B,A,tone,kind);face(H,E,A,D,tone,kind);
      face(F,G,C,B,tone,kind);face(G,H,D,C,tone,kind);
    }
    // The radius is measured to a facet. Keep a single mesh per district,
    // including the cut-through windows, roofs and flying buttresses.
    const signs=[-1,1];
    function taper(cx,y,cz,r,top,h,tone,kind=0,sides=4){
      const point=(i,R,H)=>{
        const theta=(2*i+1)*PI/sides,k=R/Math.cos(PI/sides);
        return [cx+k*Math.sin(theta),y+H,cz+k*Math.cos(theta)];
      };
      for(let i=0;i<sides;i++)
        face(point(i,r,0),point(i+1,r,0),point(i+1,top,h),top?point(i,top,h):null,tone,kind);
    }
    function finial(x,y,z,r,h){
      taper(x,y,z,r,.53*r,h*.17,.14,2,8);
      taper(x,y+h*.17,z,.99*r,.68*r,h*.08,.235,2,8);
      taper(x,y+h*.25,z,.56*r,0,h*.75,.09,2,8);
    }
    // Sculpted pointed arches. A dark inner reveal, sloping face, projecting
    // rim and stone joints follow the same curve on all four sides.
    function lancet(point,half,rise,sill,depth,trim,tone,full=true){
      const steps=outer?5:10;
      for(const sign of signs){
        function arc(i,w=0,k=0){
          const t=i/steps;
          return point(sign*(half+w)*(1-(1-t)**1.86),w-(rise+w)*t*(.67+.33*t),k);
        }
        for(let i=0;i<steps;i++){
          const a=arc(i),b=arc(i+1),shade=tone*(i%3===1?.94:1);
          if(full){
            const atCap=j=>point(sign*half*(1-(1-j/steps)**1.86),sill,0);
            face(a,b,atCap(i+1),atCap(i),shade);
          }
          face(a,arc(i,0,-depth),arc(i+1,0,-depth),b,tone*.44);
          if(trim){
            const edge=(j,s,k)=>arc(j,trim*s,trim*k);
            face(a,b,edge(i+1,.66,.63),edge(i,.66,.63),shade*.66,2);
            face(edge(i,.66,.63),edge(i+1,.66,.63),edge(i+1,1.17,.63),edge(i,1.17,.63),shade+.076,2);
            face(edge(i,1.17,.63),edge(i+1,1.17,.63),edge(i+1,1.55,0),edge(i,1.55,0),shade*.79);
          }
        }
      }
    }
    // Local coordinates (across, up, out) let all window tracery sit inside
    // the reveal, so the silhouettes hold when seen from the side or above.
    function windowFaces(x,y,z,r,fn){
      for(const sign of signs){
        fn((u,v,k)=>[x+u,y+v,z+sign*(r+k)],false,sign);
        fn((u,v,k)=>[x+sign*(r+k),y+v,z+u],true,sign);
      }
    }
    function rosette(point,y,r,thick){
      function ring(cx,cy,radius,band,steps){
        const pt=(i,r,k=0)=>point(cx+r*Math.sin(2*PI*i/steps),y+cy+r*Math.cos(2*PI*i/steps),k);
        for(let i=0;i<steps;i++){
          const a=pt(i,radius),b=pt(i+1,radius),c=pt(i+1,radius-band),d=pt(i,radius-band);
          face(a,b,c,d,.225,2);
          face(c,d,pt(i,radius-band,-thick),pt(i+1,radius-band,-thick),.085);
          face(a,b,pt(i+1,radius,-thick),pt(i,radius,-thick),.15);
        }
      }
      ring(0,0,r,r*.134,24);
      ring(0,0,r*.275,r*.103,10);
      for(let k=0;k<6;k++){
        const a=PI*k/3;
        ring(Math.sin(a)*.56*r,Math.cos(a)*.56*r,r*.316,r*.088,10);
      }
    }
    function lantern(x,y,z,w){
      const r=w*.288,h=.413*w,j=w*.116;
      rect(x,y+.02*w,z,2.28*r,.067*w,2.28*r,.122);
      for(const s of signs)for(const t of signs)
        rect(x+s*(r-j*.5),y+.5*h,z+t*(r-j*.5),j,h,j,.142);
      windowFaces(x,y+.342*w,z,r,pt=>lancet(pt,r-j,.224*w,.075*w,j,outer?0:w*.016,.156));
      if(!outer){
        // Bell hung inside the open lantern.
        taper(x,y+.108*w,z,w*.127,w*.078,w*.163,.079,2,8);
        taper(x,y+.271*w,z,w*.078,w*.024,.117*w,.096,2,8);
        taper(x,y+.088*w,z,w*.147,w*.123,.029*w,.192,2,8);
        taper(x,y+.063*w,z,.024*w,.034*w,.04*w,.066,2,8);
      }
      rect(x,y+h,z,w*.648,w*.052,w*.648,.122,2);
      rect(x,y+h+.033*w,z,w*.71,w*.026,w*.71,.202,2);
      // Kicked eaves and a concave roof, ending in a long iron needle.
      const roof=[[.04,.38],[.104,.323],[.292,.222],[.901,.026]];
      for(let i=1;i<roof.length;i++){
        const [lo,a]=roof[i-1],[hi,b]=roof[i];
        taper(x,y+h+lo*w,z,a*w,b*w,(hi-lo)*w,.139-.009*i,1);
        if(!outer)for(const s of signs)for(const t of signs){
          const rib=(r,v,k)=>[x+s*(r+k)*w,y+h+v*w,z+t*(r+.006)*w];
          face(rib(a,lo,-.01),rib(a,lo,.006),rib(b,hi,.006),rib(b,hi,-.01),.237,2);
        }
      }
      finial(x,y+h+.89*w,z,.059*w,w*.59);
    }
    function pinnacle(x,y,z,w){
      rect(x,y+.13*w,z,.163*w,.28*w,.163*w,.142);
      rect(x,y+.263*w,z,.207*w,.045*w,.207*w,.253);
      taper(x,y+.285*w,z,.102*w,.019*w,.475*w,.14,1);
      finial(x,y+.75*w,z,.032*w,.177*w);
    }
    function ruin(x,y,z,w,shade){
      // An uneven exposed core, with the springing of a collapsed arch.
      const course=w/7;
      for(const t of signs){
        for(let i=0;i<7;i++){
          const X=x+(i-3)*course,Z=z+t*w*.392;
          const h=w*(.076+.06*random()+.9*Math.pow((i+t*.47)/6,3));
          rect(X,y+h*.5,Z,course*.991,h,.22*w,shade*(.9+.23*random()));
          const k=course*.54;
          face([X-k,y+h,Z-w*.11],[X+k,y+h,Z-w*.11],
               [X+k*.81,y+h+w*.107,Z+w*.092],[X-k*.59,y+h+.011,Z+w*.114],.264,4);
        }
      }
      rect(x+w*.417,y+w*.275,z,w*.16,w*.55,w*.62,shade);
      rect(x+w*.413,y+w*.346,z,w*.205,w*.69,w*.18,shade);
      for(const dir of signs){
        const point=(t,k,back)=>[x+w*(.33-.9*t*t),y+w*(.52+.69*t+k),z+dir*w*(.4-back)];
        for(let i=0;i<(dir<0?6:4);i++){
          const a=i*.1,b=a+.1;
          face(point(a,0,0),point(b,0,0),point(b,.133,0),point(a,.123,0),shade);
          face(point(a,0,0),point(b,0,0),point(b,0,.143),point(a,0,.143),.07);
          face(point(a,.123,0),point(b,.133,0),point(b,.133,.143),point(a,.123,.143),.249);
        }
      }
    }
    // A bell tower, an open gallery, a many-spired chapel, a broken pier
    // and a fortified sentinel share stonework but have different sections.
    const FLAT=0,BELL=1,GALLERY=2,CHAPEL=3,RUIN=4,KEEP=5;
    function tower(x,y,z,w,style){
      const broken=style===RUIN,solid=style===KEEP;
      const tracery=!outer&&(style===GALLERY||style===CHAPEL);
      const shade=range(.133,.204),r=w*.5,post=w*(tracery?.172:solid?.32:style===BELL?.276:.228);
      const gap=r-post,b=y-w*(solid?.75:tracery?.367:.467),rise=w*(tracery?1.12:solid?.62:.84);
      const base=b-w*(solid?1.76:tracery?3.74:style===FLAT?4.71:2.99);
      const bottom=y-75,half=r-post*.5;
      for(const i of signs)for(const j of signs){
        const X=x+i*half,Z=z+j*half;
        rect(X,(base+b)/2,Z,post,b-base,post,shade);
        if(!outer){
          // Vertical clustered shafts spread out into stepped stone feet.
          const cap=y-w*(tracery?.154:.21),h=cap-base;
          const rib=w*(solid?.163:.095),k=r-rib*.57;
          for(let q=0;q<2;q++){
            const span=q?.69:1,hi=cap-(q?.157*w:0),ao=q?.034:-.025;
            const xc=x+i*(k+.012*w*q),zc=z+j*(k+.012*w*q);
            const out=r+(.009+q*.028)*w;
            rect(xc,hi-h*.5,z+j*out,rib*span,h,.056*w,shade+ao);
            rect(x+i*out,hi-h*.5,zc,.056*w,h,rib*span,shade+ao);
          }
          const cornice=(yy,s,a,c)=>rect(X,yy,Z,post*s,a*w,post*s,c,2);
          cornice(b-rise,1.09,.052,shade+.031);
          cornice(cap-.11*w,1.12,.083,.109);
          cornice(cap-.052*w,1.22,.044,.205);
          cornice(base+.13*w,1.2,.24,shade*.88);
          const offset=rib*.68;
          taper(x+i*(r-.021*w),base+.255*w,z+j*(r-.021*w),offset,.018*w,w*.27,shade);
        }
      }
      windowFaces(x,b,z,r,(pt,axis,sign)=>{
        lancet(pt,gap,rise,w*.045,post,outer?0:w*.036,shade);
        if(outer)return;
        const bar=(u,top,h,width,d,k,c)=>{
          const [X,Y,Z]=pt(u,top-h/2,k);
          rect(X,Y,Z,axis?d:width,h,axis?width:d,c);
        };
        for(const s of signs)bar(s*(gap+w*.033),-rise,b-rise-base,.046*w,.043*w,0,shade+.037);
        if(tracery){
          const yy=-w*.672,rad=gap*.469;
          const narrow=(u,v,k)=>pt(u,v,k-w*.021);
          for(const s of signs){
            const q=(u,v,k)=>narrow(u+s*gap*.526,v+yy,k);
            lancet(q,rad,.39*w,.027*w,w*.062,.018*w,shade+.047,false);
          }
          if(!axis&&sign>0)rosette(narrow,-.433*w,.185*w,.042*w);
          else {
            for(const i of signs){
              const high=narrow(i*.134*w,-.515*w,0);
              face(narrow(i*.183*w,-.456*w,0),narrow(0,-.71*w,0),narrow(0,-.611*w,0),high,.184);
            }
          }
          bar(0,yy-.361*w,b+yy-.361*w-base,.059*w,.093*w,-.049*w,shade+.021);
          bar(0,yy-.366*w,.07*w,.103*w,.128*w,-.038*w,.219);
        }
      });
      rect(x,(y+b)/2,z,w,y-b,w,shade);
      if(!broken){
        const cornice=(h,width,depth,c)=>rect(x,y+w*h,z,width*w,w*depth,width*w,c);
        cornice(-.185,1.066,.096,shade*.73);
        cornice(-.128,1.105,.029,.222);
        cornice(-.098,1.07,.038,.095);
        if(!outer){
          for(const sign of signs)for(let k=-4;k<=4;k++){
            rect(x+k*.12*w,y-w*.101,z+sign*.528*w,.059*w,.083*w,.085*w,shade);
            rect(x+sign*.528*w,y-w*.101,z+k*.12*w,.085*w,.083*w,.059*w,shade);
          }
        }
        cornice(-.056,1.16,.056,shade+.042);
        cornice(-.022,1.206,.037,.109);
        if(outer)cornice(.011,1.228,.045,.293);
        else{
          // Individually cut capstones, stepped and slightly chipped.
          for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
            const h=w*range(.034,.044);
            rect(x+i*.244*w,y+h*.5,z+j*.244*w,.243*w,h,.243*w,range(.276,.382));
          }
        }
      }
      const ledge=y+.039*w;
      if(style===BELL||style===CHAPEL)lantern(x,ledge,z,w*(style===BELL?.94:1.24));
      if(tracery)for(const i of signs)for(const j of signs)
        pinnacle(x+i*.482*w,ledge,z+j*.482*w,w*(style===CHAPEL?1:.64));
      if(broken)ruin(x,y,z,w,shade);
      if(solid){
        for(let i=-1;i<=1;i++)for(const s of signs){
          rect(x+i*.294*w,ledge+w*.084,z+s*.48*w,.181*w,.17*w,.145*w,shade);
          rect(x+s*.48*w,ledge+w*.084,z+i*.294*w,.145*w,.17*w,.181*w,shade);
        }
      }
      const mid=.5*(base+bottom),h=base-bottom;
      rect(x,mid,z,w*.934,h,w*.934,shade*.81);
      if(!outer){
        rect(x,base,z,w*1.12,.077*w,w*1.12,.206);
        rect(x,base-.096*w,z,w*1.06,.11*w,w*1.06,.102);
        for(const i of signs)for(const j of signs){
          const X=x+i*w*.431,Z=z+j*w*.431;
          rect(X,mid,Z,w*.177,h,w*.177,shade);
          rect(X+i*.039*w,mid,Z+j*.039*w,w*.14,h,w*.14,shade+.023);
        }
        windowFaces(x,base-w*.341,z,w*.469,(pt,axis)=>{
          for(const i of [-1,0,1]){
            const pos=i*w*.196,v=pt(pos,-h*.5,0);
            rect(...v,axis?.064:w*.103,h,axis?w*.103:.064,.068,2);
            face(pt(pos-.052*w,0,.034),pt(pos+.052*w,0,.034),pt(pos,.158*w,.034),null,.092,2);
          }
        });
      }
    }
    function crossing(x,y,z,span,w){
      const r=span*.5,d=w*.337;
      rect(x,y+.676,z,span,1.35,d*2,.169);
      rect(x,y+1.291,z,span,.32,d*2.21,.098);
      rect(x,y+1.51,z,span,.131,d*2.36,.206);
      const rise=span*.49;
      for(const s of signs){
        const pt=(u,v,k)=>[x+u,y+v,z+s*(d+k)];
        lancet(pt,r,rise,.095,d,.254,.161);
        for(let i=-4;i<=4;i++){
          const t=i*.111,mid=x+t*span;
          rect(mid,y+1.842,z+s*d,.287,.64,.332,.163);
          rect(mid,y+2.174,z+s*d,.365,.091,.426,.213);
          rect(mid,y+.63,z+s*d,.205,1.12,.155,.197);
        }
        rect(x,y+2.103,z+s*d,span,.142,.178,.188);
      }
    }
    function flag(x,y,z,w){
      const len=w*.725,h=w*2.24;
      const mid=x-side*(w*.48+len*.49);
      rect(mid,y,z,len*1.12,.086,.091,.083,2);
      rect(x-side*w*.511,y,z,.232,.28,.29,.152,2);
      rect(mid-side*.497*len,y,z,.164,.173,.164,.157,2);
      const width=.686*len;
      for(const i of [-1,0,1])rect(mid+i*.446*width,y-.142,z,.08,.289,.073,.105,2);
      const N=24,rows=12;
      const pt=(i,v)=>{
        const u=i/N;
        const tail=.13*Math.sin(u*9)+.065*Math.sin(u*36)+.103*Math.cos(u*16);
        const t=v-Math.pow(v,4)*(.15+tail+.16*Math.sin(i*2.62)**8+.32*Math.sin(i*.343)**18);
        return [mid+(u-.5)*width-side*t*(.67+u*.4),y-.24-.19*Math.sin(PI*u*2)-h*t,
          z+.137*Math.sin(u*PI*6+t*1.6)+.08*t];
      };
      for(let i=0;i<N;i++)for(let j=0;j<rows;j++){
        if((i===8&&j>=7)||(i===18&&j>=9)||(i===2&&j===8)||(i===21&&j===6))continue;
        const p=j/rows,q=(j+1)/rows;
        face(pt(i,p),pt(i+1,p),pt(i+1,q),pt(i,q),.074,3,p,q);
      }
    }
    tower(x,top,0,w,style);
    if(banner)flag(x,top-w*(style===RUIN?.17:.61),w*.46,w);
    if(bridge){
      const dx=side*(w+bridge),y=top-w*.64;
      tower(x+dx,top+range(-1,6),0,w,style===BELL?FLAT:BELL);
      crossing(x+dx/2,y,0,bridge,w);
    }
    if(!outer){
      const cluster=range(8,18);
      for(let k=0;k<4;k++){
        const scale=k===0?range(.65,1.18):range(.125,.55);
        const tx=side*range(11.45,17.2),ty=top-cluster+range(-6,2),tz=range(-5,6);
        const pt=i=>{
          const a=rubble.getX(i),b=rubble.getY(i),c=rubble.getZ(i);
          return [tx+scale*(a+.24*b),ty+scale*(.65*b-.21*c+.13*a),tz+scale*(c-.17*a+.2*b)];
        };
        for(let j=0;j<rubble.count;j+=3)face(pt(j),pt(j+1),pt(j+2),null,.197,4);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('finish',new T.Float32BufferAttribute(finish,3));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    // Reserve the full excursion of the animated cloth in the culling box.
    if(banner)g.boundingBox.expandByVector(new T.Vector3(.43,0,.92));
    return new T.Mesh(g,stone);
  }

  // The two closer banks frame the launch. The outer, higher line breaks up
  // the skyline. All towers remain outside the playable corridor.
  const layout=[
    // forward, lateral, roof elevation, breadth, roof kind, arch span, pennant
    [7,-17,1,5.4,4,0,true],[20,19,-11,5.7,1,10],
    [37,-19,-9,4.4,3,12],[49,15.3,3,4.3,0,0,true],
    [67,-17,1,5.5,5,0,true],[81,19,-7,5.1,2,9],
    [98,-20,6,4.7,2,0],[108,18.6,7,4.2,4,0,false],
    [118.5,-17.58,3.4,6.1,4,0,true],[133,-15.25,-6.1,5.47,1,12],
    [129,19.2,-2,5.25,2,0,false],[145,18.1,-6,4.7,0,0,true],
    [158,-18,3,4.63,3,0,false],[174,19,-14,4.4,4,13],
    [185,-15,-19,5.36,1,9],[200,17,4,4.1,5,0],
    [216,-18,-1,4.4,2,0],[228,16,-13,4.9,4,0,true],
    [243,-16.6,5,5.1,0,0,true],[257,17,-4,4.7,1,10],
    [273,-17,-13,4.8,5,10],[284,15,8,4.1,3,0,true]
  ];
  for(let i=0;i<24;i++)layout.push([i*12,(i%2?1:-1)*range(33,61),range(-9,26),range(4,6.7),i%3===0?1:i%5===1?5:0,0,false,true]);
  for(const [z,x,top,w,kind,bridge,pennant,outer] of layout){
    const s=district(Math.sign(x),x,w,top,kind,bridge,pennant,outer);
    // After descending, fly between lower roofs instead of through a floor.
    for(let row=0;row<3;row++){
      const obj=row?s.clone():s;
      spans.push({s:obj,z:z+1206,level:144+row*93});
      scene.add(obj);
    }
  }
  // The near wisps and distant dust share a draw call. RGBA lets the far end of each trail fade.
  const ambient=760,n=ambient+180,xyz=new Float32Array(n*6),rgba=new Uint8Array(n*8).fill(255);
  const dust=new T.BufferGeometry(),grains=[];
  for(let i=0;i<n;i++){
    const span=i<ambient?74:42;
    grains.push([range(-22,22),range(0,span),range(0,span),range(.2,1.2),span]);
  }
  dust.setAttribute('position',new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));
  dust.setAttribute('color',new T.BufferAttribute(rgba,4,true).setUsage(T.DynamicDrawUsage));
  const silk=new T.LineBasicMaterial({color:0xeeeeee,vertexColors:true,transparent:true,depthWrite:false});
  const air=new T.LineSegments(dust,silk);air.frustumCulled=false;scene.add(air);
  // Thin screen-space ribbons stay legible on GPUs that only draw 1px lines.
  // Spread their exits around the perimeter, leaving the middle for the birds.
  const rays=new T.BufferGeometry(),exits=[],uv=[],indices=[];
  for(let i=0;i<44;i++){
    const side=i%2?1:-1,edge=i<32;
    const along=edge?((i>>1)+range(.08,.92))/8-1:side*range(.42,.97);
    for(let j=0;j<4;j++){
      exits.push(edge?side:along,edge?along:(i%4<2?1:-1),i*.618034%1);
      uv.push(j&1,j>>1);
    }
    const k=i*4;
    indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  rays.setAttribute('position',new T.Float32BufferAttribute(exits,3));
  rays.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  rays.setIndex(indices);
  const streaks=new T.Mesh(rays,new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    uniforms:{focus:{value:new T.Vector2()},screen:{value:new T.Vector2()},travel:{value:0},strength:{value:0}},
    vertexShader:`uniform vec2 focus,screen;uniform float travel,strength;
    varying vec2 v;varying float fade;
    void main(){
      float seed=position.z,weight=fract(seed*13.7);
      float t=fract(seed+travel*(.75+.4*fract(seed*7.1)));
      float start=mix(.48+.12*seed,1.03,t*(.46+.54*t));
      float len=(.17+.23*weight)*(.43+.57*strength)*(.76+.52*t);
      vec2 ray=position.xy-focus;
      vec2 normal=normalize(vec2(-ray.y,ray.x)*screen.yx);
      float width=(1.45+2.9*weight)*(.27+.73*uv.x);
      vec2 p=focus+ray*(start+uv.x*len)+normal*(uv.y*2.-1.)*width/screen;
      gl_Position=vec4(p,0.,1.);
      v=uv;
      fade=strength*smoothstep(0.,.18,t)*(1.-smoothstep(.77,1.,t))*(.48+.38*weight);
    }`,
    fragmentShader:`varying vec2 v;varying float fade;
    void main(){
      float a=smoothstep(0.,.74,v.x)*(1.-smoothstep(.81,1.,v.x));
      gl_FragColor=vec4(1.,1.,1.,fade*a*(1.-smoothstep(.15,1.,abs(2.*v.y-1.))));
    }`
  }));
  streaks.frustumCulled=false;streaks.renderOrder=100;scene.add(streaks);
  const wrap=(v,period)=>v-period*Math.floor(v/period);
  // Long banks lie between districts, loose streamers graze the parapets,
  // and denser clouds fill the ravine. All are depth-tested against masonry.
  function cloudSea(){
    const layers=[];
    // Keep the sheets perpendicular to the road and between the rows of
    // masonry, even when the player looks down. No tower is sliced by mist.
    const gaps=[1,13,28,43,57,74,89,103,113,124,139,151,166,180,192,208,222,235,250,265,279,293];
    function add(x,y,z,width,height,slope,opacity){
      const target=wrap(z,296);
      const slot=gaps.reduce((a,b)=>Math.abs(a-target)<Math.abs(b-target)?a:b);
      layers.push({x,y,z:slot,width,height,slope,opacity,seed:random()*53});
    }
    for(const s of [-1,1]){
      for(let i=0;i<14;i++){
        const z=i*296/14+range(-6,6);
        add(s*range(14,23),range(-22,-13),z,range(29,48),range(10,16),s*range(.23,.66),range(.55,.91));
        add(s*range(10,21),range(-33,-24),z+9,range(28,51),range(13,22),s*range(.06,.36),range(.68,.96));
        add(s*range(13,21),range(-9,1),z+5,range(24,42),range(3.3,7.6),s*range(.17,.59),range(.19,.41));
        add(s*range(35,48),range(-7,7),z-4,range(45,69),range(15,29),s*range(.23,.57),range(.41,.82));
      }
      for(let i=0;i<10;i++){
        const z=i*29.6+range(-6,6);
        add(s*range(8,19),range(-52,-38),z,range(39,58),range(17,27),s*range(.21,.43),1);
        add(s*range(15,25),range(-62,-51),z+15,range(35,61),range(11,24),s*range(.11,.48),.94);
      }
    }
    // Pockets of vapor between the front buttresses and the higher chapels.
    add(-14,-17,124,32,12,-.44,.89);
    add(17,-18,124,35,13,.47,.94);
    add(28,-8,139,43,15,.26,.83);
    add(15,-15,152,42,13,.56,1);
    add(-20,-6,144,42,11,-.26,.87);
    add(-11,-42,176,35,17,-.42,.95);
    add(21,-34,161,47,19,.28,.94);
    const plane=new T.PlaneGeometry(1,1),geo=new T.InstancedBufferGeometry();
    geo.index=plane.index;
    geo.setAttribute('position',plane.getAttribute('position'));
    const center=new T.InstancedBufferAttribute(new Float32Array(layers.length*4),4).setUsage(T.DynamicDrawUsage);
    const shape=new T.InstancedBufferAttribute(new Float32Array(layers.length*4),4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('centerAge',center);geo.setAttribute('sizeSlope',shape);
    const mat=new T.ShaderMaterial({
      uniforms:u,transparent:true,depthWrite:false,
      vertexShader:`
        attribute vec4 centerAge,sizeSlope;
        varying vec2 local;
        varying float seed,density;
        varying vec3 screen;
        void main(){
          vec3 v=centerAge.xyz;
          float tilt=sizeSlope.z;
          vec2 q=position.xy*sizeSlope.xy;
          v.xy+=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*q;
          gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
          screen=gl_Position.xyw;
          local=position.xy*2.;
          seed=centerAge.w;
          density=sizeSlope.w;
        }`,
      fragmentShader:paletteCode+`
        uniform sampler2D field;
        uniform float clock,mist,flash,aspect;
        uniform vec2 windowLens;
        varying vec2 local;
        varying float seed,density;
        varying vec3 screen;
        void main(){
          vec2 xy=(screen.xy/screen.z+vec2(0.,2.*windowLens.y))/windowLens.x;
          vec2 p=local;
          float d=dot(p,p);
          if(d>=1.)discard;
          float t=clock*.007;
          vec2 uv=p*vec2(.659,.331)+vec2(seed+t,.631*seed-t*.34);
          vec2 warp=texture2D(field,uv*.76).rb-.5;
          vec2 v=uv+warp*.136;
          vec2 n=texture2D(field,v*1.73+vec2(.36*t,t*.45)).rb-.5;
          vec2 m=texture2D(field,3.79*v+.08*n-vec2(.67*t,0.)).rb-.5;
          vec2 curl=texture2D(field,7.66*v+.22*m+vec2(.22*t,.43*t)).rb-.5;
          float w=warp.x*.52+n.x*.32+m.y*.23+.12*m.x+.09*curl.x;
          float body=.50-1.12*d+1.93*w+.12*warp.y;
          float rim=smoothstep(-.37,.28,body);
          float volume=.67*rim+.33*smoothstep(-.12,.65,body);
          float light=clamp(.63+.66*p.y+.71*warp.y+1.1*n.y+.67*m.x+.28*curl.y-.32*body+.24*(1.-rim),0.,1.);
          vec3 tint=mix(vec3(.696,.693,.707),vec3(1.,.985,.977),light);
          tint=mix(tint,tint*vec3(.53,.53,.566)+.05,storm)+flash*.42;
          // Preserve the clear shaft of light around the falling pair.
          float side=smoothstep(.14,.64,abs(xy.x)*min(aspect,1.7));
          float path=max(side,.66*smoothstep(.15,.91,-xy.y));
          float alpha=volume*density*(1.-smoothstep(.58,1.,d))*(.061+.939*path)*smoothstep(7.,20.,screen.z);
          gl_FragColor=vec4(airColor(tint,screen.xy/screen.z*.5+.5),clamp(alpha*(1.-mist),0.,.98));
        }`
    });
    const banks=new T.Mesh(geo,mat);
    banks.frustumCulled=false;banks.renderOrder=-20;scene.add(banks);
    const visible=[],depthOrder=(a,b)=>a.cz-b.cz;
    return function drift(m,drop,time,camera){
      const view=camera.matrixWorldInverse.elements,proj=camera.projectionMatrix.elements;
      const smooth=T.MathUtils.smoothstep;
      visible.length=0;
      for(const l of layers){
        const z=39-wrap(l.z+1206-m+39,296);
        const y=41-wrap(144-drop-l.y+41,133)+1.13*Math.sin(time*.112+l.seed);
        if(z< -133||y>39||z>6||y< -89)continue;
        const x=l.x+1.96*Math.sin(time*.157+l.seed);
        const depth=-(view[2]*x+view[6]*y+view[10]*z+view[14]);
        if(depth< -4||depth>126)continue;
        const horizontal=view[0]*x+view[4]*y+view[8]*z+view[12];
        if(Math.abs(horizontal)>depth/proj[0]+l.width*.83)continue;
        const vertical=view[1]*x+view[5]*y+view[9]*z+view[13];
        if(Math.abs(vertical)>depth/proj[5]+l.width*.75)continue;
        l.cx=x;l.cy=y;l.cz=z;
        l.fade=smooth(depth,-4,14)*(1-smooth(depth,73,126))*smooth(y,-89,-69)*
          (1-smooth(y,17,39))*(1-smooth(z,-6,6))*smooth(z,-133,-109);
        visible.push(l);
      }
      visible.sort(depthOrder);
      for(let i=0;i<visible.length;i++){
        const l=visible[i];
        center.setXYZW(i,l.cx,l.cy,l.cz,l.seed);
        shape.setXYZW(i,l.width,l.height,l.slope,l.opacity*l.fade);
      }
      center.needsUpdate=shape.needsUpdate=true;
      geo.instanceCount=visible.length;
    };
  }
  const drift=cloudSea();
  const frustum=new T.Frustum(),vp=new T.Matrix4(),bounds=new T.Box3();
  let bottomM;
  return function moveSpace(m,time,pitch,storm,aspect,bank,drop,down,forward,boost,camera,rush=0,ascent=0,thrust=0){
    const u=skyMat.uniforms;
    u.aspect.value=aspect;u.roll.value=bank;u.storm.value=storm;
    u.clock.value=time;u.distanceFlown.value=m;u.descent.value=drop;
    u.windowLens.value.set(camera.zoom,camera.projectionMatrix.elements[9]*.5);
    u.yaw.value=camera.rotation.y;
    u.pitch.value=.09-.33*Math.tanh(pitch*1.4);
    u.flash.value=storm*Math.pow(Math.max(0,Math.cos(time*1.8)),56)*(.55+.4*Math.cos(time*33));
    const smooth=T.MathUtils.smoothstep,speed=Math.max(1,Math.hypot(down,forward));
    const clearance=ascent+camera.position.y-CLOUD_TOP;
    const mist=smooth(ascent,0,26)*(1-smooth(clearance,14,36));
    const inCloud=mist*smooth(clearance,-94,-15);
    u.dawn.value=smooth(clearance,-18,29);
    u.liftLight.value=smooth(ascent,9,76);
    u.fogTint.value.copy(haze).lerp(stormHaze,T.MathUtils.clamp(storm+pitch*.14,0,1)).convertLinearToSRGB();
    scene.fog.color.copy(fog).lerp(stormFog,storm*(1-u.liftLight.value)).lerp(dawnFog,u.dawn.value);
    scene.fog.density=.011+.0025*storm+.051*inCloud;
    u.mist.value=mist*.97;
    u.clearance.value=clearance;
    hemi.intensity=1.35-.46*storm;sun.intensity=1.8-storm+u.flash.value*2;
    if(ascent===0||bottomM===undefined)bottomM=m;
    const bottomDrop=drop+ascent;
    drift(m,drop,time,camera);
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const {s,z,level} of spans){
      s.position.z=61-wrap(z-bottomM+61,296)+(m-bottomM);
      s.position.y=93-wrap(level-bottomDrop+93,279)-ascent;
      s.visible=s.position.y> -135&&s.position.y<88&&s.position.z<33&&s.position.z> -165&&
        frustum.intersectsBox(bounds.copy(s.geometry.boundingBox).translate(s.position));
    }
    const view=camera.matrixWorldInverse.elements,sx=camera.projectionMatrix.elements[0];
    streaks.visible=rush>.04;
    if(streaks.visible){
      const lines=streaks.material.uniforms,clamp=T.MathUtils.clamp;
      const depth=Math.max(1,view[6]*down+view[10]*forward);
      lines.focus.value.set(clamp(-(view[4]*down+view[8]*forward)*sx/depth,-.14,.14),
        clamp(-(view[5]*down+view[9]*forward)*sx*aspect/depth,-.22,.22));
      lines.screen.value.set(innerWidth,innerHeight);
      lines.travel.value=.054*m+.026*(bottomDrop+ascent);
      lines.strength.value=smooth(rush,.04,.82)*(1+.23*thrust);
    }
    const count=rush>.001?n:ambient,clear=smooth(rush,.08,.73);
    const lookingUp=smooth(-pitch,0,.45);
    dust.setDrawRange(0,count*2);
    for(let i=0;i<count;i++){
      const [x,y,z,q,span]=grains[i],k=i*6;
      const top=15+(span-30)*lookingUp;
      const height=wrap(y-drop+top-15,span);
      const px=x+Math.sin(time*q)*.7,py=top-height+Math.sin(time*.77+q),pz=15-wrap(z-m,span);
      const depth=-(view[2]*px+view[6]*py+view[10]*pz+view[14]);
      const lateral=view[0]*px+view[4]*py+view[8]*pz+view[12];
      const side=smooth(Math.abs(lateral)*sx/Math.max(1,depth),.31,.78);
      const near=1-smooth(depth,13,32);
      // Fade before crossing the lens and bound apparent trail length even during a fast bank.
      const fade=smooth(depth,2.6,6.5)*smooth(Math.min(height,span-height),0,5);
      const opacity=i<ambient ? (.32+.21*boost)*(1-clear*(.86-.86*side)) : rush*side*near*.66;
      rgba[i*8+3]=255*fade*opacity;
      rgba[i*8+7]=255*fade*opacity*(.65-.54*rush);
      const tail=Math.min(q*(.003+boost*.067+storm*.022+side*near*rush*.035),Math.max(0,depth)*(.17+.12*thrust)/speed);
      xyz[k]=xyz[k+3]=px;
      xyz[k+1]=py;xyz[k+4]=py-down*tail;
      xyz[k+2]=pz;xyz[k+5]=pz-forward*tail;
    }
    dust.attributes.position.needsUpdate=dust.attributes.color.needsUpdate=true;
  };
}


