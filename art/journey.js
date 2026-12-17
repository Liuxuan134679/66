'use strict';
// One camera path in viewport units. Horizontal keys are measured on the moving work rail.
function createJourney(T, travel) {
  const skills=document.getElementById('skills'), work=document.getElementById('work');
  const lab=document.getElementById('lab');
  const sky=document.getElementById('portfolio-scroll-sky');
  const ease=(a,b,x)=>smooth(x,a,b);
  // rail distance, x, y, height, bank, pitch, yaw
  const poses=[
    [-.65,.235,.375,.329,.20,-.27,-.26],
    [ .00,.201,.329,.310,.21,-.23,-.33],
    [ .38,.270,.372,.302,.04,-.46,-.14],
    [ .69,.426,.285,.254,-.22,-.56,.32],
    [1.02,.536,.240,.245,-.36,-.27,.50],
    [1.34,.427,.303,.286,-.21,-.09,.36],
    [1.70,.202,.325,.306,-.16,-.24,.18],
    [2.05,.307,.345,.273,.18,-.38,-.29],
    [2.45,.472,.273,.228,.33,-.49,-.50],
    [2.81,.574,.242,.263,.22,-.16,-.17],
    [3.11,.393,.301,.286,.13,-.08,.15],
    [3.40,.198,.327,.312,-.14,-.25,.45],
    [3.78,.348,.371,.306,-.32,-.52,.17],
    [4.08,.554,.302,.270,-.22,-.42,-.32],
    [4.42,.749,.350,.344,.19,-.15,-.44],
    [4.77,.802,.430,.412,.39,-.24,-.20]
  ];
  function sample(base,W,H,clock,eyeX,eyeY,exit){
    const weight=ease(.89,.03,skills.getBoundingClientRect().top/H);
    if(!weight)return base;
    const ratio=W/H, rail=work.querySelector('.works-track');
    const slide=rail?-rail.getBoundingClientRect().left/W:0;
    const approach=1-work.getBoundingClientRect().top/H;
    const end=1-lab.getBoundingClientRect().top/H;
    const across=ease(.34,1.12,approach), gather=ease(-.12,1.03,end);
    const night=ease(.12,1,end);
    const open=ease(.91,1.83,end)*(1-ease(.03,.44,exit));
    const [cx,cy,width,roll,tilt,pan]=travel(poses,slide);
    const dip=ease(-.02,.46,approach);
    const w=mix(mix(Math.min(.275*ratio,.49),Math.min(width,.187*ratio),across),Math.min(.70,.54*ratio),gather);
    const x=mix(mix(.812,cx,across),.50,gather);
    const y=mix(mix(.491+.179*dip,cy,across),.496,gather)-.058*Math.sin(gather*Math.PI);
    const idle=1-open;
    const lift=.011*Math.sin(clock*1.2+slide)*idle;
    sky.style.setProperty('--halo',(night*(1-ease(.23,.74,exit))).toFixed(3));
    const pose={
      x,y:y+lift,lift,w,slide,across,approach,end,night,open,idle,dock:0,zoom:1,weight,
      roll:mix(mix(-.29+.106*dip,roll,across),.12,gather)+idle*(.035*Math.sin(clock*.91)+.026*eyeX),
      tilt:mix(mix(-.16-.285*dip,tilt,across),-.20,gather)+idle*(.055*Math.sin(clock*.68)+.05*eyeY),
      pan:mix(mix(.37-.32*dip,pan,across),0,gather)+idle*(.071*Math.sin(clock*.78)+.13*eyeX)
    };
    if(weight<1){
      for(const key of ['x','y','lift','w','roll','tilt','pan','night','idle','zoom','dock']){
        pose[key]=mix(base[key],pose[key],weight);
      }
    }
    return pose;
  }

  // Each vane curves away from the quill. The tips and the gaps between barbs
  // are part of the silhouette, so the same mesh works over paper and night.
  const geo=new T.PlaneGeometry(1,1,16,56);
  const pos=geo.attributes.position, uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const s=uv.getX(i)*2-1, v=uv.getY(i);
    const taper=Math.pow(Math.max(0,Math.sin(Math.PI*v)),.72);
    const breadth=.003+taper*(s<0?.147:.096)*(1.22-.5*v);
    const bend=.165*v*v-.044*v-.032;
    pos.setXYZ(i,bend+s*breadth,v-.5,-.20*v*v-.054*Math.abs(s)*taper+.06*s*(v-.5));
  }
  const ink=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{seed:{value:0},light:{value:0},fade:{value:1},gold:{value:0}},
    vertexShader:`
      varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 p;
      uniform float seed, light, fade, gold;
      float gap(float d,float at,float width) {return 1.-smoothstep(0.,width,abs(d-at));}
      void main(){
        float u=p.x*2.-1., x=abs(u), v=p.y;
        float f=v-x*(.065+.15*v)*(1.-v*.59)-.022*x*x;
        float w=sin(31.*f+seed)*.08;
        float slit=gap(f,.13+.08*seed,.033)+gap(f,.39-.09*seed,.019)+gap(f,.56+.067*seed,.015)
                   +gap(f,.642-.068*seed,.010);
        float edge=1.-.63*slit-.17*pow(.5+.5*sin(146.*f+w+seed),6.);
        edge*=smoothstep(.049,.16,f);
        float barbs=1.-smoothstep(edge-.067,edge+.003,x);
        float stem=1.-smoothstep(.012,.044+.031*(1.-v),x);
        float a=max(barbs,stem);
        if(a<.018)discard;
        float grain=.5+.5*sin(245.*f+3.*w+seed);
        float spec=pow(max(0.,cos(5.4*v+u*.49+light)),8.);
        vec3 jet=mix(vec3(.058,.059,.075),vec3(.167,.182,.206),step(u,0.));
        jet+=vec3(.052,.057,.065)*grain+spec*vec3(.21,.215,.218);
        float stripe=smoothstep(.73,.94,x)*(.60+.33*grain)+.18*grain;
        float gilt=smoothstep(.74,.86,v+u*.073+grain*.058)*gold;
        vec3 tone=mix(jet,vec3(.96,.744,.387),min(1.,.62*stem+.53*stripe*(.51+.46*spec)+gilt*.76));
        gl_FragColor=vec4(tone,a*fade);
      }
    `
  });
  const scene=new T.Scene(), camera=new T.OrthographicCamera(0,1,1,0,.1,12);
  camera.position.z=3;
  // Resting positions are offset to leave the six skill descriptions and work CTAs clear.
  const flight=[
    [.748,.666,.106, .94, .108,.361, .85, 2.95],
    [.910,.330,.083,-.54, .793,.166,-.26,  .32],
    [.866,.695,.061, .47, .466,.878, .56, 1.35],
    [.797,.512,.140,-.93, .906,.619,-.68, 5.22],
    [.830,.487,.073, .84, .392,.191, .45, 4.18]
  ];
  const plumes=flight.map((_,i)=>{
    const mesh=new T.Mesh(geo,ink.clone());
    mesh.material.uniforms.seed.value=(i*1.83)%1;
    mesh.material.uniforms.gold.value=i===0||i===3?1:.1;
    mesh.renderOrder=i;scene.add(mesh);
    return mesh;
  });
  function draw(renderer,p,t,ratio){
    if(p.end>1.37)return;
    camera.right=ratio;camera.updateProjectionMatrix();
    const copy=p.across>0&&p.end<.7
      ? Array.from(work.querySelectorAll('.works-copy'),node=>node.getBoundingClientRect()) : [];
    flight.forEach(([x0,y0,len,bank,tx,ty,tempo,phase],i)=>{
      const mesh=plumes[i], mat=mesh.material.uniforms;
      const start=i<3?1:ease(.09+(i-3)*.13,.39+(i-3)*.14,p.approach);
      const spread=ease(.38+i*.035,1.19+i*.07,p.approach);
      const travel=clamp(p.slide+.28,0,5.1);
      const wind=.58*t+phase;
      const drift=tempo*(p.approach*.39+travel*1.58)+phase;
      const dx=.014*Math.sin(wind)+.026*Math.cos(drift);
      const dy=.017*Math.cos(wind)+.026*Math.sin(drift*1.6);
      // A few feathers skim behind the pictures. Others ride the top edge.
      const x=mix(i<3?x0:p.x,tx+(i===0?.097:.215)*Math.sin(drift)*tempo,spread)+dx;
      const y=mix(i<3?y0:p.y,ty+.083*Math.cos(drift)*tempo,spread)+dy;
      const orbit=ease(-.41,.63,p.end), close=ease(.44+i*.052,1.14+i*.053,p.end);
      const theta=phase+orbit*.93+close*2.33+.077*Math.sin(wind);
      const radius=(.424+.051*Math.cos(phase))*Math.pow(1-close,.8);
      mesh.position.set(mix(x*ratio,.50*ratio+Math.cos(theta)*radius*1.28,orbit),
                        1-mix(y,.505+Math.sin(theta)*radius*.91,orbit),.04*i);
      mesh.rotation.set(.27*Math.sin(wind),.68*Math.cos(drift+t*.59),
                        bank+.245*Math.sin(wind)+tempo*spread*1.22*Math.cos(drift)-orbit*1.46-close*2.47);
      mesh.scale.setScalar(len*start*(1+.208*Math.sin(drift))*(1-close*.75));
      mat.light.value=wind*.79+drift;
      mat.fade.value=p.weight*start*(1-ease(.53,.95,close));
      // Let the title and caption pass in front without ink falling through the letters.
      for(const r of copy){
        const px=mesh.position.x*innerHeight, py=(1-mesh.position.y)*innerHeight;
        const gap=Math.max(r.left-px,px-r.right,r.top-py,py-r.bottom);
        mat.fade.value*=ease(.35,1.05,gap/(len*innerHeight));
      }
      mesh.visible=mat.fade.value>.01;
    });
    renderer.clearDepth();renderer.render(scene,camera);
  }
  return {sample,draw};
}
