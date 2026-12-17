'use strict';

// Distance and descent are relative to the end of the rescue route.
// Let the pair answer each other before the first bird moves ahead.
const LEAD_AT = .9, LEAVE_AT = LEAD_AT + .98, DIVE_AT = LEAVE_AT + 1.27;
const OPEN_DEPTH = 231;
const CLOUD_TOP = 136;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));
const mix = (a, b, u) => a + (b - a) * u;
function smooth(x, start, end) {
  const u = clamp((x - start) / (end - start));
  return u * u * (3 - 2 * u);
}

function createFinale(route, cue) {
  const count = route.count - 1;
  const extra = count - route.goal;
  const p = {
    count, stage: 'glide', time: 0, age: 0,
    speed: route.speed, forward: route.forward, down: route.down, pitch: route.pitch,
    tuck: route.dive * .79, storm: route.storm,
    x: route.x, vx: route.vx, m: 0, drop: 0, deepest: 0, ascent: 0, peak: 23,
    signalAt: null, diveAt: null, releasedAt: null, clearAt: null, outcome: null, helped: false, cleared: false
  };
  const grace = .32 + extra * .043;
  const windowLength = .86 + extra * .048;
  let levelDrop = 0;
  let entrySpeed, entryAngle, entryFold, liftSpeed;

  function enter(stage) {
    p.stage = stage;
    p.age = 0;
  }

  function finishDive(reason) {
    entrySpeed = p.speed;
    entryAngle = p.pitch;
    entryFold = p.tuck;
    p.releasedAt = p.time;
    p.outcome = reason;
    if (reason === 'early' || reason === 'late') {
      enter('miss');
      cue('miss');
      return;
    }
    liftSpeed = entrySpeed * 1.65 + extra * 1.65 + (reason === 'sync' ? 12 : 0);
    enter('rise');
    cue('lift');
  }

  function dive(held) {
    const a = p.age;
    p.tuck = .89 * smooth(a, 0, .49);
    p.pitch = .78 * smooth(a, 0, 1.12) + .202 * smooth(a, .72, 4.85);
    p.speed = 23 + 28 * (1 - Math.exp(-a * 1.5)) + 39 * smooth(a, .36, 5.94);
    p.peak = Math.max(p.peak, p.speed);
    p.storm = .86 + .14 * smooth(a, .25, 3.2);
    const depth = p.drop - levelDrop;
    if (p.signalAt === null && depth >= OPEN_DEPTH) {
      p.signalAt = p.time;
      cue('open');
    }
    if (p.signalAt === null) {
      if (!held) {
        const secondsLeft = (OPEN_DEPTH - depth) / Math.max(1, p.down);
        finishDive(secondsLeft <= grace ? 'assist' : 'early');
      }
      return;
    }
    const lag = p.time - p.signalAt;
    if (lag > windowLength + grace) finishDive('late');
    else if (!held) finishDive(lag > windowLength ? 'assist' : 'sync');
  }

  function rise() {
    const a = p.age;
    const assisted = p.outcome === 'assist';
    // A short load on the wings, then accelerate through the upward arc.
    // The assisted downstroke takes a little longer to take the weight.
    const arcTime = assisted ? 1.38 : 1.12;
    const turn = smooth(a, 0, arcTime);
    const thrust = smooth(a / arcTime, .26, 1.13);
    const load = smooth(a / arcTime, 0, .26) * (1 - thrust);
    p.tuck = entryFold * (1 - smooth(a, 0, .205));
    if (assisted && a >= .43 && !p.helped) {
      p.helped = true;
      cue('assist');
    }
    const coast = p.cleared ? p.time - p.clearAt : 0;
    p.pitch = mix(entryAngle, -1.085, turn) * (1 - smooth(coast, .11, 1.84));
    const drive = mix(entrySpeed, liftSpeed, thrust) - load * (assisted ? 25 : 12);
    const brakeTime = (assisted ? .94 : 1.29) + extra * .024;
    p.speed = mix(drive, 26, smooth(coast, 0, brakeTime));
    if (coast >= 4.82) enter('done');
  }

  function step(dt, held, steer = 0) {
    if (p.stage === 'done' || dt <= 0) return;
    p.time += dt;
    p.age += dt;
    if (p.stage === 'glide' || p.stage === 'follow') {
      // Coast out of the player's last manoeuvre before the companion leads.
      const level = smooth(p.time, 0, .93);
      p.pitch = route.pitch * (1 - level);
      p.speed = mix(route.speed, 23, level);
      p.tuck = route.dive * .79 * (1 - level);
      p.storm = mix(route.storm, .86, smooth(p.time, 0, DIVE_AT));
      if (p.stage === 'glide' && p.time >= LEAD_AT) {
        enter('follow');
        cue('lead');
      }
      if (held && p.time >= DIVE_AT) {
        enter('dive');
        p.diveAt = p.time;
        levelDrop = p.drop;
        cue('dash');
      }
    }
    if (p.stage === 'dive') dive(held);
    else if (p.stage === 'rise') rise();
    else if (p.stage === 'miss') {
      const blend = smooth(p.age, 0, 1.24);
      p.tuck = entryFold * (1 - smooth(p.age, 0, .52));
      p.pitch = mix(entryAngle, p.outcome === 'late' ? .78 : .1, blend);
      p.speed = mix(entrySpeed, 22, blend);
      if (p.age >= 1.65) enter('done');
    }

    // Integrate along the flight path, including the negative vertical speed
    // above the bottom of the arc. The camera never teleports to the surface.
    const forward = p.speed * Math.cos(p.pitch);
    const down = p.speed * Math.sin(p.pitch);
    p.m += (p.forward + forward) * .5 * dt;
    p.drop += (p.down + down) * .5 * dt;
    p.forward = forward;
    p.down = down;
    p.deepest = Math.max(p.deepest, p.drop);
    p.ascent = p.deepest - p.drop;
    if (p.stage === 'rise') {
      p.storm = 1 - smooth(p.ascent, CLOUD_TOP - 13, CLOUD_TOP + 13);
      if (!p.cleared && p.ascent >= CLOUD_TOP) {
        // Resolve the crossing within the step. At full speed one step
        // spans more than the extra height gained from a single bird.
        p.clearAt = p.time - (p.ascent - CLOUD_TOP) / -p.down;
        p.cleared = true;
        cue('clear');
      }
    }
    const before = p.x;
    p.x = mix(p.x, clamp(steer, -1, 1) * 5, 1 - Math.exp(-dt * 3.4));
    p.vx = mix(p.vx, (p.x - before) / dt, 1 - Math.exp(-dt * 8));
  }
  return {state: p, step};
}

// Brief suspension on a successful release, after the player's timing is locked.
function flightPace(p, reduced) {
  if (p.stage !== 'rise' || reduced) return 1;
  return 1 - .42 * smooth(p.age, 0, .036) * (1 - smooth(p.age, .082, .185));
}
if (typeof module !== 'undefined') module.exports = {createFinale, flightPace};
