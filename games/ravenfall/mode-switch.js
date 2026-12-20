'use strict';

function initModeSwitch(button) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let gesture, motion, pulse, suppressPointerClick = false;
  const limit = (value, min, max) => Math.max(min, Math.min(max, value));
  const slot = () => button.getAttribute('aria-checked') === 'true' ? 1 : 0;
  const thumb = button.querySelector('.mode-slider');
  const fill = button.querySelector('.mode-fill');

  function position() {
    const transform = getComputedStyle(thumb).transform;
    return transform === 'none' ? slot() : new DOMMatrixReadOnly(transform).m41 / (thumb.offsetWidth || 1);
  }

  function paint(value) {
    button.style.setProperty('--mode-x', value * 100 + '%');
  }

  function animate(from, to, velocity, click) {
    cancelAnimationFrame(motion);
    motion = 0;
    if (reduced.matches || (!click && Math.abs(from - to) < .001 && Math.abs(velocity) < .01)) {
      button.style.removeProperty('--mode-x');
      return;
    }
    // Sample the damped spring directly so a slower frame doesn't add energy.
    const stiffness = click ? 300 : 340;
    const damping = click ? 22.4 : 25.4;
    const mass = click ? .9 : 1;
    const decay = damping / (2 * mass);
    const frequency = Math.sqrt(stiffness / mass - decay * decay);
    const offset = from - to;
    const carry = (limit(velocity, -4, 4) + decay * offset) / frequency;
    const started = performance.now();
    paint(from);
    function frame(now) {
      const t = Math.max(0, now - started) / 1000;
      if (t > .68) {
        motion = 0;
        button.style.removeProperty('--mode-x');
        return;
      }
      const move = Math.exp(-decay * t) * (offset * Math.cos(frequency * t) + carry * Math.sin(frequency * t));
      paint(to + limit(move, -to - .055, 1.055 - to));
      motion = requestAnimationFrame(frame);
    }
    motion = requestAnimationFrame(frame);
  }

  function pulseSwitch() {
    if (reduced.matches) return;
    pulse?.cancel();
    pulse = fill.animate([
      {transform: 'scale(1)'},
      {transform: 'scale(1.10)', offset: .28, easing: 'ease-out'},
      {transform: 'scale(1)'}
    ], {duration: 620, easing: 'cubic-bezier(.2,.76,.3,1)'});
  }

  function setMode(flight, busy) {
    const from = position();
    const previous = slot();
    button.setAttribute('aria-checked', String(flight));
    button.disabled = busy;
    if (slot() !== previous) {
      animate(from, slot(), 0, true);
      pulseSwitch();
    }
  }

  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || button.disabled || gesture) return;
    suppressPointerClick = false;
    if (reduced.matches) return;
    pulse?.cancel();
    gesture = {
      id: event.pointerId, startX: event.clientX, startY: event.clientY,
      previousX: event.clientX, time: performance.now(), velocity: 0,
      scale: button.getBoundingClientRect().width / button.offsetWidth,
      from: position(), value: slot(), dragging: false
    };
    button.setPointerCapture(event.pointerId);
    button.dataset.pressed = '';
  });

  function drag(event) {
    const state = gesture;
    if (!state || state.id !== event.pointerId) return;
    const delta = (event.clientX - state.startX) / state.scale;
    if (!state.dragging) {
      const vertical = (event.clientY - state.startY) / state.scale;
      if (Math.abs(delta) <= 4 || Math.abs(delta) < Math.abs(vertical)) return;
      cancelAnimationFrame(motion);
      motion = 0;
      state.dragging = true;
      button.dataset.dragging = '';
    }
    const now = performance.now();
    const dt = Math.max(now - state.time, 8);
    const speed = (event.clientX - state.previousX) / state.scale / dt;
    state.velocity += (speed - state.velocity) * (1 - Math.exp(-dt / 33));
    state.time = now;
    state.previousX = event.clientX;
    const distance = thumb.offsetWidth || 1;
    const raw = state.from + delta / distance;
    state.value = raw;
    const outside = raw - limit(raw, 0, 1);
    paint(limit(raw, 0, 1) + .18 * outside / (.27 + Math.abs(outside)));
    const stretch = Math.min(Math.abs(state.velocity) / 1.8, 1);
    button.style.setProperty('--mode-x-scale', String(1.08 + .21 * stretch));
    button.style.setProperty('--mode-y-scale', String(1.08 - .07 * stretch));
    button.style.setProperty('--mode-alpha', String(1 - .16 * stretch));
  }
  button.addEventListener('pointermove', drag);

  function end(event, commit) {
    const state = gesture;
    if (!state || (event && event.pointerId !== state.id)) return;
    if (commit && state.dragging && event.clientX !== state.previousX) drag(event);
    gesture = null;
    delete button.dataset.pressed;
    delete button.dataset.dragging;
    button.style.removeProperty('--mode-x-scale');
    button.style.removeProperty('--mode-y-scale');
    button.style.removeProperty('--mode-alpha');
    if (!state.dragging) {
      suppressPointerClick = !commit || Math.abs(event.clientY - state.startY) / state.scale > 4;
      return;
    }
    suppressPointerClick = true;
    const from = position();
    const before = slot();
    const passed = before === 0 ? state.value > .5 : state.value < .5;
    if (commit && passed && !button.disabled) button.click();
    const velocity = performance.now() - state.time < 85 ? state.velocity * 1000 / (thumb.offsetWidth || 1) : 0;
    animate(from, slot(), velocity, false);
  }

  // A completed drag uses the native click path once. Ignore its trailing pointer click.
  button.addEventListener('click', event => {
    if (!suppressPointerClick || event.detail === 0) return;
    suppressPointerClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, {capture: true});
  button.addEventListener('pointerup', event => end(event, true));
  button.addEventListener('pointercancel', event => end(event, false));
  button.addEventListener('lostpointercapture', event => end(event, false));
  window.addEventListener('blur', () => end(null, false));
  reduced.addEventListener('change', () => {
    end(null, false);
    if (!reduced.matches) return;
    cancelAnimationFrame(motion);
    motion = 0;
    pulse?.cancel();
    button.style.removeProperty('--mode-x');
  });

  return setMode;
}
