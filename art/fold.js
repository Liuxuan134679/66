/* A closed metal ribbon, lit with a virtual studio of white, black and copper cards. */
(() => {
  'use strict';
  const tau = Math.PI * 2;
  const unit = a => {
    const length = Math.hypot(...a);
    return a.map(n => n / length);
  };
  const difference = (a, b) => a.map((v, i) => v - b[i]);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  function path(t) {
    const radius = 1.04 + 0.40 * Math.cos(3 * t);
    return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), 0.61 * Math.sin(3 * t)];
  }
  function surface(t, v) {
    const center = path(t);
    const tangent = unit(difference(path(t + .001), path(t - .001)));
    const side = unit(cross(tangent, [0, 0, 1]));
    const up = cross(tangent, side);
    const bank = .24 + .9 * Math.sin(3 * t + .6) + .33 * Math.cos(t);
    const width = .33 + .052 * Math.cos(3 * t - .55);
    const signedPower = (x, power) => Math.sign(x) * Math.pow(Math.abs(x), power);
    const a = width * signedPower(Math.cos(v), .72);
    const b = .17 * signedPower(Math.sin(v), .78);
    const sideAmount = a * Math.cos(bank) - b * Math.sin(bank);
    const upAmount = a * Math.sin(bank) + b * Math.cos(bank);
    return center.map((p, i) => p + side[i] * sideAmount + up[i] * upAmount);
  }
  function makeRibbon(rings = 256, segments = 64, pieceCount = 0) {
    const vertices = [];
    const indices = [];
    for (let i = 0; i < rings; i++) {
      const t = tau * i / rings;
      for (let j = 0; j < segments; j++) {
        const v = tau * j / segments;
        const dt = difference(surface(t + .001, v), surface(t - .001, v));
        const dv = difference(surface(t, v + .001), surface(t, v - .001));
        const normal = unit(cross(dv, dt));
        vertices.push(...surface(t, v), ...normal);
        const next = (i + 1) % rings;
        const k = (j + 1) % segments;
        indices.push(i * segments + j, next * segments + j, i * segments + k,
          i * segments + k, next * segments + j, next * segments + k);
      }
    }
    const sideCount = indices.length;
    const pieces = [];
    for (let piece = 0; piece < pieceCount; piece++) {
      const startRing = Math.floor(piece * rings / pieceCount);
      const endRing = Math.floor((piece + 1) * rings / pieceCount);
      const center = path(tau * (startRing + endRing) / (2 * rings));
      const capStart = indices.length;
      // The exposed cut faces need flat normals, independent of the smooth band.
      for (const end of [startRing, endRing]) {
        const t = (end % rings) * tau / rings;
        const tangent = unit(difference(path(t + .001), path(t - .001)));
        const normal = tangent.map(n => end === startRing ? -n : n);
        const first = vertices.length / 6;
        vertices.push(...path(t), ...normal);
        for (let j = 0; j < segments; j++) {
          vertices.push(...surface(t, j * tau / segments), ...normal);
          indices.push(first, first + 1 + j, first + 1 + ((j + 1) % segments));
        }
      }
      pieces.push({center, start:startRing * segments * 6, count:(endRing - startRing) * segments * 6, capStart});
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), sideCount, pieces };
  }
  // Matrices are column-major for WebGL.
  function rotation(pitch, yaw) {
    const roll = -.24;
    const x = Math.cos(pitch), sx = Math.sin(pitch);
    const y = Math.cos(yaw), sy = Math.sin(yaw);
    const z = Math.cos(roll), sz = Math.sin(roll);
    return [
      z * y, sz * y, -sy,
      z * sy * sx - sz * x, sz * sy * sx + z * x, y * sx,
      z * sy * x + sz * sx, sz * sy * x - z * sx, y * x
    ];
  }
  const rest = [.72, -.43];
  const scale = .54;
  const vertexSource = `
    attribute vec3 position, normal;
    uniform mat3 rotation;
    uniform float depthScale, flow, separation;
    uniform vec3 pieceCenter;
    varying vec3 p, n;
    void main() {
      // Pull one shoulder outward; transform its normal with the same deformation.
      float weight = max(0., (position.x + .4 * position.y + .7) * .5);
      vec3 pull = flow * vec3(.53, -.42, .18);
      vec3 deformed = position + pull * weight * weight;
      vec3 gradient = vec3(weight, .4 * weight, 0.);
      vec3 surfaceNormal = normal - gradient * dot(pull, normal) / (1. + dot(pull, gradient));
      vec3 part = mix(deformed, pieceCenter, .26 * separation) + separation * pieceCenter * 1.25;
      p = rotation * vec3(part.xy, part.z * depthScale) / (1. + .10 * abs(flow) + .82 * separation);
      n = rotation * vec3(surfaceNormal.xy, surfaceNormal.z / depthScale);
      gl_Position = vec4(p.xy * ${scale}, -p.z * .25, 1.);
    }`;
  const fragmentSource = `
    precision mediump float;
    varying vec3 p, n;
    void main() {
      vec3 norm = normalize(n);
      vec3 ray = reflect(normalize(p - vec3(0., 0., 7.)), norm);
      float y = ray.y + .09 * ray.x;
      float light = mix(.18, .76, smoothstep(-.89, -.11, y));
      light = mix(light, .055, smoothstep(-.12, -.035, y));
      light = mix(light, .82, smoothstep(.02, .19, y));
      light += .15 * smoothstep(.15, .98, y);
      light *= 1. - .86 * smoothstep(.25, .38, ray.x) * (1. - smoothstep(.57, .83, ray.x)) * smoothstep(-.38, .42, ray.z);
      light *= 1. - .56 * smoothstep(.48, .68, -ray.x) * (1. - smoothstep(.40, .56, y));
      float strip = (1. - smoothstep(.035, .105, abs(ray.x + .37 + .22 * ray.y))) * smoothstep(-.25, .2, ray.z);
      light = mix(light, .995, strip);
      float copper = (1. - smoothstep(.065, .18, abs(y + .37 + .21 * ray.x))) * smoothstep(.24, .64, ray.x);
      vec3 color = mix(vec3(light * .985, light, min(1., light * 1.018 + .006)), vec3(.97, .39, .13), copper * .92);
      gl_FragColor = vec4(color, 1.);
    }`;
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { makeRibbon, rotation, rest, scale };
    return;
  }
  const wrapper = document.querySelector('[data-sculpture]');
  const canvas = wrapper?.querySelector('canvas');
  if (!canvas) return;
  const still = wrapper.querySelector('img');
  const anchor = wrapper.parentElement;
  const hero = anchor.closest('.hero');
  const about = document.getElementById('about');
  const aboutHeading = document.getElementById('about-heading');
  const skills = document.getElementById('skills');
  const work = document.getElementById('work');
  const projectDialog = document.getElementById('project-dialog');
  const dialog = document.getElementById('lab-dialog');
  const stage = dialog.querySelector('[data-lab-stage]');
  const motionControl = document.querySelector('.type-motion-control input');
  canvas.style.visibility = 'hidden';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 800px)');
  // A fixed layer outside the clipped hero keeps the same button and canvas in reach.
  hero.before(wrapper);
  wrapper.classList.add('ring-floating');
  const state = rest.slice(), target = rest.slice();
  let frame = 0, idleTimer = 0, flow = 0, hover = 0, drag = null, opener = null;
  let needsLayout = true, lastScroll = -1, anchorCenter, anchorSize, workTop, dockSize, inset;
  let journeyFlow = 0, journeyTurn = 0, separation = 0, docked = false;
  let drawMesh = null;
  let lost = false;
  let pausedAt = motionControl.checked ? performance.now() : null;
  let pausedDuration = 0;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const mix = (a,b,t) => a + (b - a) * t;
  function ease(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function measure() {
    const rect = anchor.getBoundingClientRect();
    anchorCenter = [rect.left + rect.width / 2, rect.top + scrollY + rect.height / 2];
    anchorSize = rect.width;
    workTop = work.getBoundingClientRect().top + scrollY;
    const css = getComputedStyle(wrapper);
    dockSize = parseFloat(css.getPropertyValue('--dock-size'));
    inset = parseFloat(css.getPropertyValue('--dock-inset'));
    needsLayout = false;
  }
  function positionRing() {
    if (!needsLayout && scrollY === lastScroll) return;
    if (needsLayout) measure();
    lastScroll = scrollY;
    const width = document.documentElement.clientWidth;
    const height = innerHeight;
    const headingTop = aboutHeading.getBoundingClientRect().top;
    const startLine = height * .95;
    // The narrower layout clears the ring before the text reaches its path.
    const endLine = height * (wide.matches ? .50 : .76);
    const t = clamp((startLine - headingTop) / (startLine - endLine), 0, 1);
    const workEdge = (workTop - scrollY) / height;
    const slide = reduced.matches ? Number(t > .5) : ease(t);
    const settle = reduced.matches ? Number(workEdge < .52) : ease((.51 - workEdge) / .39);
    const dockBlend = wide.matches ? settle : slide;
    const railBlend = wide.matches ? slide : 0;
    const railSize = Math.min(width * .25, height * .50, 520);
    const railX = mix(anchorCenter[0], width * .81, railBlend);
    const railY = mix(anchorCenter[1], height * .55, railBlend);
    const size = mix(mix(anchorSize, railSize, railBlend), dockSize, dockBlend);
    const x = mix(railX, width - inset - dockSize / 2, dockBlend);
    const y = mix(railY, height - inset - 14 - dockSize / 2, dockBlend);
    wrapper.style.setProperty('--ring-x', (x - size / 2) + 'px');
    wrapper.style.setProperty('--ring-y', (y - size / 2) + 'px');
    wrapper.style.setProperty('--ring-size', size + 'px');
    wrapper.style.setProperty('--dock-opacity', ease((dockBlend - .88) / .12));
    docked = dockBlend >= .98;
    wrapper.toggleAttribute('data-docked', docked);
    const handoffEnd = scrollY + headingTop - endLine;
    const reading = clamp((endLine - headingTop) / Math.max(height, workTop - handoffEnd), 0, 1);
    journeyTurn = reduced.matches ? 0 : (slide * .86 + reading * 1.65) * (1 - dockBlend);
    journeyFlow = reduced.matches ? 0 : Math.sin(t * Math.PI * 1.32) * Math.sin(t * Math.PI) * 1.45;
    separation = wide.matches && !reduced.matches
      ? ease((.90 - workEdge) / .32) * ease((workEdge - .18) / .34) : 0;
  }
  function schedule() {
    clearTimeout(idleTimer);
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  }
  function invalidateLayout() { needsLayout = true; schedule(); }
  motionControl.addEventListener('change', () => {
    const now = performance.now();
    if (motionControl.checked) pausedAt = now;
    else if (pausedAt !== null) { pausedDuration += now - pausedAt; pausedAt = null; }
    schedule();
  });
  function resetPose() {
    [target[0], target[1]] = rest;
    hover = 0;
    schedule();
  }
  function showLab(event) {
    if (dialog.open) return;
    opener = event.currentTarget;
    stage.append(still, canvas);
    dialog.showModal();
    stage.focus({preventScroll:true});
    resetPose();
  }
  wrapper.addEventListener('click', showLab);
  document.querySelector('[data-open-lab]').addEventListener('click', showLab);
  const closeButton = dialog.querySelector('[data-close-lab]');
  closeButton.addEventListener('click', () => dialog.close());
  // A touch drag can suppress Chromium's next synthetic click. Handle the tap
  // on release and consume it before the modal exposes the page underneath.
  closeButton.addEventListener('touchend', event => {
    const touch = event.changedTouches[0];
    if (event.touches.length || !closeButton.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    event.preventDefault();
    dialog.close();
  }, {passive:false});
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    wrapper.prepend(still, canvas);
    drag = null;
    opener?.focus({preventScroll:true});
    resetPose();
  });
  stage.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY};
    stage.setPointerCapture(event.pointerId);
    stage.focus({preventScroll:true});
  });
  stage.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    target[1] += (event.clientX - drag.x) * .013;
    target[0] += (event.clientY - drag.y) * .013;
    drag.x = event.clientX;
    drag.y = event.clientY;
    schedule();
  });
  stage.addEventListener('lostpointercapture', () => { drag = null; });
  stage.addEventListener('keydown', event => {
    const axis = {ArrowLeft:[1,-1], ArrowRight:[1,1], ArrowUp:[0,-1], ArrowDown:[0,1]}[event.key];
    if (!axis) return;
    event.preventDefault();
    target[axis[0]] += axis[1] * Math.PI / 12;
    schedule();
  });
  function trackPointer(event) {
    if (reduced.matches || dialog.open || event.pointerType === 'touch') return;
    target[0] = rest[0] + (event.clientY / innerHeight - .5) * .42;
    target[1] = rest[1] + (event.clientX / innerWidth - .5) * .66;
    schedule();
  }
  hero.addEventListener('pointermove', trackPointer);
  hero.addEventListener('pointerleave', resetPose);
  wrapper.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch' || reduced.matches) return;
    target[1] = rest[1] + .32;
    hover = .40;
    schedule();
  });
  wrapper.addEventListener('pointerleave', resetPose);
  addEventListener('scroll', schedule, {passive:true});
  addEventListener('resize', invalidateLayout);
  addEventListener('pageshow', invalidateLayout);
  const layoutObserver = new ResizeObserver(invalidateLayout);
  [anchor, hero, about, skills].forEach(el => layoutObserver.observe(el));
  reduced.addEventListener('change', () => { invalidateLayout(); resetPose(); });
  projectDialog.addEventListener('close', schedule);
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('lx:opening-start', schedule);
  document.addEventListener('lx:opening-end', schedule);
  schedule();

  function edgeAmount(now) {
    if (reduced.matches || dialog.open) return 0;
    const phase = document.documentElement.dataset.opening;
    if (phase === 'pending') return 1;
    if (phase !== 'playing') return 0;
    const t = clamp((now - window.lxOpeningStart - 160) / 620, 0, 1);
    return 1 - t * t * (3 - 2 * t);
  }
  function render(now) {
    frame = 0;
    positionRing();
    const desiredFlow = dialog.open || reduced.matches ? 0 : journeyFlow + hover;
    const step = reduced.matches ? 1 : .22;
    flow += (desiredFlow - flow) * step;
    const edge = edgeAmount(now);
    for (let i = 0; i < 2; i++) state[i] += (target[i] - state[i]) * step;
    const live = drawMesh && !lost;
    const drift = live && !dialog.open && !projectDialog.open && !docked && !reduced.matches && !document.documentElement.dataset.entry;
    const turn = dialog.open ? 0 : journeyTurn;
    const motionTime = (pausedAt ?? now) - pausedDuration;
    const pitch = state[0] + turn * .21 + (.06 - rest[0]) * edge + (drift ? .14 * Math.sin(motionTime * .00050) : 0);
    const yaw = state[1] + turn + (1.51 - rest[1]) * edge + (drift ? .48 * Math.sin(motionTime * .00037) : 0);
    if (live) {
      drawMesh(pitch, yaw, edge, flow, dialog.open ? 0 : separation);
    } else {
      const twist = yaw - rest[1], tilt = pitch - rest[0];
      still.style.transform = 'rotate(' + (twist * 24 + tilt * 14) + 'deg) scale(' +
        ((.87 + .13 * Math.cos(twist)) * (1 + flow * .1)) + ',' + (1 - flow * .06) + ')';
    }
    if (Math.abs(flow - desiredFlow) > .001 || state.some((v,i) => Math.abs(v - target[i]) > .0006) ||
        (edge > 0 && document.documentElement.dataset.opening === 'playing')) schedule();
    else if (drift && pausedAt === null) idleTimer = setTimeout(schedule, 30);
  }
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true, powerPreference: 'low-power' });
  if (!gl) return;
  function compile(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const segments = 48;
  const { vertices, indices, sideCount, pieces } = makeRibbon(192, segments, 6);
  function buffer(target, data) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }
  buffer(gl.ARRAY_BUFFER, vertices);
  buffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  for (const [name, offset] of [['position', 0], ['normal', 12]]) {
    const a = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, offset);
  }
  const rotationUniform = gl.getUniformLocation(program, 'rotation');
  const depthUniform = gl.getUniformLocation(program, 'depthScale');
  const flowUniform = gl.getUniformLocation(program, 'flow');
  const separationUniform = gl.getUniformLocation(program, 'separation');
  const centerUniform = gl.getUniformLocation(program, 'pieceCenter');
  gl.enable(gl.DEPTH_TEST);
  drawMesh = (pitch, yaw, edge, amount, spread) => {
    const pixelWidth = canvas.clientWidth * Math.min(devicePixelRatio, 2);
    // Reuse the drawing buffer for nearby sizes as the canvas scales with scroll.
    const size = Math.min(1100, Math.ceil(pixelWidth / 24) * 24);
    if (!size) return;
    if (size !== canvas.width || size !== canvas.height) {
      canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(depthUniform, 1 - .58 * edge);
    gl.uniform1f(flowUniform, amount);
    gl.uniform1f(separationUniform, spread);
    gl.uniformMatrix3fv(rotationUniform, false, rotation(pitch, yaw));
    if (spread > 0) {
      for (const piece of pieces) {
        gl.uniform3fv(centerUniform, piece.center);
        gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, piece.start * indices.BYTES_PER_ELEMENT);
        gl.drawElements(gl.TRIANGLES, segments * 6, gl.UNSIGNED_SHORT, piece.capStart * indices.BYTES_PER_ELEMENT);
      }
    } else {
      gl.drawElements(gl.TRIANGLES, sideCount, gl.UNSIGNED_SHORT, 0);
    }
    canvas.style.visibility = 'visible';
    wrapper.dataset.live = 'true';
    still.style.opacity = '0';
  };
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    canvas.style.visibility = 'hidden';
    delete wrapper.dataset.live;
    still.style.opacity = '';
    schedule();
  });
})();
