/* Reimplementation from observed desktop motion, not code from the reference. */
(() => {
  const stage = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const hero = document.getElementById('top');
  const footer = hero.querySelector('.hero-foot');
  const work = document.getElementById('work');
  const about = document.getElementById('about');
  const skills = document.getElementById('skills');
  const rows = [...skills.querySelector('.skill-list').children];
  const headings = rows.map(row => row.querySelector('h3'));
  const aboutLines = [...about.querySelectorAll('#about-heading > span')];
  const aboutBody = [...about.querySelectorAll('.about-body > p')];
  const aboutLabel = about.querySelector('.chapter-label');
  const skillsLabel = skills.querySelector('.chapter-label');
  let paintFrame = 0, wheelFrame = 0, goal = 0, pos = 0, applied = 0, stamp = 0;
  let active = false, focusRow = null, aboutSeen = false, bodySeen = false;
  let pointerX = 0, pointerY = 0;
  const enteredRows = new Set();
  const chapterTarget = target => target instanceof Element && target.closest('#about, #skills');

  function setup() {
    if (active || !stage.matches || reduced.matches) return;
    active = true;
    about.dataset.refLive = '';
    skills.dataset.refLive = '';
    aboutLines.forEach((line, i) => line.style.setProperty('--ref-delay', i * 70 + 'ms'));
    aboutBody.forEach((p, i) => p.style.setProperty('--ref-delay', i * 120 + 'ms'));
  }

  function dispose() {
    stopWheel();
    if (!active) return;
    for (const node of [aboutLabel, skillsLabel, ...aboutLines, ...aboutBody, ...rows]) {
      node.classList.remove('ref-on', 'ref-focus');
      node.style.removeProperty('--ref-delay');
    }
    enteredRows.clear();
    aboutSeen = bodySeen = false;
    focusRow = null;
    delete about.dataset.refLive;
    delete skills.dataset.refLive;
    footer.style.removeProperty('--ref-foot-offset');
    footer.style.removeProperty('--ref-control-visible');
    pointer.hidden = true;
    active = false;
  }

  function paint() {
    paintFrame = 0;
    if (!active) return;
    const vh = innerHeight;
    const top = el => el.getBoundingClientRect().top;
    const heroHeight = hero.offsetHeight;
    const footerOffset = Math.min(heroHeight * .38, scrollY * .22);
    const showMotionControl = top(work) > vh * .22;
    const headlineIn = !aboutSeen && top(aboutLines[0]) <= vh * .78;
    const biosIn = !bodySeen && top(aboutBody[0]) <= vh * .83;
    const labelA = top(aboutLabel) < vh * .92;
    const labelB = top(skillsLabel) < vh * .92;
    const openingRows = rows.filter((row, i) => !enteredRows.has(row) && top(headings[i]) <= vh * .79);
    let nextRow = rows[0], distance = Infinity;
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      const d = Math.abs((box.top + box.height * .5) - vh * .5);
      if (d < distance) { distance = d; nextRow = row; }
    }

    footer.style.setProperty('--ref-foot-offset', footerOffset.toFixed(2) + 'px');
    footer.style.setProperty('--ref-control-visible', showMotionControl ? 'visible' : 'hidden');

    // One-time text reveals, independently of the reversible scroll focus.
    if (headlineIn) {
      aboutSeen = true;
      aboutLines.forEach(line => line.classList.add('ref-on'));
    }
    if (biosIn) {
      bodySeen = true;
      aboutBody.forEach(p => p.classList.add('ref-on'));
    }
    aboutLabel.classList.toggle('ref-on', labelA);
    skillsLabel.classList.toggle('ref-on', labelB);
    for (const row of openingRows) {
      enteredRows.add(row);
      row.classList.add('ref-on');
    }
    if (nextRow !== focusRow) {
      focusRow?.classList.remove('ref-focus');
      nextRow.classList.add('ref-focus');
      focusRow = nextRow;
    }
    if (!pointer.hidden && !chapterTarget(document.elementFromPoint(pointerX, pointerY))) pointer.hidden = true;
  }
  function queuePaint() { if (!paintFrame) paintFrame = requestAnimationFrame(paint); }
  function stopWheel() {
    if (wheelFrame) cancelAnimationFrame(wheelFrame);
    wheelFrame = 0;
  }
  const limit = n => Math.min(Math.max(0,root.scrollHeight-innerHeight),Math.max(0,n));
  function glide(t) {
    if (!active || Math.abs(scrollY-applied) > 2 || document.querySelector('dialog[open]')) { stopWheel(); return; }
    const dt = Math.max(1,Math.min(50,t-stamp));
    stamp=t;
    const target=limit(goal);
    pos += (target-pos)*(1-Math.exp(-dt/132));
    const done=Math.abs(target-pos)<.9;
    scrollTo({top:done ? target : pos,behavior:'instant'});
    applied=scrollY;
    wheelFrame=done ? 0 : requestAnimationFrame(glide);
  }

  addEventListener('wheel', event => {
    const nested = event.target instanceof Element && event.target.closest('dialog');
    if (!active || root.dataset.entry || nested || event.defaultPrevented || !event.cancelable ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) || !event.deltaY) { stopWheel(); return; }
    const unit = event.deltaMode===1 ? 36 : event.deltaMode===2 ? innerHeight*.86 : 1;
    const delta = Math.max(-innerHeight*1.25,Math.min(innerHeight*1.25,event.deltaY*unit)) * (2 / 3);
    if (!wheelFrame || Math.abs(scrollY-applied)>2) {
      stopWheel();
      pos = applied = goal = scrollY;
      stamp = performance.now();
    } else if (Math.sign(delta) !== Math.sign(goal-pos)) {
      goal = pos;
    }
    const target = limit(goal+delta);
    if (!wheelFrame && target===scrollY) return;
    event.preventDefault();
    goal=target;
    if (!wheelFrame) wheelFrame=requestAnimationFrame(glide);
  }, {passive:false});
  addEventListener('scroll',queuePaint,{passive:true});
  ['pointerdown','keydown','hashchange','pagehide'].forEach(name=>addEventListener(name,stopWheel,{passive:true}));
  addEventListener('resize',queuePaint,{passive:true});
  addEventListener('pageshow',queuePaint);
  [stage,reduced].forEach(m=>m.addEventListener('change',()=>{if (stage.matches&&!reduced.matches) setup();else dispose();queuePaint()}));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopWheel();else queuePaint()});
  document.fonts?.ready.then(queuePaint);
  const pointer = document.createElement('span');
  pointer.className = 'ref-pointer';
  pointer.setAttribute('aria-hidden','true');
  pointer.hidden = true;
  document.body.append(pointer);
  addEventListener('pointermove', event => {
    if (!active || event.pointerType !== 'mouse' || !chapterTarget(event.target) || document.querySelector('dialog[open]')) {
      pointer.hidden = true;
      return;
    }
    pointerX = event.clientX;
    pointerY = event.clientY;
    pointer.style.transform = `translate3d(${pointerX}px,${pointerY}px,0)`;
    pointer.hidden = false;
  }, {passive:true});
  document.documentElement.addEventListener('pointerleave', () => { pointer.hidden = true; });
  document.addEventListener('focusin', event => {
    if (event.target.closest?.('dialog')) pointer.hidden = true;
  });

  const sound = document.querySelector('.ref-sound');
  let context, soundOn = false;
  try { soundOn = localStorage.getItem('lx-desktop-sound') === 'on'; } catch {}
  function syncSound() {
    sound.hidden = !stage.matches;
    sound.setAttribute('aria-pressed', String(soundOn));
    sound.querySelector('.ref-sound-text').textContent = soundOn ? 'Sound on' : 'Sound off';
  }
  function cue() {
    if (!soundOn || !stage.matches || !window.AudioContext) return;
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') context.resume().catch(() => {});
      const start = context.currentTime;
      const tone = context.createOscillator(), gain = context.createGain();
      tone.type = 'sine';
      tone.frequency.setValueAtTime(523.25, start);
      tone.frequency.exponentialRampToValueAtTime(659.25, start + .12);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(.034, start + .028);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .22);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + .23);
    } catch { /* visual controls remain usable without an audio output */ }
  }
  syncSound();
  stage.addEventListener('change', syncSound);
  sound.addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem('lx-desktop-sound', soundOn ? 'on' : 'off'); } catch {}
    syncSound();
    if (soundOn) cue();
  });
  document.querySelectorAll('.hero-explore,.mast a[href="#about"],.mast a[href="#work"],.mast .wordmark').forEach(link => {
    link.addEventListener('click', event => {
      if (!active || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      cue();
      const id = link.hash;
      try {
        if (location.hash !== id) history.pushState(null, '', id);
      } catch { return; }
      event.preventDefault();
      stopWheel();
      if (id === '#top') scrollTo({top: 0, behavior:'smooth'});
      else (id === '#work' ? work : about).scrollIntoView({behavior:'smooth'});
    });
  });
  setup();
  queuePaint();
})();
