(() => {
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const aboutCopy = document.querySelector('.about-copy');
  const aboutSection = aboutCopy.closest('section');
  const skillList = document.querySelector('.skill-list');
  const skillsSection = skillList.closest('section');
  const skillDescriptions = skillList.querySelectorAll('p');
  const sideBySide = matchMedia('(min-width: 640px)');
  const referenceDesktop = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
  const textReveals = new Map();
  const revealDuration = 1200;
  const revealEasing = 'cubic-bezier(.24,.56,.45,1)';

  function wrapSkillParagraph(paragraph) {
    const motions = textReveals.get(skillsSection);
    let offset = 0;
    let revealedThrough = 0;
    for (const line of paragraph.children) {
      offset += line.textContent.length;
      if (!motions?.has(line)) continue;
      revealedThrough = offset;
      motions.get(line)?.cancel();
      motions.delete(line);
    }
    const text = paragraph.textContent;
    const source = document.createTextNode(text);
    paragraph.replaceChildren(source);
    const halfLine = parseFloat(getComputedStyle(paragraph).lineHeight) / 2;
    const range = document.createRange();
    const ends = [];
    let rowTop;
    offset = 0;
    for (const character of text) {
      range.setStart(source, offset);
      range.setEnd(source, offset + character.length);
      const top = range.getBoundingClientRect().top;
      // Use the rendered line boxes so punctuation and responsive wrapping stay natural.
      if (rowTop === undefined || top - rowTop > halfLine) {
        if (offset) ends.push(offset);
        rowTop = top;
      }
      offset += character.length;
    }
    ends.push(text.length);
    paragraph.replaceChildren(...ends.map((end, index) => {
      const start = ends[index - 1] ?? 0;
      const line = document.createElement('span');
      line.dataset.textReveal = 'line';
      line.textContent = text.slice(start, end);
      if (start < revealedThrough) {
        line.setAttribute('data-revealed', '');
        motions.set(line, null);
      }
      return line;
    }));
  }

  if (CSS.supports('animation-timeline: view()')) {
    const wrapSkillLines = () => {
      if (referenceDesktop.matches) return;
      skillDescriptions.forEach(wrapSkillParagraph);
    };
    referenceDesktop.addEventListener('change', () => {
      clearChapterText(aboutSection);
      clearChapterText(skillsSection);
      if (referenceDesktop.matches) {
        for (const description of skillDescriptions) description.textContent = description.textContent;
      } else wrapSkillLines();
    });
    wrapSkillLines();
    let width = skillList.getBoundingClientRect().width;
    new ResizeObserver(([entry]) => {
      if (Math.abs(width - entry.contentRect.width) < .5) return;
      width = entry.contentRect.width;
      wrapSkillLines();
    }).observe(skillList);
    document.fonts?.ready.then(wrapSkillLines);
  }

  document.querySelector('main').addEventListener('animationend', event => {
    if (event.animationName !== 'section-text-switch' || reduceMotion.matches) return;
    const element = event.target;
    if (element.hasAttribute('data-revealed') || getComputedStyle(element).opacity !== '1') return;
    const section = element.closest('section');
    if (referenceDesktop.matches && (section.id === 'about' || section.id === 'skills')) return;
    if (!textReveals.has(section)) textReveals.set(section, new Map());
    const frames = [{translate: '0 8px', easing: revealEasing}, {translate: '0 0'}];
    if (element.dataset.textReveal !== 'heading') {
      frames[0].filter = 'blur(5px)';
      frames[1].filter = 'blur(0px)';
    }
    const delay = sideBySide.matches && element.matches('.about-body > p + p') ? 30 : 0;
    const duration = (element.dataset.textReveal === 'block' ? 800 : revealDuration) + delay;
    if (delay) {
      frames[0].opacity = 1;
      frames[0].offset = delay / duration;
      frames[1].opacity = 1;
      frames.unshift({...frames[0], opacity: 0, offset: 0, easing: 'step-end'});
    }
    element.setAttribute('data-revealed', '');
    const motion = element.animate(frames, {duration});
    textReveals.get(section).set(element, motion);
  });

  function clearChapterText(section) {
    const motions = textReveals.get(section);
    if (!motions) return;
    for (const [element, motion] of motions) {
      motion?.cancel();
      element.removeAttribute('data-revealed');
    }
    textReveals.delete(section);
  }
  function resetChapterText() {
    for (const section of textReveals.keys()) {
      const boundary = section === aboutSection ? aboutCopy : section;
      if (boundary.getBoundingClientRect().top >= innerHeight) clearChapterText(section);
    }
  }
  reduceMotion.addEventListener('change', () => {
    for (const section of textReveals.values()) {
      for (const motion of section.values()) motion?.cancel();
    }
  });

  // Mark the section that crosses the reading line below the masthead.
  const sections = [...document.querySelectorAll('main > section')];
  const navLinks = [...document.querySelectorAll('.mast nav a')];
  const skills = [...skillList.children];
  let activeSkill;
  let activeSection, navFrame;
  function updateNavigation() {
    navFrame = 0;
    resetChapterText();
    // Follow the row crossing the reading line in either scroll direction.
    if (referenceDesktop.matches) {
      if (activeSkill) {
        activeSkill.classList.remove('is-current');
        skillList.classList.remove('is-tracking');
        activeSkill = null;
      }
    } else {
      const focalLine = innerHeight * .53;
      const skill = skills.find(row => row.getBoundingClientRect().bottom > focalLine) || skills.at(-1);
      if (activeSkill !== skill) {
        activeSkill?.classList.remove('is-current');
        skill.classList.add('is-current');
        skillList.classList.add('is-tracking');
        activeSkill = skill;
      }
    }
    const readingLine = innerHeight * .36;
    const atEnd = scrollY + innerHeight >= root.scrollHeight - 2;
    const section = atEnd ? sections.at(-1) : sections.findLast(section => section.getBoundingClientRect().top <= readingLine);
    if (activeSection === section) return;
    activeSection = section;
    for (const link of navLinks) {
      if (section && link.hash === '#' + section.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  function queueNavigation() {
    if (!navFrame) navFrame = requestAnimationFrame(updateNavigation);
  }
  addEventListener('scroll', queueNavigation, {passive: true});
  addEventListener('resize', queueNavigation);
  addEventListener('pageshow', queueNavigation);
  referenceDesktop.addEventListener('change', queueNavigation);
  document.fonts?.ready.then(queueNavigation);
  queueNavigation();

  const finePointer = matchMedia('(any-pointer: fine)');
  const wheelResponse = 120;
  let wheelFrame = 0;
  let wheelPosition, wheelVelocity, wheelTarget, wheelApplied, wheelTime;
  let nativeWheelUntil = 0;

  function stopWheel() {
    cancelAnimationFrame(wheelFrame);
    wheelFrame = 0;
  }

  function advanceWheel(now) {
    const elapsed = Math.max(0, now - wheelTime);
    const offset = wheelPosition - wheelTarget;
    // A critically damped spring carries velocity across changes to its target.
    const correction = wheelVelocity + offset / wheelResponse;
    const decay = Math.exp(-elapsed / wheelResponse);
    wheelPosition = wheelTarget + (offset + correction * elapsed) * decay;
    wheelVelocity = (wheelVelocity - correction * elapsed / wheelResponse) * decay;
    wheelTime += elapsed;
  }

  function glideWheel(now) {
    if (Math.abs(scrollY - wheelApplied) > 1 || document.querySelector('dialog[open]')) {
      stopWheel();
      return;
    }
    advanceWheel(now);
    const settled = Math.abs(wheelTarget - wheelPosition) <= .75 && Math.abs(wheelVelocity) < .02;
    scrollTo({top: settled ? wheelTarget : wheelPosition, behavior: 'instant'});
    wheelApplied = scrollY;
    wheelFrame = settled ? 0 : requestAnimationFrame(glideWheel);
  }

  function wheelNotches(event) {
    const mode = event.deltaMode;
    const amount = Math.abs(event.deltaY);
    if (mode === WheelEvent.DOM_DELTA_LINE && amount) return Math.max(1, amount / 3);
    if (mode !== WheelEvent.DOM_DELTA_PIXEL || !amount) return 0;
    // Handle common mouse detents. Pixel streams from precision devices keep native scrolling.
    if (amount % 120 === 0) return amount / 120;
    if (amount % 100 === 0) return amount / 100;
    return 0;
  }

  addEventListener('wheel', event => {
    if (referenceDesktop.matches) return;
    const direction = Math.sign(event.deltaY);
    const notches = wheelNotches(event);
    const now = performance.now();
    const nativeBurst = !notches || event.deltaX || now < nativeWheelUntil;
    if (nativeBurst) nativeWheelUntil = now + 150;
    if (nativeBurst || !finePointer.matches || reduceMotion.matches || !event.cancelable || event.defaultPrevented ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        root.dataset.entry || document.querySelector('dialog[open]')) {
      stopWheel();
      return;
    }
    const y = scrollY;
    const moving = wheelFrame && Math.abs(y - wheelApplied) <= 1;
    const start = moving && Math.sign(wheelTarget - y) === direction ? wheelTarget : y;
    const step = Math.max(42, Math.min(104, innerHeight * .075)) * (2 / 3);
    const limit = root.scrollHeight - root.clientHeight;
    const target = Math.max(0, Math.min(limit, start + direction * notches * step));
    if (target === y) {
      stopWheel();
      return;
    }
    event.preventDefault();

    if (moving) {
      advanceWheel(now);
    } else {
      stopWheel();
      wheelPosition = wheelApplied = y;
      wheelVelocity = 0;
      wheelTime = now;
      wheelFrame = requestAnimationFrame(glideWheel);
    }
    wheelTarget = target;
  }, {passive: false});
  addEventListener('pointerdown', stopWheel, {passive: true});
  addEventListener('keydown', stopWheel);
  addEventListener('hashchange', stopWheel);
  reduceMotion.addEventListener('change', stopWheel);
  referenceDesktop.addEventListener('change', stopWheel);

  const dialog = document.getElementById('project-dialog');
  const projects = [...document.querySelectorAll('.project-link')];
  const images = [...document.querySelectorAll('.work .mo-pc__visual img')];
  const dialogImage = document.getElementById('dialog-image');
  let current = 0;
  function showProject(index) {
    current = index;
    const button = projects[index];
    const entry = button.closest('li');
    const title = document.getElementById('dialog-title');
    title.textContent = button.querySelector('.project-title').textContent;
    title.parentElement.replaceChildren(title, entry.querySelector('.project-info').content.cloneNode(true));
    document.getElementById('dialog-index').textContent = '视觉实验 0' + (index + 1) + ' / 03';
    dialogImage.src = images[index].src;
    dialogImage.alt = images[index].alt;
    const gallery = entry.querySelector('.project-gallery');
    document.getElementById('dialog-gallery').replaceChildren(gallery.content.cloneNode(true));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  projects.forEach((button, index) => button.addEventListener('click', () => showProject(index)));
  dialog.querySelector('.close-project').addEventListener('click', () => dialog.close());
  dialog.querySelector('.next-project').addEventListener('click', () => showProject((current + 1) % projects.length));
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
})();
