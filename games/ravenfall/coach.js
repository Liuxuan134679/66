'use strict';
// The first double fall uses the regular dive, range test, escort, tally and gate.
// Hold the encounter in reach while the player works out the two gestures.
function createCoach(p,emit){
  const pair=p.events[p.next],gate=p.events[p.next+1];
  const c={stage:'approach',side:0,progress:0,pace:1,signalAt:null,bankAt:null,input,track};
  pair.breakAt=1.65;
  pair.drift=1;
  gate.x=gate.base=0;
  const entry=p.m,entryX=p.x,entryY=p.y;
  function input(control){
    const age=pair.born==null?0:p.time-pair.born;
    if(c.stage==='approach'&&age>=3.28){
      c.stage='send';
      c.signalAt=p.time;
      emit('offer',{});
    }
    if(c.stage==='send'){
      if(!c.side||Math.abs(control.x)>.72)c.side=control.x<-.72?-1:1;
      if(control.deploy)c.stage='launch';
    }
    // Let the companion leave the formation before the player can dive,
    // even when both buttons are already down.
    if(c.stage==='launch'||c.stage==='dive'||c.stage==='chase'){
      if(!control.deploy)c.stage='send';
      else if(p.fan>=.85)c.stage=control.fold?'chase':'dive';
    }
    c.stillDiving=!!control.fold&&p.pendingAt!=null;
    if(c.stage==='escort'){
      if(!control.deploy)c.stage='return';
      else if(p.time-p.pendingAt>(c.stillDiving?1.52:.89)){
        c.stage='recall';c.signalAt=p.time;
        emit('returnCall',{});
      }
    }
    if(c.stage==='recall'&&!control.deploy)c.stage='return';
    if(c.stage==='return'&&!p.pending){
      c.stage='gate';c.bankAt=p.time;
    }
    const departing=c.stage==='launch'||c.stage==='dive'||c.stage==='chase';
    const outside=c.stage==='escort'||c.stage==='recall';
    const centre=smooth(p.m,entry,pair.at+17);
    const align=p.pendingAt!=null?smooth(p.time-p.pendingAt,.05,1.17):0;
    const aim=c.side*2.68*smooth(c.progress,0,.86)*(1-align);
    return {
      x:mix(entryX,aim+control.x*.085,centre),
      y:mix(entryY,control.y*.08,centre),
      fold:c.stage==='chase',deploy:departing||outside
    };
  }
  function limit(at){
    if(p.m<=at)return;
    p.runIn+=p.m-at;
    p.m=at;
  }
  function track(e,dt){
    if(e===gate){
      // No timeout while the companion is away. Reserve room to see the return.
      if(p.pending)limit(gate.at-25);
      return false;
    }
    if(p.m<e.at)return false;
    if(e.born==null){
      e.born=p.time;
      emit('call',{e});
    }
    const age=p.time-e.born;
    if(age>=e.breakAt&&!e.faltered){
      e.faltered=true;emit('falter',{e});
    }
    if(c.stage==='chase')c.progress=Math.min(1,c.progress+dt*Math.max(0,p.forward-15)/22);
    else c.progress=Math.max(0,c.progress-dt*.54);
    const u=c.progress,fall=smooth(age,e.breakAt,3.64);
    const spread=smooth(age,.93,3.38);
    e.x=1.46+1.96*spread;
    e.sideX=-e.x;
    e.y=p.y+6.4-17.4*fall+8.22*u*u+.15*Math.sin(age*2.5);
    e.dz=36-10*smooth(age,0,3.5)-21.4*u;
    // Retrying a gesture must never move the course backwards.
    limit(Math.max(c.furthest||0,e.at+64+39*u));
    c.furthest=p.m;
    if(c.stage==='chase'&&u===1&&p.fan>.89&&p.aligned(e)){
      c.stage='escort';
      return true;
    }
    return false;
  }
  return c;
}
function coachPace(c,wall,reduced){
  const waiting=c.stage==='dive'||c.stage==='send'||c.stage==='recall';
  const target=waiting?(reduced?.46:.16):1;
  c.pace=mix(c.pace,target,1-Math.exp(-wall*(waiting?8:15)));
  return c.pace;
}
