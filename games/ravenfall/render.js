'use strict';
function createView(renderer,city,camera,air){
  const T=THREE,scene=new T.Group();
  city.add(scene);
  const flock=createRavens(scene,MAX_RAVENS-1,true);
  let aspect=camera.aspect,arrival=null;
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),damp=(a,b,r,dt)=>a+(b-a)*(1-Math.exp(-r*dt));
  function paint(){
    renderer.clear();
    renderer.render(city,camera);
  }
  const basic=(color,more)=>new T.MeshBasicMaterial({color,...more});
  function mesh(parent,g,mat,x=0,y=0,z=0){
    const m=new T.Mesh(g,mat);m.position.set(x,y,z);parent.add(m);return m;
  }
  function group(parent){
    const o=new T.Group();parent.add(o);return o;
  }
  const rescue=group(scene),moveRescue=createStrandedRavens(rescue,5);
  const stray=group(scene),moveStray=createStrandedRavens(stray,2,-1);
  const gate={o:group(scene),pair:[],crown:new T.Group()},slab=new T.BoxGeometry(),monument=new T.MeshLambertMaterial({color:0x444449}),
    recess=new T.MeshLambertMaterial({color:0x25262c}),
    bevel=new T.MeshLambertMaterial({color:0x28292c}),blade=basic(0xaba9a4),inlay=basic(0xfff9eb),trim=basic(0x767579);
  // Fade the lower piers into the same haze even at the steepest dive angle.
  for(const material of [monument,bevel,blade,inlay,trim,recess]){
    material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 masonry;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nmasonry=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 masonry;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        #ifdef USE_FOG
          float under=smoothstep(28.,78.,-masonry.y);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,under);
        #endif
      `);
      if(material===monument||material===bevel)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 uvStone=vec2(masonry.x+masonry.z,masonry.y)*vec2(.86,1.68);
        uvStone.x+=floor(uvStone.y)*.57;
        vec2 edge=abs(fract(uvStone)-.5);
        float crack=smoothstep(.45,.5,max(edge.x,edge.y));
        float grit=fract(sin(dot(floor(uvStone*89.),vec2(67.2,23.3)))*4064.);
        float shade=fract(sin(dot(floor(uvStone),vec2(41.2,32.3)))*4091.);
        diffuseColor.rgb*=.81-.24*crack+.26*grit+.19*shade;
      `);
    };
  }
  function block(to,mat,x,y,z,a,b,c){const o=mesh(to,slab,mat,x,y,z);o.scale.set(a,b,c);return o;}
  {
    const {o,pair,crown}=gate;
    o.add(crown);
    const archway=new T.Shape();
    archway.moveTo(-1,7.7);
    archway.bezierCurveTo(-1,9.5,-.69,11.3,0,12.9);
    archway.bezierCurveTo(.69,11.3,1,9.5,1,7.7);
    archway.lineTo(1,14.35);archway.lineTo(-1,14.35);archway.closePath();
    const archStone=new T.ExtrudeGeometry(archway,{depth:1.2,bevelEnabled:false});
    mesh(crown,archStone,monument,0,0,-1.21);
    block(crown,bevel,0,14.42,-.6,2,.24,1.54);
    block(crown,trim,0,14.6,-.6,2,.14,1.64);
    const spike=new T.ConeGeometry(1,1,4);
    const apex=mesh(crown,spike,bevel,0,16.35,-.6);
    apex.scale.set(.21,3.7,.68);
    // The arch follows the existing crown, including its horizontal scaling.
    // All new carvings are outside the silver boundary of the passage.
    const molding=new T.CubicBezierCurve3(new T.Vector3(1,7.7,.08),new T.Vector3(1,9.5,.08),
      new T.Vector3(.69,11.3,.08),new T.Vector3(0,12.9,.08));
    const rim=new T.TubeGeometry(molding,18,.045,6,false);
    const key=mesh(crown,new T.OctahedronGeometry(1),monument,0,13.86,.17);
    key.scale.set(.188,.77,.23);
    const panels=[],ribs=[];
    function archPanel(x,y,w,h){
      const p=new T.Shape(),b=y+h-2.78*w;
      p.moveTo(x-w,y);p.lineTo(x-w,b);
      p.quadraticCurveTo(x-w,b+1.57*w,x,y+h);
      p.quadraticCurveTo(x+w,b+1.57*w,x+w,b);
      p.lineTo(x+w,y);p.closePath();
      return p;
    }
    function carved(x,y,w,h,th){
      const arch=archPanel(x,y,w,h);
      arch.holes.push(archPanel(x,y+th,w-th,h-2.7*th));
      ribs.push(arch);
    }
    for(const x of [5.75,10.13]){
      for(const [y,h] of [[-24,15.74],[-7.22,14.92],[8.81,5.28]]){
        panels.push(archPanel(x,y,1.43,h));
        carved(x,y,1.442,h,.211);
        for(const s of [-1,1])carved(x+s*.57,y+.22,.578,h-2.61,.128);
        const round=new T.Shape(),hole=new T.Path();
        round.absarc(x,y+h-1.91,.668,0,2*Math.PI,false);
        hole.absarc(x,y+h-1.91,.481,0,2*Math.PI,true);
        round.holes.push(hole);ribs.push(round);
      }
    }
    const alcoves=new T.ShapeGeometry(panels,8);
    const tracery=new T.ExtrudeGeometry(ribs,{curveSegments:7,depth:.23,bevelThickness:.035,bevelSize:.024,bevelSegments:1});
    const cap=new T.CylinderGeometry(.46,.86,.47,8);
    for(let side of [-1,1]){
      mesh(crown,rim,trim,0,.185,.06).scale.x=side;
      mesh(crown,rim,bevel,0,.38,.03).scale.set(side*1.052,1.012,1);
      const post=group(o);post.scale.x=side;pair.push(post);
      mesh(post,alcoves,recess,0,0,-.462);
      mesh(post,tracery,monument,0,0,-.368);
      // Keep the silver jamb exactly on the original collision edge.
      block(post,monument,6.95,-147,-1.88,13.9,323,2.8);
      block(post,bevel,1.27,-146,-.49,2.54,323,1.3);
      block(post,blade,.22,-147,.17,.44,311,.17);
      block(post,inlay,.074,-147,.29,.148,311,.08);
      block(post,trim,1.97,-147,.21,.15,311,.14);
      for(const y of [-7.8,8.2,14.45]){
        block(post,bevel,6.98,y,-1.43,13.96,.54,3.64);
        block(post,trim,6.98,y+.35,-1.43,13.96,.19,3.72);
      }
      for(const j of [0,1,2]){
        const z=3.56+j*4.38,top=j===1?15.14:16.72;
        block(post,bevel,z,top-41,-.27,1.67,82,1.46);
        block(post,monument,z,top-41,.45,.81,82,.39);
        block(post,trim,z,top,.1,1.93,.17,1.96);
        block(post,bevel,z,top-.43,.1,2.24,.58,2.1);
        mesh(post,spike,bevel,z,top+2.07,.06).scale.set(1.57,4.18,1.42);
        mesh(post,cap,monument,z,top+3.9,.06).scale.set(.62,1,.52);
        mesh(post,spike,bevel,z,top+4.95,.06).scale.set(.32,1.81,.26);
      }
      for(const y of [-3.6,0,3.6]){
        for(const n of [-1,1])block(post,blade,1.32,y+n*.38,.39,.11,1.05,.08).rotation.z=-.76*n;
      }
    }

  }
  const arch=group(scene);
  block(arch,monument,0,75,-1,34,150,2);
  block(arch,bevel,0,1,-.2,34,2,.85);
  block(arch,blade,0,.13,.33,34,.26,.16);
  block(arch,inlay,0,.05,.43,34,.085,.045);
  for(let col=-3;col<=3;col++){
    block(arch,trim,col*4.5,25,.1,.14,46,.13);
    for(const sign of [-1,1])block(arch,blade,col*4.5+sign*.52,1.14,.42,.17,1.39,.1).rotation.z=-.89*sign;
  }
  // Impact particles only.
  const bits=new Float32Array(160*3).fill(999),vel=new Float32Array(160*3),lives=new Float32Array(160),cols=new Float32Array(bits.length);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(bits,3));geo.setAttribute('color',new T.BufferAttribute(cols,3));
  const sparks=new T.Points(geo,new T.PointsMaterial({size:.113,transparent:true,vertexColors:true,depthWrite:false}));
  sparks.frustumCulled=false;scene.add(sparks);
  let idx=0,shake=0;
  function burst(p,kind){
    const hurt=kind==='hit';
    if(hurt)shake=.26;
    for(let i=0;i<(hurt?60:34);i++){
      const n=idx++%160,k=n*3,a=Math.random()*Math.PI*2,v=2+Math.random()*7;
      lives[n]=.4+Math.random()*.6;
      bits[k]=p.x;bits[k+1]=p.y;bits[k+2]=-.8;
      vel[k]=Math.cos(a)*v;vel[k+1]=Math.sin(a)*v;vel[k+2]=Math.random()*7;
      cols[k]=1;cols[k+1]=hurt?.067:.5+Math.random()*.48;cols[k+2]=hurt?.035:.18;
    }
    geo.attributes.color.needsUpdate=true;
  }
  function scatter(dt){
    for(let n=0;n<lives.length;n++){
      if(lives[n]<=0)continue;
      lives[n]-=dt;
      for(let j=n*3;j<n*3+3;j++)bits[j]=lives[n]>0?bits[j]+vel[j]*dt:999;
    }
    geo.attributes.position.needsUpdate=true;
  }
  let joining=null,missed=null;
  function placeFall(p,e){
    const age=p.time-e.born;
    rescue.position.set(e.x,e.y,-e.dz);
    moveRescue(age,e.num-e.wing,e.breakAt,tilt,e.opening?e:null,arrival?arrival.weight*arrival.beat:0);
    if(e.opening){
      const bird=moveRescue.birds[0];
      bird.position.x+=Math.max(0,1-aspect)*1.48*(1-smooth(age,3.65,e.breakAt));
      // Gold stays on the left wing through the first fall, rescue and reunion.
      bird.children[0].geometry.setAttribute('color',flock.followers[0].children[0].geometry.attributes.color);
      answer(bird,e.greeting);
    }
    if(e.split){
      stray.position.set(e.sideX,e.y-.36,-e.dz-.42);
      moveStray(age+.13,e.wing,e.breakAt,tilt);
    }
  }
  // Match the falling birds' last pose, then let each one bank out and tuck in alongside.
  function reunite(p,e,n){
    placeFall(p,e);
    const main=e.takeMain?moveRescue.birds.slice(0,e.num-e.wing):[];
    const side=e.takeSide?moveStray.birds.slice(0,e.wing):[];
    // Keep the escort in the last slots until the player calls them home.
    const saved=e.helpSide?main.concat(side):side.concat(main);
    if(n<e.num){
      const obj=e.takeSide?rescue:stray;
      missed={obj,at:obj.position.clone(),e,m:p.m,drop:p.drop,start:p.time};
    }
    const birds=saved.map(b=>{
      const v=b.getWorldPosition(new T.Vector3());
      v.x-=p.x;v.y-=p.y;
      v.applyAxisAngle(xAxis,tilt);
      return {v,rotation:b.quaternion.clone(),size:b.scale.x,pose:b.children[0].geometry.attributes.position.array.slice()};
    });
    // Match each pair to its left and right formation slots before it banks in.
    const first=p.count-1+p.pending-n;
    for(let i=0;i+1<n;i+=2){
      if(p.pending&&i+1===n-p.pending)continue;
      if((birds[i].v.x>birds[i+1].v.x)!==Boolean(first%2)){
        [birds[i],birds[i+1]]=[birds[i+1],birds[i]];
      }
    }
    joining={start:p.time,first,birds,escort:p.pending?p.escort:0,
      help:flock.followers[0].position.clone().sub(flock.hero.position)};
  }
  const xAxis=new T.Vector3(1,0,0),turn=new T.Quaternion();
  let shoulder=0,room=0,swing=0,back=0;
  const sight=new T.Vector3(),prevSight=new T.Vector3(),lead=new T.Vector3();
  const frameOffset=new T.Vector3(),adjust=new T.Vector3();
  let tracked=null,acquire=0;
  // Work in camera space before applying the correction. A short look-ahead
  // reserves room for a fast crossing without zooming out for every dive.
  function keepInFrame(e,drive,dt){
    adjust.set(0,0,0);
    if(e){
      turn.copy(camera.quaternion).invert();
      sight.set(e.x,e.y,-e.dz).sub(camera.position).applyQuaternion(turn);
      lead.set(0,0,0);
      if(e===tracked&&dt>0){
        lead.subVectors(sight,prevSight).multiplyScalar(.135/dt).clampLength(0,4.5);
      }
      prevSight.copy(sight);
      sight.add(lead);
      const tanV=Math.tan(camera.fov*Math.PI/360)*.84,tanH=tanV*aspect;
      const depth=Math.max(0,-sight.z),pad=e.num>1?2.1:1.25;
      const spillX=Math.max(0,Math.abs(sight.x)+pad-depth*tanH);
      const spillY=Math.max(0,Math.abs(sight.y)+pad-depth*tanV);
      // Slide towards the edge first, then retreat only for the remaining overflow.
      const dx=Math.min(2.3,spillX*.77),dy=Math.min(2.05,spillY*.78);
      const pull=Math.max((spillX-dx)/tanH,(spillY-dy)/tanV);
      adjust.set(Math.sign(sight.x)*dx,Math.sign(sight.y)*dy,Math.min(6.8,pull));
      adjust.multiplyScalar(clamp((e.dz+12)/4)*clamp(drive*1.6));
    }
    tracked=e;
    const expanding=adjust.lengthSq()>frameOffset.lengthSq();
    const blend=1-Math.exp(-dt*(expanding?12:5.2));
    // Ease back from a late interception without snapping the boom forward.
    frameOffset.lerp(adjust,expanding?blend:Math.min(blend,dt*13/(frameOffset.distanceTo(adjust)||1)));
    camera.translateX(frameOffset.x);
    camera.translateY(frameOffset.y);
    camera.translateZ(frameOffset.z);
  }
  let passFold=0,posX=0,posY=0,bank=0,tilt=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const birds = [flock.hero, ...flock.followers];
  const poses = birds.map(() => ({tuck: 0, stroke: -1, light: -1}));
  let entry = null;
  // Repeat the pair's short and long inward banks at the reunion.
  function greeting(age) {
    const first = smooth(age, 0, .15) * (1 - smooth(age, .15, .36));
    const second = smooth(age, .32, .51) * (1 - smooth(age, .57, .92));
    return (.63 * first + second) * (reduced ? .65 : 1);
  }
  function answer(bird, age) {
    const tip = greeting(age);
    bird.rotateY(-.46 * tip);
    bird.rotateZ(-.69 * tip);
    bird.rotateX(.18 * tip);
    flock.hero.rotateZ(.21 * greeting(age - .29));
  }
  // Work in the chase camera's tilted frame. The two banks peel past the
  // player's shoulders and stay readable through the full change of pitch.
  function drawFinale(route, time, dt, pace) {
    const p = route.finale;
    const wide = smooth(aspect, .5, 1.28);
    const blend = smooth(p.time, 0, .94);
    // Capture the last chase pose just once. Keep the same birds, camera,
    // world origin and wingbeat clock throughout the change of formation.
    if (blend < 1 && !entry && flock.followers[0].visible) {
      entry = {
        camera: camera.clone(),
        birds: birds.slice(0, p.count + 1).map(bird => ({
          position: bird.position.clone(), rotation: bird.quaternion.clone(), size: bird.scale.x
        }))
      };
    }
    if (blend === 1) entry = null;
    const reducedMotion = reduced ? .5 : 1;
    const diveAge = p.diveAt === null ? -1 : p.time - p.diveAt;
    const opening = p.signalAt === null ? -1 : p.time - p.signalAt;
    const pulling = p.outcome === 'sync' || p.outcome === 'assist';
    const lift = pulling ? p.time - p.releasedAt : -1;
    const miss = !pulling && p.releasedAt !== null ? smooth(p.time - p.releasedAt, 0, 1.4) : 0;
    const coast = p.cleared ? p.time - p.clearAt : 0;
    const atTop = smooth(coast, 0, 1.55);
    const assisted = p.outcome === 'assist';
    const assist = assisted ? smooth(lift, .13, .62) * (1 - smooth(lift, .69, 1.44)) : 0;
    const boost = clamp((p.speed - 23) / 68);
    const plunge = smooth(diveAge, 0, 2) * (1 - smooth(coast, 0, .85)) * (1 - miss);
    const turn = lift / (assisted ? 1.38 : 1.12);
    const arc = Math.sin(Math.PI * smooth(turn, 0, 1));
    const thrust = smooth(turn, .33, .9) * (1 - smooth(coast, .06, .7));
    const fan = smooth(p.ascent, 5, CLOUD_TOP + 33);
    // Let the bird lead the pitch change. Catch up by the time it leaves
    // the fog, then glide above the horizon before pitching back down.
    const lag = .18 * arc - .085 * Math.sin(Math.PI * smooth(coast, .08, 1.88));
    const tilt = p.pitch * .91 + reducedMotion * lag;
    const sn = Math.sin(tilt), cs = Math.cos(tilt);
    const bank = clamp(-p.vx * .004, -.05, .05) * reducedMotion;
    const x0 = p.x;
    const y0 = Math.sin(time * 2.9) * .046;
    const hero = flock.hero;
    hero.position.set(x0, y0, .12);
    hero.rotation.set(-p.pitch - .085 + .12 * arc, -p.vx * .014,
      clamp(-p.vx * .032, -.55, .55) + .025 * Math.sin(time * 2.4), 'YXZ');
    hero.scale.setScalar(.76);
    poses[0].tuck = p.tuck;
    poses[0].stroke = lift;
    poses[0].light = lift;

    const spread = mix(.57, 1, wide);
    const reply = p.time - LEAD_AT;
    const start = smooth(p.time, LEAVE_AT, DIVE_AT);
    const dip = smooth(p.time, LEAVE_AT + .61, DIVE_AT + .08) * (1 - smooth(diveAge, .05, .95));
    const room = 1 - smooth(diveAge, 0, 1.45);
    const nod = greeting(reply);
    for (let id = 1; id < birds.length; id++) {
      const bird = birds[id];
      bird.visible = id <= p.count;
      if (!bird.visible) continue;
      const guide = id === 1;
      const row = Math.floor(id / 2);
      const side = id % 2 ? -1 : 1;
      const phase = id * 2.4;
      const pose = poses[id];
      // Wait for the player, then let each row commit one after another.
      const sweep = smooth(diveAge - .05 * row, .02, 1.32);
      const group = smooth(diveAge, .52, 4.92);
      const release = Math.max(opening - .036 * row, lift - .012 * row);
      const spreadWings = smooth(release, 0, .21);
      const stroke = lift < 0 ? -1 : lift - .009 * row;
      pose.light = guide && opening >= 0 ? opening : stroke;
      pose.stroke = stroke;
      pose.tuck = (guide ? .2 * start + .8 * smooth(diveAge, 0, .56) : sweep) * .93 * (1 - spreadWings) * (1 - miss);
      const flutter = Math.sin(time * 2.2 + phase);
      let x, y, z, scale, pitch = 0, roll = 0;
      if (guide) {
        // Take the outside of the curve first, then cross well above the player.
        const arcOut = Math.sin(Math.PI * start);
        x = mix(-2.67, -.14, start) - .35 * arcOut + .21 * Math.sin(time * 1.27) * plunge;
        y = mix(.83, .94, start) + .28 * nod + 1.06 * arcOut - .75 * dip + .59 * spreadWings;
        z = mix(-.65, -6.7, start) + 2.36 * group;
        x = mix(x, -2.58 - .44 * atTop, fan);
        y = mix(y, .62, fan) - 1.4 * assist;
        z = mix(z, -1.52, fan);
        pitch = .24 * arcOut - .36 * dip + .25 * Math.sin(Math.PI * smooth(release, 0, .54));
        roll = -.58 * arcOut + .18 * arc;
        scale = .5 + .15 * start - .17 * fan;
      } else {
        const trail = (row - 1) % 6;
        const lane = Math.floor((row - 1) / 6);
        const flank = 2.45 + .35 * trail + 1.75 * lane;
        const tighten = group * (1 - fan);
        x = side * (flank * (1 - .39 * tighten) + .3 * Math.cos(phase) + .52 * tighten * (1 - wide));
        z = mix(1.4 - .76 * trail - 2.16 * lane, -2.6 - 1.46 * trail - 2.32 * lane, sweep);
        z += 2.11 * tighten;
        y = Math.sin(phase) * (.8 + .25 * lane) - .32 * lane;
        y += .45 * sweep + .49 * trail * fan + .35 * spreadWings;
        y -= .9 * Math.sin(Math.PI * sweep);
        x += side * (1.26 * fan - .52 * assist + .48 * arc);
        y -= 1.9 * assist;
        z += 1.44 * assist;
        x += side * 1.83 * room;
        y -= .95 * room;
        pitch = -.37 * Math.sin(Math.PI * sweep);
        roll = side * (.18 * Math.sin(time * 1.4 + phase) - .36 * arc);
        scale = .33 + .049 * Math.sin(phase) + .046 * fan;
        // Out of the ravine, make room for the outer birds to pass. The
        // distant row fans out above the near one as the camera levels.
        const outer = row > 9;
        const slot = outer ? row - 10 : row - 1;
        const line = outer ? 2.4 : 4.3;
        x = mix(x, side * (line + 1.74 * slot) + .32 * Math.cos(phase), atTop);
        y = mix(y, (outer ? 4.1 : .25) + .27 * slot + .41 * Math.sin(phase), atTop);
        z = mix(z, (outer ? -15 : -1.6) - 1.19 * slot + .48 * flutter, atTop);
        scale += atTop * (outer ? .038 : .011);
      }
      const spacing = guide ? spread : spread - .175 * atTop * (1 - wide);
      x = x * spacing + .093 * Math.sin(time * 1.34 + phase);
      y += .123 * flutter + 3.4 * miss;
      z -= 8 * miss;
      bird.position.set(x0 + x, y0 + cs * y + sn * z, cs * z - sn * y);
      bird.rotation.set(-tilt - .08 + pitch, .067 * flutter - .012 * p.vx,
        roll * reducedMotion + .09 * flutter - p.vx * .022);
      if (guide) answer(bird, reply);
      bird.scale.setScalar(scale);
    }
    if (entry) {
      entry.birds.forEach((from, i) => {
        const bird = birds[i];
        bird.position.lerp(from.position, 1 - blend);
        bird.quaternion.slerp(from.rotation, 1 - blend);
        bird.scale.setScalar(mix(from.size, bird.scale.x, blend));
      });
    }
    flock.update(time, 0, null, 0, reduced, poses, -1, reply);

    // Close the gap as the wings bite, drop low on the climb, and let the
    // flock pull away from the lens only once it breaks into open sky.
    const load = smooth(turn, 0, .21) * (1 - smooth(turn, .25, .63));
    const reveal = smooth(coast, 0, 1.05);
    const near = reducedMotion * (2.13 * plunge + .34 * boost + .58 * load + .76 * thrust);
    const close = (1 - start) * reducedMotion;
    const behind = 9.55 + Math.max(0, 1.02 - aspect) * 5.15 - near + 1.4 * reveal + 1.28 * atTop - 1.72 * close;
    const above = 3.32 - .29 * near + .24 * reveal - reducedMotion * (.96 * arc + 1.29 * thrust) - .42 * close;
    const zoom = 11 * boost - 5 * load + 12 * thrust;
    camera.fov = 53 + zoom * reducedMotion + Math.max(0, 1.1 - aspect) * 22;
    camera.position.set(.89 * p.x, cs * above + sn * behind, cs * behind - sn * above);
    camera.position.x -= .95 * spread * close;
    camera.rotation.set(-tilt - .174 + .065 * sn - .065 * reducedMotion * arc, 0, bank, 'YXZ');
    if (entry) {
      camera.position.lerp(entry.camera.position, 1 - blend);
      camera.quaternion.slerp(entry.camera.quaternion, 1 - blend);
      camera.fov = mix(entry.camera.fov, camera.fov, blend);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const open = smooth(opening, 0, .22) * (1 - smooth(turn, .23, .6));
    const rush = reduced ? 0 : boost * pace * (1 - .45 * open) * (1 - smooth(coast, .1, .62));
    air(route.m + route.runIn + p.m, time, mix(route.pitch * .84, tilt, blend), p.storm, aspect, bank,
      route.drop + p.drop, p.down, p.forward, boost, camera, rush, p.ascent, reduced ? 0 : thrust);
    rescue.visible = stray.visible = gate.o.visible = arch.visible = false;
    scatter(dt);
    paint();
  }

  // At the last portal frame, both birds, the camera and the skyline keep their exact transforms.
  function arrive(p,leader,guide,time){
    arrival={leader:leader.clone(false),guide:guide.clone(false),camera:camera.clone(),
      time:p.time,clock:time-p.time,beat:time-p.time*1.08,weight:1};
    back=camera.position.z-9.55-Math.max(0,1.02-camera.aspect)*4.9;
  }
  function matchPose(bird,start){
    bird.position.lerp(start.position,arrival.weight);
    bird.quaternion.slerp(start.quaternion,arrival.weight);
    bird.scale.lerp(start.scale,arrival.weight);
  }
  function draw(p,time,dt,pace=1){
    aspect=camera.aspect;
    if(p.finale)return drawFinale(p,time,dt,pace);
    if(arrival){
      arrival.weight=1-T.MathUtils.smoothstep(p.time,arrival.time,arrival.time+.92);
      time+=arrival.clock*arrival.weight;
      if(!arrival.weight)arrival=null;
    }
    const dk=p.dive,storm=p.storm;
    const e=p.events?.[p.next],falling=e?.type==='flock'&&e.born!=null;
    const boost=p.rush;
    // Frame the space between the two birds. The virtual point behind the
    // leader keeps the bearing stable as the distance closes through zero.
    const drive=clamp(.44*dk+.78*boost);
    // A flock appearing mid-dive cannot take control of the camera. Reacquire
    // on level flight, including when the player releases after hearing its call.
    const target=falling?e:null;
    if(target!==tracked)acquire=0;
    if(falling&&!p.holding&&p.pitch<.24&&e.dz>0&&e.y-p.y<14)acquire=Math.min(1,acquire+dt*1.8);
    const smooth=T.MathUtils.smoothstep;
    const wide=smooth(aspect,.5,1.3),width=.69+.31*wide,fan=p.fan||0;
    const coach=p.coach,lessonPair=coach&&falling;
    let focus=smooth(acquire,0,1);
    if(e?.opening)focus*=smooth(p.time,3.6,e.breakAt);
    if(focus){
      // Let go when an early dive has carried us far below the bird.
      const steep=smooth(p.pitch,.1,.4);
      focus*=1-smooth(e.y-p.y,13-8*steep,25-10*steep);
    }
    let look=p.pitch*.84,offset=0,yaw=0,extra=0;
    if(focus){
      const below=p.y-e.y,delta=e.x-p.x;
      const ahead=focus*clamp((e.dz+12)/5);
      const chase=clamp(.62*dk+.67*p.pitch);
      const span=12-3*drive;
      const bearing=Math.atan2(below+span*Math.sin(look),Math.max(3,e.dz+span*Math.cos(look)));
      const framed=clamp(bearing+.16*chase,-.12*chase,.38+.44*chase);
      look+=(framed-look)*ahead;
      // When the flight lines overlap, look past a wing rather than through it.
      const paired=1-T.MathUtils.smoothstep(Math.abs(delta),.6,2.7);
      offset=e.drift*(reduced?1.42:2.1)*(1+chase*(.52*paired-.08))*ahead;
      yaw=clamp(-Math.atan2(delta,Math.max(14,e.dz+15))*.56,-.24,.24)*ahead;
      extra=ahead*(1+Math.min(2.8,Math.abs(delta)*.24))*(1-drive);
    }
    // Share the frame between the two flight paths until the escort folds back in.
    if(coach){
      const spacing=lessonPair?focus:fan;
      offset=lessonPair?-p.x*.48*spacing:p.escort*width*1.46*spacing;
      yaw=-offset*.057;
      extra=spacing*(1.35+2.5*(1-wide)+drive*(reduced?.84:1.85));
    }
    shoulder=damp(shoulder,offset,4.2,dt);
    swing=damp(swing,yaw,8,dt);
    const together=e?.opening?smooth(p.time,.66,1.95)*(1-smooth(p.time,3.6,e.breakAt)):0;
    offset-=together*width*(reduced?.42:.94);
    const close=extra-drive*(reduced?1.2:2.4)-together*(reduced?.6:1.44);
    back=damp(back,close,close<back?7.4:3.6,dt);
    const response=5.6+3*focus;
    tilt=damp(tilt,look,response,dt);
    const sn=Math.sin(tilt),cs=Math.cos(tilt);
    const pathSin=Math.sin(p.pitch),pathCos=Math.cos(p.pitch);
    const y0=p.y+Math.sin(time*2.9)*.046;
    const x0=p.x;
    // Followers tuck in as a group so the visible wings fit the collision width.
    const nearGate=e?.type==='gate'?clamp(1-(e.at-p.m)/24):0;
    passFold=damp(passFold,nearGate,nearGate>passFold?14:3,dt);
    // The flock peels away from the centre, leaving a clear view of the fall.
    const clearing=joining&&p.time-joining.start<.85?1:focus;
    room=damp(room,clearing,clearing>room?4.6:2.4,dt);
    const leader=flock.hero;
    leader.position.set(x0,y0,.12);
    leader.rotation.set(-p.pitch-.085+p.vy*.009,-p.vx*.014,-p.vx*.032+.025*Math.sin(time*2.4),'YXZ');
    leader.scale.setScalar(.76);
    const reply=p.replyAt==null?-1:p.time-p.replyAt;
    const greetingNow=reply>=0&&reply<1.21;
    const signal=coach?.signalAt!=null?p.time-coach.signalAt:falling&&e.guided!=null?p.time-e.guided:-1;
    const cue=smooth(signal,0,.17)*(1-smooth(signal,.28,.71));
    const offer=lessonPair&&coach.side?smooth(signal,0,.29):0;
    // After the last gate, clear a lane around the bird returning to the left.
    const gather=!e&&p.count>p.goal?smooth(p.m,p.length-53,p.length-15):0;
    const alongside=greetingNow?smooth(reply,0,.18)*(1-smooth(reply,.7,1.2)):gather;
    for(let i=0;i<flock.followers.length;i++){
      const raven=flock.followers[i],visible=i<p.count-1+(p.pending||0);
      if(!visible){raven.visible=false;continue;}
      const wing=i%2?1:-1,k=1+(i>>1),a=k*2.3+i*.13;
      const depth=Math.min(3.1,k*.58)+.21*Math.sin(i*32);
      const loose=Math.min(1.72+k*.35,3.3)*(.85+.23*Math.cos(k*1.5));
      const spread=Math.max(clamp((tilt-.15)/.82),passFold);
      const tight=loose*(1-spread)+(.44+.26*Math.cos(a))*spread;
      const flank=(2.8+.18*k+.56*Math.cos(a))*(1-.45*dk);
      const radius=tight+room*(flank-tight);
      const partner=i===0&&p.bond;
      let fx=x0+wing*(radius+Math.sin(time*1.36+a)*(.05+.12*(1-dk)));
      let localY=(Math.sin(a)*(.46+Math.min(1.42,k*.14))*(1-spread*.7))+.13*Math.sin(time*2.2+a)-room*(1.26+.18*k);
      let localZ=depth-(Math.max(0,k-5)*.58);
      if(partner){
        fx=x0-width*(2.42+.35*room-.86*dk-1.72*passFold)+.12*Math.sin(time*2);
        localY=.57+.18*Math.sin(time*3.3)-cue*.62+.32*alongside+.28*greeting(reply);
        localZ=-.89-.62*room-2.14*cue+.42*alongside;
        if(offer){
          fx+=offer*(x0-coach.side*width*(2.45+.72*cue)-fx);
          localY+=offer*(1.16+.22*Math.sin(time*4)-localY);
          localZ+=offer*(-2.5-1.5*cue-localZ);
        }
      }else if(gather){
        fx+=wing*1.8*width*gather;
        localY-=1.04*gather;
      }
      let fy=y0+pathCos*localY+pathSin*localZ;
      let fz=pathCos*localZ-pathSin*localY;
      if(fan>.0001&&(!coach||partner||i>=p.count-1)){
        const span=width*(4.35+.33*Math.cos(a)-.16*(k%5));
        let tx=wing*span,ty=.65+.21*Math.sin(a)-.25*(k%6),tz=-3.22-.47*k;
        if(partner&&falling){
          const dx=e.x-x0,other=e.split?e.sideX-x0:dx;
          const target=Math.abs(other)>Math.abs(dx)?other:dx;
          const intercept=smooth(23-e.dz,0,16);
          tx=T.MathUtils.lerp(Math.sign(target||-1)*span,clamp(target,-7.5,7.5)*(.72+.28*wide),intercept);
          ty=.75+intercept*clamp(cs*(e.y-y0)+sn*e.dz-1.23,-2.6,1.2);
          tz=-3.2-2.87*intercept;
          if(lessonPair){
            const u=smooth(coach.progress,.22,1);
            tx=-coach.side*((e.x+coach.side*x0)*(.68+.32*u)+width*(1-u));
            ty=cs*(e.y-y0)+sn*e.dz+1.2-.84*u;
            tz=(sn*(e.y-y0)-cs*e.dz)*(.38+.6*u);
          }
        }
        if(p.pending&&(partner||i>=p.count-1)){
          const slot=i-p.count+1;
          tx=p.escort*width*(partner?3.28:4.52+.47*slot);
          ty=partner?.22:1.06-.93*slot;tz=partner?-2.17:-2.96-.35*slot;
          if(coach){
            tx=p.escort*width*(partner?4.08:5.65);
            ty=(partner?.6:1.58)+(partner?.58*cue:0);
            tz=partner?-2.72:-3.87;
          }
        }
        fx+=(x0+tx-fx)*fan;
        fy+=(y0+cs*ty+sn*tz-fy)*fan;fz+=(cs*tz-sn*ty-fz)*fan;
        if(coach?.stage==='return')fy+=4*fan*(1-fan)*(partner?1.12:.6);
      }
      if(partner&&joining&&joining.first>0){
        const lag=(1-smooth(p.time-joining.start,0,.48)),v=joining.help;
        fx+=lag*(x0+v.x-fx);fy+=lag*(y0+v.y-fy);fz+=lag*(v.z-fz);
      }
      if(!raven.visible){raven.position.set(p.x,p.y,-1);raven.visible=true;}
      const sp=1-Math.exp(-dt*(9+dk*11-k*.17));
      raven.position.x+=(fx-raven.position.x)*sp;raven.position.y+=(fy-raven.position.y)*sp;
      raven.position.z+=(fz-raven.position.z)*sp;
      raven.rotation.set(-p.pitch-.11+p.vy*.012,Math.sin(time+a)*.11-p.vx*.013,-p.vx*.038+Math.sin(time*2.2+a)*.15);
      if(partner){
        raven.rotateX(-cue*(coach?.24:.46));
        const sign=coach?(lessonPair?coach.side:p.escort):e?.x>p.x?-1:1;
        raven.rotateZ(sign*(cue*(coach?.39:.65)+offer*.21*(1-fan))+clamp((fx-raven.position.x)*-.32,-.6,.6));
        if(greetingNow)answer(raven,reply);
      }
      raven.scale.setScalar(partner?.46+.04*alongside:(.215+.066/k+.029*Math.sin(a))*(1-spread*.18)+.062*fan);
      if(joining&&i>=joining.first){
        const index=i-joining.first,source=joining.birds[index];
        const age=p.time-joining.start;
        const tuck=smooth(age,.56,1.28+.08*index);
        if(source&&tuck<1){
          const {v,rotation,size}=source;
          // Pull out beside the leader on the first wingbeat, then settle into formation.
          const u=clamp(age/(.64+.025*index)),a=(1-u)**2,sweep=4*(1-u)*u;
          const row=index>>1;
          const arrival=joining.escort?(index<joining.birds.length/2?-1:1)*joining.escort:wing;
          const alongside=arrival*(coach&&index===1?5.65*width:1.72+.65*wide+.22*row);
          const lift=cs*(fy-y0)-sn*fz,trail=sn*(fy-y0)+cs*fz;
          const mix=T.MathUtils.lerp;
          const arc=.56+1.02*smooth(-v.x*arrival,.1,1.15);
          const inward=a**(1+smooth(Math.abs(v.x),2.3,4)*(1-wide));
          const lx=mix(v.x*inward+alongside*(1-inward),fx-x0,tuck);
          const high=joining.escort?index%Math.max(1,joining.birds.length/2):row;
          const escorting=coach&&index===1;
          const ly=mix(v.y*a+(escorting?1.58:.42+1.12*high)*(1-a)+sweep*arc,lift,tuck);
          const lz=mix(v.z*a-(escorting?3.87:.56+row*.85)*(1-a)-sweep*.55,trail,tuck);
          raven.position.set(x0+lx,y0+cs*ly+sn*lz,cs*lz-sn*ly);
          turn.copy(raven.quaternion);
          raven.quaternion.copy(rotation).slerp(turn,1-a*a);
          raven.rotateZ(wing*sweep*.35);
          raven.scale.setScalar(mix(mix(.46,size,a),raven.scale.x,tuck));
        }
      }
    }
    if(joining&&p.time-joining.start>1.65)joining=null;
    // Keep some span in a diagonal descent so the leader stays readable at a distance.
    flock.update(time,dk*.79,joining,joining?p.time-joining.start:0,reduced,null,signal,reply);
    shake=Math.max(0,shake-dt);
    bank=damp(bank,-p.vx*.004,4,dt);
    posX=damp(posX,p.x*(.72+.23*room),12,dt);posY=damp(posY,p.y*(.76+.17*room),12,dt);
    camera.fov=53+boost*(reduced?4:11)+(aspect<1.1?(1.1-aspect)*22:0);
    // Push in as the leader folds its wings. Coast back out on release.
    const behind=9.55+Math.max(0,1.02-aspect)*4.9+back,above=3.32+back*.27-.24*sn;
    camera.position.set(posX+shoulder+shake*Math.sin(time*105),posY+cs*above+sn*behind+shake*Math.sin(time*75),cs*behind-sn*above);
    camera.rotation.set(-tilt-.174+.075*sn,(.045+.038*drive)*shoulder+swing,bank,'YXZ');
    keepInFrame(target,drive*focus,dt);
    if(arrival){
      matchPose(leader,arrival.leader);
      matchPose(camera,arrival.camera);
      camera.fov=mix(camera.fov,arrival.camera.fov,arrival.weight);
    }
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    air(p.m+p.runIn,time,tilt,storm,aspect,bank,p.drop,p.down,p.forward,reduced?boost*.25:boost,camera,reduced?0:dk*boost*pace);
    rescue.visible=!!(falling);stray.visible=!!(falling&&e.split);gate.o.visible=false;arch.visible=false;
    // The unchosen half keeps falling behind instead of disappearing on contact.
    if(missed){
      const {obj,e:lost,at,start}=missed,age=p.time-start;
      if(falling||age>1.25)missed=null;
      else{
        obj.visible=true;
        obj.position.set(at.x,at.y+p.drop-missed.drop-age*(11+20*age),at.z+p.m-missed.m-9*age);
        if(obj===rescue)moveRescue(p.time-lost.born,lost.num-lost.wing,lost.breakAt,tilt);
        else moveStray(p.time-lost.born+.13,lost.wing,lost.breakAt,tilt);
      }
    }
    if(e){
      const d=e.at-p.m;
      if(falling){
        placeFall(p,e);
        if(arrival){
          const bird=moveRescue.birds[0];
          bird.position.add(rescue.position);
          matchPose(bird,arrival.guide);
          bird.position.sub(rescue.position);
        }
      }else if(e.type==='gate'){
        gate.o.visible=true;
        gate.crown.scale.x=e.half;
        gate.o.position.set(e.x,p.y-Math.min(240,d*Math.tan(tilt)),-d);
        gate.pair[0].scale.x=-clamp((9.4+e.x-e.half)/13.95,.28,1.12);
        gate.pair[1].scale.x=clamp((9.4-e.x-e.half)/13.95,.28,1.12);
        gate.pair[0].position.x=-e.half;gate.pair[1].position.x=e.half;
      }else if(e.type==='arch'){
        arch.visible=true;arch.position.set(0,e.y,-d);
      }
    }
    scatter(dt);paint();
  }
  function reset(){
    entry=arrival=null;
    tracked=null;acquire=0;missed=null;frameOffset.set(0,0,0);
    lives.fill(0);bits.fill(999);shake=0;posX=0;posY=0;bank=0;tilt=0;room=0;shoulder=0;swing=0;back=0;passFold=0;joining=null;
    for(const bird of flock.followers)bird.visible=false;
  }
  return {draw,reset,burst,reunite,arrive,paint,scene};
}
