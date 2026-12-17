// This script runs before the portfolio is parsed so the first frame is black.
(() => {
  const root = document.documentElement;
  const screen = document.getElementById('entry-screen');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const atHome = () => ['', '#top', '#main'].includes(location.hash);
  const navigation = performance.getEntriesByType('navigation')[0];
  if (!atHome() || reduced.matches || document.hidden || navigation?.type === 'back_forward') return;

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const titleEnds = performance.now() + 1990;
  let revealTimer, openingTimer;
  let readinessTimer = setTimeout(ready, 5000);
  root.dataset.entry = 'loading';
  root.dataset.opening = 'pending';
  screen.hidden = false;

  function closeCurtain() {
    screen.hidden = true;
    delete root.dataset.entry;
  }

  function finish() {
    clearTimeout(readinessTimer);
    clearTimeout(revealTimer);
    clearTimeout(openingTimer);
    closeCurtain();
    delete root.dataset.opening;
    listeners.abort();
    document.dispatchEvent(new Event('lx:opening-end'));
  }

  function reveal() {
    if (scrollY > 8) {
      finish();
      return;
    }
    root.dataset.entry = 'leaving';
    window.lxOpeningStart = performance.now();
    root.dataset.opening = 'playing';
    document.dispatchEvent(new Event('lx:opening-start'));
    openingTimer = setTimeout(finish, 1000);
  }

  function ready() {
    if (listeners.signal.aborted || revealTimer !== undefined) return;
    clearTimeout(readinessTimer);
    // Give the masked title swap time to finish on a fast local load.
    revealTimer = setTimeout(reveal, Math.max(0, titleEnds - performance.now()));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const poster = document.querySelector('[data-sculpture] img');
    const assets = [
      () => document.fonts?.load('600 16px "Inter Tight"', 'Portfolio LXLXLX Studio Form'),
      () => document.fonts?.load('italic 32px "Instrument Serif"', 'Motion.'),
      () => poster?.decode()
    ];
    Promise.allSettled(assets.map(async load => load())).then(ready);
  }, { ...options, once: true });

  screen.addEventListener('transitionend', event => {
    if (event.propertyName === 'transform' && event.target.matches('.entry-panel--middle')) closeCurtain();
  }, options);
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Escape') finish();
  }, options);
  document.addEventListener('focusin', finish, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); }, options);
  window.addEventListener('hashchange', () => { if (!atHome()) finish(); }, options);
  window.addEventListener('scroll', () => { if (scrollY > 8) finish(); }, { ...options, passive: true });
  window.addEventListener('pagehide', finish, options);
  reduced.addEventListener('change', () => { if (reduced.matches) finish(); }, options);
})();
