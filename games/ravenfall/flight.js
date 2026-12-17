'use strict';
const MAX_RAVENS=64, RESCUE_GOAL=26, GUARD_STEP=8, RECOVERY=.32;
const DIVE_FORWARD=41.5,DIVE_DOWN=36.5,RESPONSE=.54;
const ROUTE_LENGTH=3600,RESTS=[1100,2376];

function createFlight(emit,seed=1,lesson=null,coachFactory=null) {
  const cap=MAX_RAVENS, length=ROUTE_LENGTH, stormAt=2475;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  function smooth(t,a,b){const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);}
  let s=seed>>>0;
  const roll=()=> ((s=(1664525*s+1013904223)>>>0)/4294967296);
  const p={x:0,y:0,vx:0,vy:0,dive:0,m:0,speed:20,time:0,count:1,lost:0,saved:0,
    shields:0,clean:0,grazes:0,streak:0,score:0,phase:0,boosts:[],wait:false,done:false,
    length,stormAt,cap,events:[],next:0,spread:1.32,reach:3.35,goal:RESCUE_GOAL,lesson,runIn:0,
    bond:false,bondAt:null,replyAt:null,fan:0,deployed:false,assists:0,finale:null,coach:null,
    pending:0,escort:0,retryAt:0,paired:0,
    down:0,drop:0,forward:20,pitch:0,rush:0,storm:0,holding:false,guard:0,granted:0,missed:0,returned:0};
  const a=p.events;
  let approach=0;
  // A flock's at is where it comes into sight, not a finish line.
  function flock(at,x,num,lead=0,wing=0){
    a.push({type:'flock',at,x,lane:x,num,lead,wing,split:wing>0,breakAt:2.35+lead*.06,drift:x<0?-1:1});
  }
  function gap(at,x,half,drift=0){a.push({type:'gate',at,x,base:x,half,drift});}
  function arch(at){a.push({type:'arch',at,x:0});}
  // Give each fall its own stretch of open sky and room to level out.
  flock(9,-1.4,1);flock(177,2.6,2,2);flock(345,-2.8,1,-2);
  gap(509,0,3.65);
  flock(546,3.9,1);gap(710,3.4,3.15);
  flock(747,-3,1,3);gap(911,-3.6,3.05);
  flock(948,-1,2,-3);
  const side=()=>roll()<0.5?-1:1;
  let last=0;
  for(let i=0;i<5;i++){
    const t=1120+235*i;
    const x=clamp(last+side()*(3.2+roll()*2.6),-5.6,5.6);
    flock(t,x,i===1?1:2,roll()*8-4,i===1?0:1);
    if(coachFactory&&i===0)a[a.length-1].guidedPair=true;
    if(coachFactory&&i===2)a[a.length-1].reminder=true;
    if(i===2)arch(t+175);
    else gap(t+175,x,2.92-i*.12,i>2?.86:0);
    last=x;
  }
  gap(2320,0,2.5);
  const sign=side();
  [-3.8,1.9,4.2,-3.6,1.1].forEach((x,i)=>{
    const t=2400+240*i;
    const wing=i===1?1:2;
    flock(t,x*sign,2*wing,roll()*10-5,wing);
    if(i===1||i===3)arch(t+185);
    else gap(t+185,x*sign*.68,2.48-i*.08,i===4?.8:1.15);
  });
  const cards=[
    [['call','远鸣','救援距离增加 25%'],['ward','风盾','抵挡一次碰撞'],['kin','归巢','鸦群收放更快，协救范围更宽']],
    [['slip','乘风','收翼穿门时找回 1 只失散的同伴'],['ward','风盾','抵挡一次碰撞'],['gleam','追光','风暴中每两次协救补充一次掩护']]
  ];
  p.gates=a.filter(e=>e.type!=='flock').length;
  // Once visible, a stricken bird has a world-space trajectory independent of the player.
  // Residual glide after a pull-out only affects where the next encounter begins.
  function track(e){
    if(e.type==='gate'){
      e.x=e.base+e.drift*Math.sin((p.m-e.at)*.038+e.at);
      return;
    }
    if(e.type==='arch'){
      e.baseY??=p.y-p.drop-p.down*RECOVERY-13;
      e.y=e.baseY+p.drop;
      return;
    }
    if(e.born==null){
      if(p.m<e.at)return;
      e.born=p.time;
      const cruise=20+3*p.m/length;
      // It carries forward speed while struggling, then loses lift. Keep its path
      // fixed in the world even if the player turns or pulls out halfway through.
      e.glide=cruise;
      e.z=p.m+44+Math.max(0,p.forward-cruise)*.81+e.lead*.8;
      // Bring a new flock into the descending sightline at birth only.
      const entryDrop=Math.max(0,p.down-8)*.85;
      e.baseY=p.y-p.drop-p.down*RECOVERY+9.3+e.lead*.16-entryDrop;
      emit('call',{e});
    }
    const t=p.time-e.born,fall=Math.max(0,t-e.breakAt);
    if(fall>0&&!e.faltered){
      e.faltered=true;
      emit('falter',{e});
    }
    e.dz=e.z+(e.glide-2.5)*t-.9*t*t-p.m;
    e.y=e.baseY+p.drop-2.8*t-8.7*(fall-.43*(1-Math.exp(-fall/.43)));
    e.x=e.lane+e.drift*(5.8*Math.exp(-t*.68)+.5*Math.sin(1.88*t));
    // Late pairs separate farther. The gap grows while the player can still line up.
    if(e.split){
      const width=e.at<1590?5.8:e.at<2400?6.45:7.55;
      e.sideX=e.x-e.drift*(4.45+(width-4.45)*smooth(t,e.breakAt-.67,e.breakAt+.8));
    }
    if(p.bond&&e.faltered&&!e.guided&&!p.holding&&p.down<8&&e.dz>14&&p.y-e.y>e.dz*.19){
      e.guided=p.time;emit('guide',{e});
    }
  }
  // A wingmate can cover lateral separation, never a mistimed dive.
  function intercept(e,x){
    return e.born!=null&&p.down>15&&
      Math.hypot(Math.max(0,Math.abs(x-p.x)-p.fan*2.25),(e.y-p.y)*.53,e.dz*.39)<=p.reach;
  }
  p.aligned=e=>e.type==='gate'?Math.abs(e.x-p.x)+p.spread<=e.half
    :e.type==='arch'?p.y+p.spread<=e.y
    :intercept(e,e.x)||(e.split&&intercept(e,e.sideX));
  // Keep the most recent checkpoint from which enough birds are still reachable.
  let checkpoint, finale;
  function remember(at){
    const remaining=a.slice(p.next).reduce((sum,e)=>sum+(e.num||0),0);
    if(p.count-1+remaining<p.goal)return;
    p.retryAt=at;
    checkpoint={...p,boosts:p.boosts.slice(),events:a.map(e=>({...e}))};
  }
  function retry(){
    if(!p.done||!checkpoint)return false;
    Object.assign(p,checkpoint,{events:a,boosts:checkpoint.boosts.slice()});
    a.splice(0,a.length,...checkpoint.events.map(e=>({...e})));
    approach=0;
    if(p.retryAt===length)startFinale();
    return true;
  }
  function choose(i){
    if(!p.wait||!cards[p.phase-1]?.[i])return;
    const choice=cards[p.phase-1][i][0];
    p.boosts.push(choice);
    if(choice==='ward')p.shields++;
    p.wait=false;remember(RESTS[p.phase-1]);emit('choose',{choice});
  }
  function join(n,paired){
    const granted=Math.floor((p.saved+n)/GUARD_STEP)>Math.floor(p.saved/GUARD_STEP);
    p.saved+=n;p.count+=n;p.score+=n*200;
    if(paired&&p.phase>=2)p.paired++;
    const recharge=paired&&p.boosts.includes('gleam')&&p.paired%2===0;
    const extra=Number((granted||recharge)&&!p.guard);
    p.guard+=extra;p.granted+=extra;
    return extra;
  }
  function rally(deploy,dt){
    if(deploy!==p.deployed){p.deployed=deploy;emit(deploy?'deploy':'recall',{});}
    const returning=p.coach&&p.pending&&!deploy;
    const rate=returning?4.5:(deploy?4.8:8.2)*(p.boosts.includes('kin')?1.7:1);
    p.fan+=(Number(deploy)-p.fan)*(1-Math.exp(-dt*rate));
    if(p.pending&&!deploy&&p.fan<(returning?.08:.24)){
      const n=p.pending;p.pending=0;p.assists+=n;
      emit('bank',{n,extra:join(n,true)});
    }
  }
  function judge(e,caught){
    if(e.type==='flock'){
      if(caught){
        const main=e.num-e.wing;
        const nearSide=e.split&&Math.abs(p.x-e.sideX)<Math.abs(p.x-e.x);
        const together=e.split&&p.fan>=(p.phase>=2?.73:.55)&&
          Math.max(Math.abs(e.sideX-p.x),Math.abs(e.x-p.x))<=p.reach+p.fan*(p.boosts.includes('kin')?6.7:5.25);
        e.takeMain=!nearSide||together;
        e.takeSide=e.split&&(nearSide||together);
        const n=(e.takeMain?main:0)+(e.takeSide?e.wing:0);
        e.helpSide=together&&!nearSide;
        p.pending=together?(nearSide?main:e.wing):0;
        if(p.pending)p.pendingAt=p.time;
        p.escort=nearSide?e.drift:-e.drift;
        p.missed+=e.num-n;
        if(!p.bond){p.bond=true;p.bondAt=p.time;}
        const extra=join(n-p.pending,false);
        emit('rescue',{n,e,extra,aided:p.pending});
      }else{p.missed+=e.num;emit('miss',{e});}
      return;
    }
    // A shield protects the main formation, not birds still outside the gate.
    if(p.pending){
      const n=p.pending;p.missed+=n;p.pending=0;
      emit('leftBehind',{n});
    }
    if(p.aligned(e)){
      const room=e.type==='gate'?e.half-Math.abs(e.x-p.x):e.y-p.y;
      const close=room-p.spread<.65;
      p.clean++;p.streak++;
      const bonus=p.dive>.72&&p.boosts.includes('slip')&&p.lost>p.returned;
      if(bonus){p.count++;p.returned++;}
      p.grazes+=Number(close);
      const points=(close?70:30)+(p.dive>.72?20:0)+5*Math.min(p.streak-1,5);
      p.score+=points;emit(close?'graze':'pass',{points,bonus,e});
    }else if(p.guard){
      p.guard--;emit('flockShield',{e});
    }else if(p.shields){
      p.shields--;emit('block',{e});
    }else{
      const edge=e.type==='gate'?e.half-Math.abs(e.x-p.x):e.y-p.y;
      const loss=edge>.5?1:Math.min(p.count,2+Number(p.phase>=2&&p.count>10));
      // The first companion stays until the leader goes down with it.
      const n=p.bond&&loss<p.count?Math.min(loss,p.count-2):loss;
      p.count-=n;p.lost+=n;p.streak=0;
      emit(n?'hit':'flockShield',{n,e});
      if(!p.count){p.done=true;emit('lose',{});}
    }
  }
  function startFinale(){
    const companions=p.count-1;
    if(companions<p.goal){
      p.done=true;
      emit('short',{});
      return;
    }
    // Save the route before creating the timed dive. Each retry starts
    // with the same survivors and a fresh release window.
    remember(length);
    const create=typeof module!=='undefined'&&module.exports
      ? require('./finale.js').createFinale : createFinale;
    finale=create(p,name=>emit(name==='miss'?'diveFailed':name,{}));
    p.finale=finale.state;
    emit('finale',{});
  }
  function endFlight(dt,control){
    const f=p.finale;
    const steering=f.releasedAt===null ? control.x/8 : 0;
    finale.step(dt,control.fold,steering);
    if(f.stage==='done'){
      p.done=true;
      if(f.cleared)p.score+=f.count*450;
      emit(f.cleared?'win':'missDive',{});
    }
  }
  function steer(dt,control){
    const ox=p.x,oy=p.y;
    const dx=clamp(control.x,-8,8)-p.x,dy=clamp(control.y,-4.5,4.5)-p.y;
    const f=Math.min(1-Math.exp(-dt*9),(p.dive*4+15)*dt/(Math.hypot(dx,dy)||1));
    p.x+=dx*f;p.y+=dy*f;
    p.vx+=((p.x-ox)/dt-p.vx)*(1-Math.exp(-dt*10));
    p.vy+=((p.y-oy)/dt-p.vy)*(1-Math.exp(-dt*10));
  }
  function step(dt,control){
    if(p.done||p.wait||dt<=0)return;
    p.time+=dt;
    if(p.finale){endFlight(dt,control);return;}
    if(p.lesson)control=p.lesson.input(p,control,emit);
    // Start after the ability checkpoint so a retry gets a fresh pair and fresh input.
    if(p.phase===1&&!p.coach&&p.bond&&a[p.next]?.guidedPair)p.coach=coachFactory(p,emit);
    if(p.coach)control=p.coach.input(control);
    if(p.bondAt!=null&&p.time-p.bondAt>=1.15){
      p.bondAt=null;p.replyAt=p.time;emit('bond',{});
    }
    rally(!!control.deploy&&p.bond&&p.phase>=1&&p.next<a.length,dt);
    const hold=!!control.fold;
    if(hold!==p.holding){
      p.holding=hold;
      // Choose a shallow or steeper entry from the bird's bearing on mouse-down.
      // Keep that line through the dive. No continuous steering or lateral attraction.
      const bird=a[p.next];
      approach=0;
      if(hold&&!p.lesson&&!p.coach&&bird?.type==='flock'&&bird.born!=null&&bird.dz>0){
        const slope=Math.atan2(p.y-bird.y,bird.dz);
        approach=clamp((slope-.50)*2.75,-1,1);
      }
      if(hold||p.down>10)emit(hold?'dash':'pull',{});
    }
    p.dive+=(Number(hold)-p.dive)*(1-Math.exp(-dt*(hold?9:5.2)));
    steer(dt,control);
    // Build forward and downward velocity together. Integrated travel remains
    // consistent across frame rates, including a quick release and second dive.
    const drag=1-.09*p.fan;
    const tau=hold?RESPONSE:RECOVERY,terminal=hold?(DIVE_DOWN+approach*(approach<0?11:5))*drag:0,old=p.down;
    p.down=terminal+(old-terminal)*Math.exp(-dt/tau);
    p.drop+=terminal*dt+(old-p.down)*tau;
    const cruise=20+3*p.m/length;
    if(!hold)p.forward=Math.hypot(p.forward,Math.sqrt(Math.max(0,old*old-p.down*p.down))*.57);
    const target=(hold?DIVE_FORWARD-approach*5.5:cruise)*drag,glideTau=hold?.5:.82,prev=p.forward;
    p.forward=target+(prev-target)*Math.exp(-dt/glideTau);
    p.m=Math.min(length,p.m+target*dt+(prev-p.forward)*glideTau);
    p.speed=Math.hypot(p.forward,p.down);
    p.pitch=Math.atan2(p.down,p.forward);
    p.rush=clamp((p.speed-20)/35,0,1);
    p.storm=clamp((p.m-stormAt+145)/228,0,1)*(.68+.32*clamp((length-p.m)/140,0,1));
    p.spread=1.32-.74*p.dive+3.18*p.fan;
    p.reach=3.35*(p.boosts.includes('call')?1.25:1);
    const e=a[p.next];
    if(p.lesson){
      if(p.lesson.track(p,e,dt)){
        judge(e,true);
        p.next++;p.lesson=null;
      }
      return;
    }
    if(p.coach){
      if(p.coach.track(e,dt)){
        judge(e,true);
        p.next++;
        track(a[p.next]);
      }
      if(e.type==='flock')return;
    }
    if(e){
      track(e);
      const falling=e.type==='flock';
      const caught=falling&&p.aligned(e);
      // No reward for crossing the flight path. A missed flock keeps falling out of view.
      if(falling ? caught||e.dz< -12.5 : p.m>=e.at){
        judge(e,caught);if(p.done)return;
        if(p.coach)p.coach=null;
        p.next++;
        if(a[p.next])track(a[p.next]);
      }
    }
    if(p.phase<RESTS.length&&p.m>=RESTS[p.phase]){
      p.phase++;p.wait=true;emit('upgrade',{options:cards[p.phase-1]});
    }
    if(p.m>=stormAt&&p.phase===2){p.phase=3;emit('storm',{});}
    if(p.m>=length)startFinale();
  }
  return {state:p,step,choose,retry};
}
if(typeof module!=='undefined'&&module.exports)module.exports=createFlight;
