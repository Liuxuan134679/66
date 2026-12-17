// A classic script keeps the same scrolling behaviour over HTTP and file://.
(() => {
  const root = document.querySelector('[data-moment="pinned-chapters"]');
  if (!root) return;
  const steps = [...root.querySelectorAll('.mo-pc__step')];
  const frame = root.querySelector('.mo-pc__visuals');
  const figures = steps.map(s => s.querySelector('.mo-pc__visual'));
  if (steps.length < 2 || !frame || figures.some(f => !f)) return;
  const homes = figures.map(f => f.parentElement);

  // The inner span lets the grid row collapse to zero.
  steps.forEach(s => {
    const p = s.querySelector('p');
    if (!p || p.querySelector('.mo-pc__p-in')) return;
    const w = document.createElement('span');
    w.className = 'mo-pc__p-in';
    while (p.firstChild) w.append(p.firstChild);
    p.append(w);
  });

  const wide = matchMedia('(min-width: 1024px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let active = -1;
  function show(i) {
    if (i === active) return;
    active = i;
    steps.forEach((s, n) => s.classList.toggle('is-on', n === i));
    figures.forEach((f, n) => {
      f.classList.toggle('is-on', n === i);
      f.classList.toggle('is-past', n < i);
    });
  }

  let raf = 0, observer;
  function tick() {
    raf = 0;
    const r = root.getBoundingClientRect();
    const progress = Math.max(0, -r.top / Math.max(1, r.height - innerHeight));
    show(Math.min(steps.length - 1, Math.floor(progress * steps.length)));
  }
  function queue() {
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function track(on) {
    if (on) {
      addEventListener('scroll', queue, { passive: true });
      addEventListener('resize', queue);
      queue();
    } else {
      removeEventListener('scroll', queue);
      removeEventListener('resize', queue);
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }
  function sync() {
    const live = wide.matches && innerHeight >= 640 && !reduced.matches && 'IntersectionObserver' in window;
    root.classList.toggle('is-static', !live && wide.matches);
    if (live === !!observer) return;
    if (live) {
      observer = new IntersectionObserver(entries => track(entries.at(-1).isIntersecting), { rootMargin: '25% 0px' });
      observer.observe(root);
      track(true);
      root.classList.add('is-live');
      figures.forEach(f => frame.append(f));
      show(0);
    } else {
      observer.disconnect();
      observer = null;
      track(false);
      root.classList.remove('is-live');
      figures.forEach((f, n) => homes[n].append(f));
      show(-1);
    }
  }

  sync();
  let timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(sync, 120); });
  reduced.addEventListener('change', sync);
  root.dataset.momentMounted = '1';
  document.documentElement.dataset.momentsReady = '1';
})();
