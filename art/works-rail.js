(() => {
  'use strict';
  const section = document.querySelector('#work');
  if (!section) return;
  const desktop = matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const list = [...section.querySelectorAll('.project-link')];
  const imgs = [...section.querySelectorAll('.mo-pc__visual img')];
  const chapterLabel = section.querySelector('.chapter-label');
  const staticHeading = section.getAttribute('aria-labelledby');
  const staticDialog = document.getElementById('project-dialog');
  if (list.length < 2 || list.length !== imgs.length) return;
  const ratioOf = img => img.getAttribute('width') / img.getAttribute('height');
  const data = list.map((button, i) => {
    const path = imgs[i].getAttribute('src');
    const entry = button.closest('li');
    const info = entry.querySelector('p');
    return {
      title: button.querySelector('.project-title').textContent.trim(), path,
      overview: entry.querySelector('.project-info').content,
      alt: imgs[i].alt, ratio: ratioOf(imgs[i]), set: imgs[i].getAttribute('srcset'),
      subtitle: info.querySelector('.project-subtitle').textContent,
      type: info.querySelector('.project-type').textContent,
      focus: info.querySelector('.project-focus').textContent,
      pictures: [...entry.querySelector('.project-gallery').content.children]
    };
  });
  const n2 = n => String(n).padStart(2, '0');
  const node = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt) e.textContent = txt;
    return e;
  };
  const image = (path, alt = '', lazy = false) => {
    const img = node('img');
    img.src = path;
    img.alt = alt;
    img.decoding = 'async';
    if (lazy) img.loading = 'lazy';
    return img;
  };
  let stage, track, count, cursor, modal, scroller, hero, title, caseBody, chips, gallery, closeControl, cards;
  let caseBar, casePage, titleInk, nextButton, nextName, nextNum, nextPreview, nextImg, caseCursor, reveal;
  let caseMotion = null, paper = null, phase = 'idle';
  let mode = false, raf = 0, sizeDirty = true, measure, active = 0;
  let pointer;
  let displayed, displayedY, lastInputY, lastFrameTime = 0, lastDirection = 0;
  let current = 0, fromIndex = 0, savedY = 0, savedDisplayY, trigger = null, busy = false;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const label = i => n2(i + 1) + ' / ' + n2(data.length);
  function init() {
    stage = node('div', 'works-pin');
    const top = node('header', 'works-head');
    const headTitle = node('h2', 'chapter-label', chapterLabel.textContent.trim());
    headTitle.id = 'works-film-heading';
    headTitle.lang = chapterLabel.lang;
    count = node('span', 'works-count', label(0));
    top.append(headTitle, count);
    track = node('div', 'works-track');
    cards = data.map((item, i) => {
      const card = node('article', 'works-entry');
      card.setAttribute('aria-label', item.title);
      const copy = node('div', 'works-copy');
      const kicker = node('p', 'works-kicker', n2(i + 1) + ' / ' + item.subtitle);
      const h = node('h3', 'works-title');
      const makeButton = (cls, caption, showCursor) => {
        const b = node('button', 'works-open ' + cls, caption);
        b.type = 'button';
        b.setAttribute('aria-label', '查看作品 ' + item.title);
        b.setAttribute('aria-haspopup', 'dialog');
        b.addEventListener('click', () => openCase(i, b));
        b.addEventListener('focus', () => {
          if (!mode || modal.open || busy || !measure || !b.matches(':focus-visible')) return;
          const r = b.getBoundingClientRect();
          if (r.left < 8 || r.right > innerWidth - 8 || r.top < 0 || r.bottom > innerHeight) {
            scrollTo({top: Math.round(positionForCard(i)), behavior:'instant'});
            render(performance.now(), true);
          }
        });
        if (showCursor) b.dataset.worksHover = '';
        return b;
      };
      const titleButton = makeButton('works-title-button', item.title, true);
      h.append(titleButton);
      const dl = node('dl', 'works-meta');
      dl.append(node('dt', '', '项目类型'), node('dd', '', item.type), node('dt', '', '作品方向'), node('dd', '', item.focus));
      const cta = makeButton('works-cta', '', false);
      const arrow = node('span', '', '→');
      arrow.setAttribute('aria-hidden', 'true');
      cta.append(node('span', '', '查看作品'), arrow);
      copy.append(kicker, h, dl, cta);
      const cover = makeButton('works-cover', '', true);
      cover.style.aspectRatio = item.ratio;
      const img = image(item.path, item.alt);
      if (item.set) {
        img.srcset = item.set;
        img.sizes = '55vw';
      }
      cover.append(img);
      card.append(copy, cover);
      for (let j = 0; j < 2; j++) {
        const fig = node('figure', 'works-inset works-inset--' + (j ? 'close' : 'wide'));
        fig.setAttribute('aria-hidden', 'true');
        const pic = item.pictures[j].cloneNode();
        pic.sizes = j ? '20vw' : '32vw';
        fig.append(pic);
        card.append(fig);
      }
      track.append(card);
      return {card, cover};
    });
    stage.append(top, track);
    stage.hidden = true;
    section.append(stage);
    cursor = node('div', 'works-follower', 'OPEN');
    cursor.hidden = true;
    cursor.setAttribute('aria-hidden', 'true');
    document.body.append(cursor);
    document.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'touch') return clearPointer();
      pointer = {x: ev.clientX, y: ev.clientY};
      updateCursor(ev.target);
    }, {passive:true});
    document.addEventListener('pointerout', ev => {
      if (!ev.relatedTarget) clearPointer();
    }, {passive:true});
    addEventListener('blur', clearPointer);
    initCase();
    new ResizeObserver(() => {
      if (mode) schedule(true);
    }).observe(document.querySelector('main'));
  }
  function hideCursor() { if (cursor) cursor.hidden = true; }
  function clearPointer() {
    pointer = null;
    hideCursor();
  }
  function updateCursor(target) {
    if (!mode || modal.open || !target?.closest?.('[data-works-hover]')) return hideCursor();
    cursor.style.translate = `calc(${pointer.x}px - 50%) calc(${pointer.y}px - 50%)`;
    cursor.hidden = false;
  }
  function sync() {
    const on = desktop.matches && innerHeight >= 630;
    if (mode === on || (on && staticDialog.open)) return;
    const focused = list.indexOf(document.activeElement);
    if (on && !stage) init();
    mode = on;
    if (!stage) return;
    section.classList.toggle('works-enhanced', on);
    stage.hidden = !on;
    section.setAttribute('aria-labelledby', on ? 'works-film-heading' : staticHeading);
    if (!on && modal.open) endCase();
    if (on) {
      sizeDirty = true;
      render(performance.now(), true);
      if (focused >= 0) {
        scrollTo({top: Math.round(positionForCard(focused)), behavior:'instant'});
        render(performance.now(), true);
        cards[focused].cover.focus({preventScroll:true});
      }
    }
    else {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      section.style.removeProperty('--works-span');
      section.style.removeProperty('--works-h');
      section.style.removeProperty('scroll-margin-top');
      hideCursor();
    }
  }
  const RAMP = .16;
  const RAMP_DISTANCE = .105;
  const linearSegment = (1 - 2 * RAMP_DISTANCE) / (1 - 2 * RAMP);
  const rampSlope = linearSegment * RAMP / RAMP_DISTANCE;
  const accel = t => t * t * (3 - rampSlope + (rampSlope - 2) * t);
  const easeFade = t => t < .5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
  function pose(y, m) {
    // Section enters at -h, pins for span, then exits over the next h.
    const u = clamp((y - m.start + m.h) / (m.span + 2 * m.h), 0, 1);
    const progress = u < RAMP ? RAMP_DISTANCE * accel(u / RAMP)
      : u > 1 - RAMP ? 1 - RAMP_DISTANCE * accel((1 - u) / RAMP)
        : RAMP_DISTANCE + (u - RAMP) * linearSegment;
    const envelope = easeFade(clamp((Math.min(u, 1 - u) - .054) / (RAMP - .054), 0, 1));
    return {x: m.startX - m.travel * progress, envelope};
  }
  function positionForCard(index) {
    const m = measure;
    const targetX = -index * m.step;
    let lo = m.start;
    let hi = m.start + m.span;
    for (let j = 0; j < 20; j++) {
      const mid = (lo + hi) / 2;
      if (pose(mid, m).x > targetX) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function schedule(needsMeasure = false) {
    if (!mode) return;
    sizeDirty ||= needsMeasure;
    if (!raf) raf = requestAnimationFrame(now => {raf = 0; render(now);});
  }
  function render(now = performance.now(), snap = false) {
    if (!mode || modal.open) return;
    if (sizeDirty || !measure) {
      sizeDirty = false;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const step = cards[1].card.offsetLeft - cards[0].card.offsetLeft;
      const trackWidth = track.offsetWidth; // Decorative overflow must not change the timing.
      const span = Math.max(h, Math.ceil(trackWidth - w + h * .405));
      const startX = .65 * w;
      const travel = startX + trackWidth - .33 * w;
      if (section.style.getPropertyValue('--works-h') !== h + 'px') section.style.setProperty('--works-h', h + 'px');
      if (section.style.getPropertyValue('--works-span') !== span + 'px') section.style.setProperty('--works-span', span + 'px');
      const start = section.getBoundingClientRect().top + scrollY;
      const changed = !measure || measure.w !== w || measure.h !== h || measure.span !== span || Math.abs(measure.start - start) > .5;
      measure = {w,h,step,span,start,startX,travel,
        coverMid:cards[0].cover.offsetLeft + cards[0].cover.offsetWidth / 2};
      // Align #work with the first complete card after the horizontal entrance.
      section.style.scrollMarginTop = 'calc(-1 * var(--nav-h) - ' + (positionForCard(0) - start) + 'px)';
      snap ||= changed;
    }
    const m = measure;
    if (!m.step) return;
    const inputY = scrollY;
    const inRange = inputY >= m.start - m.h && inputY <= m.start + m.span + m.h;
    const direction = Math.sign(inputY - (lastInputY ?? inputY));
    const reversed = direction && lastDirection && direction !== lastDirection;
    if (snap || !inRange || displayedY === undefined) {
      displayedY = inputY;
    } else {
      // Short tracking decay for detented wheels. On reversal do not spend
      // extra frames catching up in the direction the user just abandoned.
      if (reversed && Math.sign(inputY - displayedY) !== direction) displayedY = lastInputY;
      const lagLimit = m.w * .17;
      displayedY = clamp(displayedY, inputY - lagLimit, inputY + lagLimit);
      const dt = clamp(now - lastFrameTime, 8, 40);
      displayedY += (inputY - displayedY) * (1 - Math.exp(-dt / 46));
      if (Math.abs(inputY - displayedY) < .3) displayedY = inputY;
    }
    if (direction) lastDirection = direction;
    lastInputY = inputY;
    lastFrameTime = now;
    const sample = pose(displayedY, m);
    displayed = sample.x;
    track.style.transform = 'translate3d(' + displayed.toFixed(2) + 'px,0,0)';
    track.style.opacity = sample.envelope.toFixed(3);
    // Counter follows the displayed cover, including while the wheel settles.
    const slot = (m.w / 2 - m.coverMid - displayed) / m.step;
    while (active < cards.length - 1 && slot > active + .55) active++;
    while (active > 0 && slot < active - .55) active--;
    const str = label(active);
    if (count.textContent !== str) count.textContent = str;
    for (let i = 0; i < cards.length; i++) {
      const x = displayed + m.step * i;
      const high = clamp(-(x + .72 * m.w) * .06, -.11 * m.w, .11 * m.w);
      const low = clamp((x + 1.025 * m.w) * .14, -.20 * m.w, .20 * m.w);
      cards[i].card.style.setProperty('--works-parallax', high.toFixed(1) + 'px');
      cards[i].card.style.setProperty('--works-parallax-b', low.toFixed(1) + 'px');
    }
    // The cover can move under a stationary pointer while the rail eases.
    updateCursor(pointer && sample.envelope > 0 ? document.elementFromPoint(pointer.x, pointer.y) : null);
    if (inRange && displayedY !== inputY) schedule();
  }
  const caseEase = 'cubic-bezier(.19,1,.22,1)';
  const flightEase = 'cubic-bezier(.77,0,.18,1)';
  const timings = {open: 940, next: 1150, leave: 650, fade: 410};
  function initCase() {
    modal = node('dialog', 'works-case');
    modal.id = 'works-case';
    modal.setAttribute('aria-labelledby', 'works-case-title');
    scroller = node('div', 'works-case-scroll');
    scroller.tabIndex = 0;
    scroller.setAttribute('role', 'region');
    scroller.setAttribute('aria-label', '作品详情');
    caseBar = node('header', 'works-case-bar');
    closeControl = node('button', 'works-case-close');
    closeControl.type = 'button';
    const back = node('span', 'works-case-back-arrow', '←');
    back.setAttribute('aria-hidden', 'true');
    closeControl.append(back, node('span', 'works-case-underline', '返回作品'));
    chips = node('span', 'works-case-meta');
    caseBar.append(closeControl, chips);
    casePage = node('div', 'works-case-page');
    const topCase = node('section', 'works-case-hero');
    const heroSpace = node('div', 'works-case-cover-space');
    hero = node('img', 'works-case-cover');
    hero.dataset.casePaper = '';
    hero.decoding = 'async';
    title = node('h2', 'works-case-title');
    title.id = 'works-case-title';
    title.tabIndex = -1;
    titleInk = node('span');
    title.append(titleInk);
    heroSpace.append(hero);
    topCase.append(heroSpace, title);

    caseBody = node('section', 'works-case-body');
    gallery = node('div', 'works-case-gallery');

    const footer = node('section', 'works-case-next');
    const nextHead = node('div', 'works-case-next-head');
    nextNum = node('span', 'works-case-next-number');
    nextHead.append(node('h3', 'works-case-meta', '( 下一件 / NEXT PROJECT )'), nextNum);
    nextButton = node('button', 'works-case-next-title');
    nextButton.type = 'button';
    nextName = node('span');
    nextButton.append(nextName);
    nextPreview = node('button', 'works-case-next-preview');
    nextPreview.type = 'button';
    nextImg = node('img');
    nextImg.alt = '';
    nextImg.dataset.casePaper = '';
    nextImg.decoding = 'async';
    nextPreview.append(nextImg);
    footer.append(nextHead, nextButton, nextPreview);
    casePage.append(topCase, caseBody, gallery, footer);
    scroller.append(casePage);
    caseCursor = node('span', 'works-case-cursor', 'OPEN');
    caseCursor.hidden = true;
    caseCursor.setAttribute('aria-hidden', 'true');
    modal.append(caseBar, scroller, caseCursor);
    document.body.append(modal);
    paper = casePaper(scroller, modal);

    closeControl.addEventListener('click', closeCase);
    modal.addEventListener('cancel', ev => { ev.preventDefault(); closeCase(); });
    modal.addEventListener('close', restore);
    [nextButton, nextPreview].forEach(el => el.addEventListener('click', advanceCase));
    const hide = () => { caseCursor.hidden = true; };
    modal.addEventListener('pointermove', ev => {
      if (phase !== 'idle' || ev.pointerType === 'touch' ||
          !ev.target.closest('.works-case-next-title,.works-case-next-preview')) return hide();
      caseCursor.style.transform = 'translate3d(' + (ev.clientX - 41) + 'px,' + (ev.clientY - 41) + 'px,0)';
      caseCursor.hidden = false;
    }, {passive:true});
    modal.addEventListener('pointerleave', hide);
    scroller.addEventListener('scroll', hide, {passive:true});
    if ('IntersectionObserver' in window) {
      reveal = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          reveal.unobserve(entry.target);
        }
      }, {root:scroller, rootMargin:'0px 0px -6% 0px', threshold:.07});
    }
  }
  // Section-local scroll and paper motion. The outer Works rail keeps its original scroll path.
  function casePaper(pane, dialog) {
    const pad = 50, stride = 6;
    const layers = new Map();
    let request = 0, desired = null, position = 0, lastWritten = null;
    let before = 0, previousTime = 0, velocity = 0, energy = 0;
    const lerp = (from, to, rate, dt) => from + (to - from) * -Math.expm1(-rate * dt);
    const enabled = () => dialog.open && phase === 'idle' && animateCase();

    function remove(img, state) {
      state.canvas.remove();
      img.classList.remove('works-paper-live');
      layers.delete(img);
    }
    function clear() {
      layers.forEach((state, img) => remove(img, state));
    }
    function reset() {
      if (request) cancelAnimationFrame(request);
      request = 0; desired = null; lastWritten = null;
      before = pane.scrollTop; previousTime = 0; velocity = 0; energy = 0;
      clear();
    }
    function wake() {
      if (!request && enabled()) {
        if (!previousTime) previousTime = performance.now();
        request = requestAnimationFrame(tick);
      }
    }
    function wheel(event) {
      if (!enabled() || event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
          !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      // Don't swallow wheel input intended for any future independent inner scroller.
      if (event.target.closest('[data-case-native-scroll]')) return;
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 17 : event.deltaMode === 2 ? pane.clientHeight : 1;
      const delta = event.deltaY * scale * (2 / 3);
      if (desired === null || Math.sign(delta) !== Math.sign(desired - position)) {
        position = desired = pane.scrollTop;
      }
      desired = clamp(desired + delta, 0, Math.max(0, pane.scrollHeight - pane.clientHeight));
      wake();
    }
    function draw(img, rect, seconds, force, vw, vh) {
      let state = layers.get(img);
      if (!state) {
        const canvas = node('canvas', 'works-case-paper-layer');
        canvas.setAttribute('aria-hidden','true');
        const ctx = canvas.getContext('2d', {alpha:true});
        if (!ctx) return;
        const host = img.parentElement;
        host.append(canvas);
        state = {canvas, ctx};
        layers.set(img, state);
      }
      const {canvas,ctx} = state;
      const w = rect.width, h = rect.height;
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      const logicalW = Math.ceil(w + 2*pad), logicalH = Math.ceil(h + 2*pad);
      const rw = Math.ceil(logicalW*dpr), rh = Math.ceil(logicalH*dpr);
      if (canvas.width !== rw || canvas.height !== rh) {
        canvas.width = rw; canvas.height = rh;
        canvas.style.width = logicalW + 'px'; canvas.style.height = logicalH + 'px';
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,logicalW,logicalH);
      const sourceY = img.naturalHeight / h;
      const lens = vh*.5/Math.tan(25*Math.PI/180);
      const cy = vh*.5-rect.top, cx = vw*.5-rect.left;
      const project = localY => {
        const wave = Math.sin((localY+rect.top)*-.0055+seconds*.8);
        const z = wave * Math.min(34, force*6.8);
        return lens/(lens-z);
      };
      for (let y = 0; y < h; y += stride) {
        const b = Math.min(h,y+stride);
        const za = project(y), zb = project(b), z = (za+zb)*.5;
        const ay = (y-cy)*za + cy;
        const by = (b-cy)*zb + cy;
        // Soft perspective, not an image translated away from its reserved box.
        ctx.drawImage(img,0,y*sourceY,img.naturalWidth,(b-y)*sourceY,
          pad+cx*(1-z),pad+ay,w*z,Math.max(.25,by-ay)+(b<h ? .42 : 0));
      }
      img.classList.add('works-paper-live');
    }
    function paint(now) {
      const visible = new Set();
      const vw = pane.clientWidth, vh = pane.clientHeight;
      for (const img of pane.querySelectorAll('[data-case-paper]')) {
        const rect = img.getBoundingClientRect();
        if (rect.bottom < -pad || rect.top > vh+pad || rect.width < 2 || !img.complete || !img.naturalWidth) continue;
        visible.add(img);
        draw(img,rect,now/1000,energy,vw,vh);
      }
      layers.forEach((state,img) => {if (!visible.has(img)) remove(img,state);});
    }
    function tick(now) {
      request = 0;
      if (!enabled()) return reset();
      const dt = clamp((now-previousTime)/1000,.008,.05);
      previousTime = now;
      if (desired !== null) {
        position = lerp(position,desired,4.5,dt);
        const done = Math.abs(position-desired) < .75;
        pane.scrollTop = done ? desired : position;
        lastWritten = pane.scrollTop;
        if (done) desired = null;
      }
      const at = pane.scrollTop, delta = at-before;
      before = at;
      const instantaneous = Math.abs(delta) < pane.clientHeight*.85 ? delta/dt : 0;
      velocity = lerp(velocity,instantaneous,14,dt);
      const next = Math.min(6,Math.abs(velocity)/255);
      energy = lerp(energy,next,next>energy ? 8 : 3.8,dt);
      if (energy > .075) paint(now);
      else if (layers.size) clear();
      if (desired !== null || energy > .075 || Math.abs(velocity) > 12) wake();
      else { previousTime = 0; velocity = 0; energy = 0; }
    }
    pane.addEventListener('wheel',wheel,{passive:false});
    pane.addEventListener('scroll',() => {
      if (!enabled()) return;
      // Native scrollbar, keyboard and touch scrolling still drive the material response.
      if (desired !== null && lastWritten !== null && Math.abs(pane.scrollTop-lastWritten)>2) desired = null;
      wake();
    },{passive:true});
    return {reset};
  }
  function fitCaseType() {
    // Measure at the largest allowed size and fit one line without squashing its shape.
    for (const [box, ink] of [[title, titleInk], [nextButton, nextName]]) {
      box.style.removeProperty('--case-fit');
      const max = parseFloat(getComputedStyle(box).fontSize);
      const w = ink.offsetWidth;
      const available = box.clientWidth - 6;
      if (w && available > 0 && w > available)
        box.style.setProperty('--case-fit', Math.floor(max * available / w * 10) / 10 + 'px');
    }
  }
  function populate(index) {
    current = index;
    const item = data[index], nxIndex = (index + 1) % data.length, nx = data[nxIndex];
    titleInk.textContent = item.title;
    chips.textContent = '( CASE STUDY )  ' + label(index);
    hero.parentElement.style.setProperty('--ratio', item.ratio);
    hero.src = item.path;
    hero.alt = item.alt;
    const kicker = node('h3', 'works-case-meta', '(ABOUT THE PROJECT)');
    kicker.lang = 'en';
    caseBody.replaceChildren(kicker, item.overview.cloneNode(true));
    [...caseBody.children].forEach((el, i) => {
      el.dataset.caseReveal = '';
      el.style.setProperty('--case-order', i);
    });
    nextName.textContent = nx.title;
    nextNum.textContent = label(nxIndex);
    nextPreview.setAttribute('aria-label', '下一件：' + nx.title);
    nextButton.setAttribute('aria-label', '下一件：' + nx.title);
    nextPreview.style.setProperty('--ratio', nx.ratio);
    nextImg.src = nx.path;
    gallery.replaceChildren(...item.pictures.map((pic, j) => {
      const fig = node('figure', 'works-case-figure ' + (['full','left','right'][j] || 'full'));
      fig.style.setProperty('--ratio', ratioOf(pic));
      // Canvas source rectangles use bitmap pixels. srcset can report a density-adjusted naturalWidth.
      const img = image(pic.getAttribute('src'), pic.alt, true);
      img.dataset.casePaper = '';
      fig.append(img);
      return fig;
    }));
    scroller.scrollTop = 0;
    reveal?.disconnect();
    modal.querySelectorAll('[data-case-reveal]').forEach(el => {
      el.classList.remove('is-visible');
      if (!reveal || !animateCase()) el.classList.add('is-visible');
      else reveal.observe(el);
    });
    if (modal.open) fitCaseType();
  }
  function animateCase() {
    return typeof modal.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function timed(el, frames, duration, delay = 0, easing = caseEase) {
    return el.animate(frames, {duration, delay, easing, fill:'both'});
  }
  function enterType(delay = 0) {
    const display = timed(titleInk, [
      {transform:'translateY(112%) rotate(1.5deg)'},
      {transform:'translateY(0) rotate(0)'}
    ], 1050, delay);
    display.finished.then(() => display.cancel(), () => {});
    return display;
  }
  function clipFor(rect, limits) {
    const [l,t,r,b] = limits;
    if (rect.width < 1 || rect.height < 1 ||
        Math.min(rect.right,r) - Math.max(rect.left,l) < 3 ||
        Math.min(rect.bottom,b) - Math.max(rect.top,t) < 3) return null;
    return 'inset(' + [t-rect.top, rect.right-r, rect.bottom-b, l-rect.left]
      .map(v => Math.max(0, v).toFixed(2) + 'px').join(' ') + ')';
  }
  const noClip = 'inset(0px 0px 0px 0px)';
  const screen = () => [0, 0, modal.clientWidth, modal.clientHeight];
  function flyer({source, from, to, clipFrom = noClip, clipTo = noClip, duration}) {
    const img = image(source);
    img.className = 'works-case-clone';
    img.setAttribute('aria-hidden', 'true');
    Object.assign(img.style, {left:from.x + 'px', top:from.y + 'px', width:from.width + 'px', height:from.height + 'px'});
    modal.append(img);
    const animation = timed(img, [
      {transform:'translate3d(0,0,0) scale(1,1)', clipPath:clipFrom},
      {transform:'translate3d(' + (to.x-from.x) + 'px,' + (to.y-from.y) + 'px,0) scale(' +
        to.width/from.width + ',' + to.height/from.height + ')', clipPath:clipTo}
    ], duration, 0, flightEase);
    return {img, animation};
  }
  function beginPhase(name) {
    phase = name;
    modal.dataset.phase = name;
    paper?.reset();
    caseCursor.hidden = true;
  }
  function finishPhase() {
    caseMotion = null;
    beginPhase('idle');
  }
  function runMotion(lead, animations, onFinish) {
    let live = true;
    const finish = () => {
      if (!live) return;
      live = false;
      caseMotion = null;
      lead.cancel();
      for (const anim of animations) anim.cancel();
      onFinish();
    };
    caseMotion = {finish};
    lead.finished.then(finish, finish);
  }
  function openCase(index, button) {
    if (!mode || modal.open || busy) return;
    hideCursor();
    savedY = scrollY;
    savedDisplayY = displayedY;
    fromIndex = index;
    trigger = button;
    const plate = cards[index].cover.querySelector('img');
    const from = plate.getBoundingClientRect();
    const clip = clipFor(from, [0,0,innerWidth,innerHeight]);
    populate(index);
    modal.showModal();
    if (animateCase()) beginPhase('opening');
    document.documentElement.classList.add('works-case-lock');
    // A hidden dialog has no scroll layout, so resetting only in populate is not enough.
    scroller.scrollTop = 0;
    closeControl.focus({preventScroll:true});
    fitCaseType();
    if (!animateCase()) return;
    const barIn = timed(caseBar, [{opacity:0},{opacity:1}], 440, 270);
    enterType(390);
    if (!clip || !plate.complete || !plate.naturalWidth) {
      const soft = timed(hero, [{opacity:0},{opacity:1}], 480);
      runMotion(barIn, [soft], finishPhase);
      return;
    }
    const to = hero.getBoundingClientRect();
    hero.style.visibility = 'hidden';
    const float = flyer({source:plate.currentSrc || data[index].path, from, to, clipFrom:clip, duration:timings.open});
    const paper = timed(modal, [{backgroundColor:'transparent'},{backgroundColor:getComputedStyle(modal).backgroundColor}], 640, 0, flightEase);
    runMotion(float.animation, [barIn, paper], () => {
      hero.style.removeProperty('visibility');
      float.img.remove();
      finishPhase();
    });
  }
  function advanceCase() {
    if (phase !== 'idle' || busy) return;
    const nextIndex = (current+1) % data.length;
    const from = nextImg.getBoundingClientRect();
    const clip = clipFor(from, screen());
    const source = nextImg.currentSrc || data[nextIndex].path;
    const ready = nextImg.complete && nextImg.naturalWidth;
    // The destination is always the top-of-detail composition; don't move the old scroll to measure it.
    hero.parentElement.style.setProperty('--ratio', data[nextIndex].ratio);
    const to = hero.getBoundingClientRect().toJSON();
    const y = scroller.scrollTop;
    to.y += y; to.top += y; to.bottom += y;
    beginPhase('turning');
    if (!animateCase()) {
      populate(nextIndex);
      finishPhase();
      title.focus({preventScroll:true});
      return;
    }
    const float = clip && ready && to.width > 1 ?
      flyer({source, from, to, clipFrom:clip, duration:timings.next}) : null;
    if (float) nextPreview.style.visibility = 'hidden';
    const out = timed(casePage, [{opacity:1},{opacity:0}], float ? 410 : 180, 0, 'ease-in-out');
    const animations = [out];
    let replaced = false;
    const replace = (animateTitle = true) => {
      if (replaced) return;
      replaced = true;
      populate(nextIndex);
      out.cancel();
      nextPreview.style.removeProperty('visibility');
      if (float) hero.style.visibility = 'hidden';
      if (animateTitle) enterType(float ? 225 : 30);
    };
    out.finished.then(() => replace(), () => {});
    if (!float) {
      runMotion(out, [], () => {
        replace();
        const soften = timed(hero, [{opacity:0},{opacity:1}], 280);
        soften.finished.then(() => soften.cancel(), () => {});
        finishPhase();
        title.focus({preventScroll:true});
      });
      return;
    }
    runMotion(float.animation, animations, () => {
      replace(false);
      hero.style.removeProperty('visibility');
      float.img.remove();
      finishPhase();
      title.focus({preventScroll:true});
    });
  }
  function closeCase() {
    if (!modal.open || busy) return;
    // Settle a rapid Escape or Return click deterministically before choosing the return path.
    caseMotion?.finish();
    if (!modal.open || busy) return;
    busy = true;
    beginPhase('closing');
    if (!animateCase()) return endCase();
    const plate = cards[fromIndex].cover.querySelector('img');
    const from = hero.getBoundingClientRect(), to = plate.getBoundingClientRect();
    const clip = clipFor(to, screen());
    const returns = mode && current === fromIndex && scroller.scrollTop < 42 &&
      clip && hero.complete && hero.naturalWidth && from.width > 1;
    const duration = returns ? timings.leave : timings.fade;
    const float = returns ? flyer({source:hero.currentSrc, from, to, clipTo:clip, duration}) : null;
    if (float) hero.style.visibility = 'hidden';
    const shade = timed(modal, [{backgroundColor:getComputedStyle(modal).backgroundColor},{backgroundColor:'transparent'}], duration, 0, 'ease-in-out');
    const fadePage = timed(casePage, [{opacity:1},{opacity:0}], Math.round(duration*.8), 0, 'ease-in-out');
    const fadeBar = timed(caseBar, [{opacity:1},{opacity:0}], 290, 0, 'ease-out');
    runMotion(float?.animation || shade, [shade,fadePage,fadeBar], () => {
      float?.img.remove();
      hero.style.removeProperty('visibility');
      endCase();
    });
  }
  function endCase() {
    caseMotion?.finish();
    if (modal.open) modal.close();
    reveal?.disconnect();
    finishPhase();
    restore();
  }
  function restore() {
    if (modal.open || !trigger) return;
    const focus = trigger;
    trigger = null;
    document.documentElement.classList.remove('works-case-lock');
    if (mode) {
      scrollTo({top:savedY,behavior:'instant'});
      focus.focus({preventScroll:true});
      displayedY = savedDisplayY;
      lastInputY = savedY;
      render(performance.now());
    } else list[fromIndex]?.focus();
    busy = false;
  }
  addEventListener('scroll', () => schedule(), {passive:true});
  addEventListener('resize', () => {
    sync();
    if (modal?.open) {
      caseMotion?.finish();
      fitCaseType();
    }
    schedule(true);
  }, {passive:true});
  document.fonts?.ready.then(() => { if (modal?.open) fitCaseType(); });
  staticDialog.addEventListener('close', sync);
  desktop.addEventListener('change', sync);
  document.fonts?.ready.then(() => schedule(true));
  sync();
})();
