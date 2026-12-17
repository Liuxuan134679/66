'use strict';
// Keep the first encounter within reach until the player makes both gestures.
function createOpening() {
  const greetAt=2.12, passAt=3.73, fallAt=5.72, readyAt=7.69;
  const lesson={stage:'meet',progress:0,pace:1,side:0,height:0,input,track};
  function input(p,control,emit){
    const t=p.time;
    if(lesson.stage==='meet'&&t>=greetAt){
      lesson.stage='greet';emit('hello',{});
    }
    if(lesson.stage==='greet'&&t>=fallAt){
      lesson.side=p.x;lesson.height=p.y;
      lesson.stage='fall';emit('falter',{e:p.events[0]});
    }
    if(lesson.stage==='fall'&&(t>=readyAt||control.fold&&t>=fallAt+.82))lesson.stage='wait';
    if(lesson.stage==='wait'&&control.fold)lesson.stage='chase';
    if(lesson.stage==='chase'&&!control.fold)lesson.stage='wait';
    if(lesson.stage==='release'&&!control.fold)lesson.stage='join';
    const aim=smooth(t,fallAt,fallAt+1.28);
    const u=lesson.progress;
    return {
      x:mix(.68*control.x,lesson.side-2*u+.06*control.x,aim),
      y:mix(.7*control.y,lesson.height+.05*control.y,aim),
      fold:lesson.stage==='chase'||lesson.stage==='release'
    };
  }
  function track(p,e,dt){
    const t=p.time,near=smooth(t,.56,2.03),ahead=smooth(t,passAt,fallAt);
    const fall=smooth(t,fallAt,readyAt+.22);
    e.born=0;e.breakAt=fallAt;e.opening=true;
    e.greeting=t-greetAt;
    // The chase uses the actual closing speed. An early release gives the bird space to slip away.
    if(lesson.stage==='chase'){
      lesson.progress=Math.min(1,lesson.progress+dt*Math.max(0,p.forward-17)/21.6);
      if(lesson.progress===1&&p.down>16)lesson.stage='release';
    }else if(lesson.stage==='wait'){
      lesson.progress=Math.max(0,lesson.progress-dt*.5);
    }
    const u=lesson.progress;
    e.x=mix(p.x,lesson.side,fall)-mix(6,2.65,near)-1.12*ahead+.1*Math.sin(t*1.8);
    e.y=p.y+mix(-1.2,.87,near)+4.32*ahead-16.6*fall+8.66*u*u+.13*Math.sin(t*2.8);
    e.dz=mix(-5.8,.67,near)+30*ahead-4.7*fall-21.9*u;
    e.scale=.5+.48*ahead;
    // Count only the approach toward the course, keeping the scenery moving during long waits.
    e.distance=Math.max(e.distance||0,57*smooth(t,0,readyAt)+35*u);
    p.runIn+=p.m-e.distance;
    p.m=e.distance;
    return lesson.stage==='join';
  }
  return lesson;
}

function openingPace(lesson,wall,held,reduced){
  const waiting=(lesson.stage==='wait'&&!held)||lesson.stage==='release';
  const target=waiting?(reduced?.44:.145):1;
  lesson.pace=mix(lesson.pace,target,1-Math.exp(-wall*(waiting?10:24)));
  return lesson.pace;
}
