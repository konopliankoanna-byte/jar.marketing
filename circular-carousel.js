/* CircularCarousel — a plain-JavaScript port of React Bits' <CircularCarousel /> (JS-CSS variant,
   https://reactbits.dev/components/circular-carousel). Same geometry, physics, presets, intro,
   drag/momentum/snap, keyboard and captions; React state replaced by direct DOM updates.
   The item-swap animation (changing items after mount) is not ported: this site never swaps.

   JAR additions: options spring (snap stiffness, original 118) and dragScale (degrees per pixel
   multiplier, original 1), used to slow the ring down.

   Usage: const cc = CircularCarousel(element, { items, preset, intro, cardWidth, aspectRatio, speed, captions, ... });
          cc.focusIndex(i)  cc.stepBy(±1)  cc.active()  cc.destroy()                                         */
(function () {
  'use strict';

  const PRESETS = {
    cylinder: { axis: 'y', tilt: -5, perspective: 2500, curve: 1, spread: 1, inward: false, billboard: false, backfaces: true, window: 0 },
    orbit: { axis: 'y', tilt: -16, perspective: 1500, curve: 0, spread: 1.45, inward: false, billboard: true, backfaces: false, window: 0 },
    wheel: { axis: 'x', tilt: 0, perspective: 1800, curve: 0, spread: 1, inward: false, billboard: false, backfaces: true, window: 1.7 },
    panorama: { axis: 'y', tilt: 0, perspective: 0, curve: 1, spread: 1, inward: true, billboard: false, backfaces: false, window: 0 }
  };
  const INTRO_LENGTH = { assemble: 1500, rise: 1400, spin: 1800, none: 0 };
  const TILES = 8, OVERLAP = 2.5, DRAG_THRESHOLD = 5, SPRING = 118, SETTLE_SPEED = 9, CAPTION_SPACE = 76, TO_RAD = Math.PI / 180;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = d => ((((d + 180) % 360) + 360) % 360) - 180;
  const easeOut = t => 1 - Math.pow(1 - t, 4);
  const easeOutQuint = t => 1 - Math.pow(1 - t, 5);
  const rotateX = (p, d) => { const r = d * TO_RAD, c = Math.cos(r), s = Math.sin(r); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
  const rotateY = (p, d) => { const r = d * TO_RAD, c = Math.cos(r), s = Math.sin(r); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const pad2 = n => String(n).padStart(2, '0');

  function CircularCarousel(root, opts) {
    const o = Object.assign({
      items: [], preset: 'cylinder', intro: 'rise', cardWidth: 220, aspectRatio: 1, gap: 25,
      curve: undefined, tilt: undefined, perspective: undefined,
      autoplay: 'drift', speed: 14, interval: 3, direction: 'left', draggable: true, momentum: 0.6, snap: true,
      pauseOnHover: true, focusOnClick: true, parallax: 0.3, stretch: 0.5, depthFade: 0.55,
      fadeColor: '#000000', innerShade: 0.6, cornerRadius: 12, captions: false,
      label: 'Image carousel', startIndex: 0, spring: SPRING, dragScale: 1, counter: null, onChange: null, onItemClick: null
    }, opts || {});

    const list = o.items;
    const count = list.length;
    const shape = PRESETS[o.preset] ? o.preset : 'cylinder';
    const layout = PRESETS[shape];
    const axis = layout.axis;
    const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const tiltValue = o.tilt ?? layout.tilt;
    const curveValue = layout.billboard ? 0 : clamp(o.curve ?? layout.curve, 0, 1);
    const cardW = Math.max(40, o.cardWidth);
    const cardH = cardW / clamp(o.aspectRatio, 0.2, 5);
    const along = axis === 'x' ? cardH : cardW;
    const step = 360 / count;

    const radius = (() => {
      const n = Math.max(count, 3), pitch = (along + o.gap) * layout.spread;
      const chord = pitch / (2 * Math.sin(Math.PI / n)), arc = (n * pitch) / (2 * Math.PI);
      return Math.max(chord + (arc - chord) * curveValue, along * 0.6);
    })();

    const tiles = (() => {
      const total = curveValue > 0.001 ? TILES : 1, length = along / total, bend = curveValue > 0.001 ? radius / curveValue : 0;
      return Array.from({ length: total }, (_, index) => {
        const start = index * length - (index > 0 ? OVERLAP / 2 : 0);
        const end = (index + 1) * length + (index < total - 1 ? OVERLAP / 2 : 0);
        const center = (start + end) / 2 - along / 2;
        const alpha = bend ? center / bend : 0;
        const shift = bend ? bend * Math.sin(alpha) : center;
        const sink = bend ? bend * (1 - Math.cos(alpha)) : 0;
        const depth = layout.inward ? sink : -sink;
        const turn = ((layout.inward ? -alpha : alpha) * 180) / Math.PI;
        const move = axis === 'x'
          ? `translate3d(0px, ${shift}px, ${depth}px) rotateX(${-turn}deg)`
          : `translate3d(${shift}px, 0px, ${depth}px) rotateY(${turn}deg)`;
        return { index, total, start, end, size: end - start, move };
      });
    })();

    const s = {
      count, step, radius, layout, axis, tilt: tiltValue,
      perspective: layout.inward ? radius : (o.perspective ?? layout.perspective),
      intro: reduced ? 'none' : (o.intro in INTRO_LENGTH ? o.intro : 'rise'),
      autoplay: reduced ? 'off' : o.autoplay, speed: o.speed, interval: Math.max(0.5, o.interval),
      draggable: o.draggable, momentum: clamp(o.momentum, 0, 1), snap: o.snap, pauseOnHover: o.pauseOnHover,
      parallax: reduced ? 0 : clamp(o.parallax, 0, 1), stretch: reduced ? 0 : clamp(o.stretch, 0, 1),
      depthFade: clamp(o.depthFade, 0, 1), captions: o.captions
    };
    const dragSign = layout.inward ? -1 : 1;
    const state = {
      angle: -clamp(o.startIndex | 0, 0, count - 1) * step, velocity: 0, target: null,
      dir: (o.direction === 'right' ? 1 : -1) * dragSign, press: null, drag: false, hover: false,
      pointer: { inside: false, x: 0, y: 0 }, yaw: 0, pitch: 0, intro: null, introDone: false,
      holdUntil: 0, stepAt: 0, suppressClick: false, wheelTimer: 0, fit: 1, shift: 0, drop: 0, last: 0
    };
    let active = -1, ready = false, raf = 0, visible = true;

    /* ---------- DOM ---------- */
    root.classList.add('circular-carousel');
    root.style.setProperty('--cc-fade', o.fadeColor);
    root.style.setProperty('--cc-radius', `${Math.max(0, o.cornerRadius)}px`);
    root.style.setProperty('--cc-inner', (1 - clamp(o.innerShade, 0, 1)).toFixed(3));
    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('aria-label', o.label);
    root.tabIndex = 0;
    root.dataset.axis = axis;
    root.dataset.shape = shape;
    if (o.draggable) root.setAttribute('data-draggable', '');

    const view = el('div', 'circular-carousel__view');
    const stage = el('div', 'circular-carousel__stage');
    const camera = el('div', 'circular-carousel__camera');
    const ring = el('div', 'circular-carousel__ring');
    stage.append(camera); camera.append(ring); view.append(stage); root.append(view);

    const tile = (item, t, back) => {
      const strip = back ? t.total - 1 - t.index : t.index, first = strip === 0, last = strip === t.total - 1, r = 'var(--cc-radius)';
      const frameRadius = axis === 'x'
        ? `${first ? r : 0} ${first ? r : 0} ${last ? r : 0} ${last ? r : 0}`
        : `${first ? r : 0} ${last ? r : 0} ${last ? r : 0} ${first ? r : 0}`;
      const offset = back ? along - t.end : t.start, size = t.size;
      const box = axis === 'x' ? { left: -cardW / 2, top: -size / 2, width: cardW, height: size } : { left: -size / 2, top: -cardH / 2, width: size, height: cardH };
      const ph = axis === 'x' ? { left: 0, top: -offset, width: cardW, height: cardH } : { left: -offset, top: 0, width: cardW, height: cardH };
      const d = el('div', 'circular-carousel__tile');
      Object.assign(d.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px', transform: t.move + (back ? (axis === 'x' ? ' rotateX(180deg)' : ' rotateY(180deg)') : '') });
      d.setAttribute('aria-hidden', 'true');
      const f = el('div', 'circular-carousel__frame');
      f.style.height = (axis === 'x' ? size : cardH) + 'px';
      f.style.borderRadius = frameRadius;
      const im = el('img', 'circular-carousel__photo');
      im.src = item.src; im.alt = ''; im.draggable = false; im.decoding = 'async';
      Object.assign(im.style, { left: ph.left + 'px', top: ph.top + 'px', width: ph.width + 'px', height: ph.height + 'px' });
      if (item.position) im.style.objectPosition = item.position;
      f.append(im);
      if (back) f.append(el('div', 'circular-carousel__inner'));
      f.append(el('div', 'circular-carousel__shade'));
      d.append(f);
      return d;
    };

    const cards = list.map((item, index) => {
      const c = el('div', 'circular-carousel__card');
      c.dataset.ccIndex = index;
      c.setAttribute('role', 'group');
      c.setAttribute('aria-roledescription', 'slide');
      const num = o.counter ? o.counter(item, index) : { n: index + 1, of: count };
      c.setAttribute('aria-label', `${item.title || item.alt || `Image ${index + 1}`}, ${num.n} of ${num.of}`);
      tiles.forEach(t => c.append(tile(item, t, false)));
      if (layout.backfaces) tiles.forEach(t => c.append(tile(item, t, true)));
      ring.append(c);
      return c;
    });

    let capTitle, capDigits, capTotal;
    if (s.captions) {
      const cap = el('div', 'circular-carousel__caption');
      cap.setAttribute('aria-hidden', 'true');
      capTitle = el('span', 'circular-carousel__title');
      const cnt = el('span', 'circular-carousel__count');
      capDigits = el('span', 'circular-carousel__digits');
      for (let k = 0; k < 2; k++) {
        const dg = el('span', 'circular-carousel__digit'), reel = el('span', 'circular-carousel__reel');
        '0123456789'.split('').forEach(n => { const x = el('span'); x.textContent = n; reel.append(x); });
        dg.append(reel); capDigits.append(dg);
      }
      const slash = el('span', 'circular-carousel__slash'); slash.textContent = '/';
      capTotal = el('span');
      cnt.append(capDigits, slash, capTotal);
      cap.append(capTitle, cnt);
      root.append(cap);
    }
    const live = el('div', 'circular-carousel__live');
    live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true');
    root.append(live);

    const setActive = index => {
      active = index;
      const item = list[index];
      const label = item ? item.title || item.alt || `Image ${index + 1}` : '';
      /* optional counter override, e.g. to number projects rather than cards */
      const num = o.counter ? o.counter(item, index) : { n: index + 1, of: count };
      if (s.captions) {
        const t = capTitle.cloneNode(false);
        t.textContent = item.title || item.alt;
        if (item.subtitle) { const sub = el('span', 'circular-carousel__subtitle'); sub.textContent = item.subtitle; t.append(sub); }
        capTitle.replaceWith(t); capTitle = t;       /* a new node replays the title animation, as React's key does */
        pad2(num.n).split('').forEach((d, k) => { capDigits.children[k].firstChild.style.transform = `translateY(${-Number(d) * 10}%)`; });
        capTotal.textContent = pad2(num.of);
      }
      live.textContent = `${label}, ${num.n} of ${num.of}`;
      if (o.onChange) o.onChange(index, item);
    };

    /* ---------- loop ---------- */
    const nearest = a => Math.round(a / s.step) * s.step;

    const measure = () => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const room = s.captions ? CAPTION_SPACE : 0, width = rect.width * 0.94, height = (rect.height - room) * 0.92, P = s.perspective;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      if (s.layout.inward) { minX = -width / 2; maxX = width / 2; minY = -cardH / 2; maxY = cardH / 2; }
      else {
        const corners = [[-cardW / 2, -cardH / 2], [cardW / 2, -cardH / 2], [-cardW / 2, cardH / 2], [cardW / 2, cardH / 2]];
        const limit = s.layout.window ? s.layout.window * s.step : 180;
        for (let a = -limit; a <= limit; a += limit / 24) {
          for (const [cx, cy] of corners) {
            let p;
            if (s.axis === 'x') p = rotateY(rotateX([cx, cy, s.radius], -a), s.tilt);
            else if (s.layout.billboard) { const c = rotateY([0, 0, s.radius], a); p = rotateX([c[0] + cx, cy, c[2]], s.tilt); }
            else p = rotateX(rotateY([cx, cy, s.radius], a), s.tilt);
            p = [p[0], p[1], p[2] - s.radius];
            if (p[2] >= P * 0.95) continue;
            const k = P / (P - p[2]);
            minX = Math.min(minX, p[0] * k); maxX = Math.max(maxX, p[0] * k);
            minY = Math.min(minY, p[1] * k); maxY = Math.max(maxY, p[1] * k);
          }
        }
      }
      const fit = Math.min(1, width / Math.max(maxX - minX, 1), height / Math.max(maxY - minY, 1));
      state.fit = fit;
      state.shift = -((minY + maxY) / 2) * fit - room / 2;
      state.drop = s.axis === 'x' ? (rect.width / fit) * 0.55 + cardW : (rect.height / fit) * 0.55 + cardH;
      stage.style.perspective = `${P}px`;
      stage.style.transform = `translate3d(0, ${state.shift}px, 0) scale(${fit})`;
    };

    const introCard = (elapsed, landing) => {
      if (!state.intro) return { radius: 1, lift: 0 };
      const type = state.intro.type, reach = Math.abs(wrap(landing + state.angle));
      if (type === 'assemble') { const p = easeOut(clamp((elapsed - (reach / 180) * 420) / 1080, 0, 1)); return { radius: 1 + 0.6 * (1 - p), lift: 0 }; }
      if (type === 'rise') { const p = easeOutQuint(clamp((elapsed - (reach / 180) * 480) / 900, 0, 1)); return { radius: 1, lift: (1 - p) * state.drop }; }
      if (type === 'spin') { const p = easeOut(clamp(elapsed / INTRO_LENGTH.spin, 0, 1)); return { radius: 1 + 0.28 * (1 - p), lift: 0 }; }
      return { radius: 1, lift: 0 };
    };

    const advance = (dt, now) => {
      if (!state.introDone && ready) {
        if (!state.intro) { if (s.intro === 'none') state.introDone = true; else state.intro = { type: s.intro, start: now }; }
        if (state.intro && now - state.intro.start >= INTRO_LENGTH[state.intro.type]) { state.intro = null; state.introDone = true; }
      }
      const paused = (s.pauseOnHover && state.hover) || state.drag || now < state.holdUntil;
      const cruise = s.autoplay === 'drift' && !paused && !state.intro ? s.speed * state.dir : 0;
      let busy = Boolean(state.intro) || state.drag;
      if (state.drag || state.intro) state.velocity = state.drag ? state.velocity : 0;
      else if (state.target !== null) {
        let remaining = dt; const damping = 2 * Math.sqrt(o.spring);
        while (remaining > 0) {
          const h = Math.min(remaining, 1 / 240), accel = o.spring * (state.target - state.angle) - damping * state.velocity;
          state.velocity += accel * h; state.angle += state.velocity * h; remaining -= h;
        }
        if (Math.abs(state.target - state.angle) < 0.004 && Math.abs(state.velocity) < 0.03) { state.angle = state.target; state.velocity = 0; state.target = null; }
        busy = true;
      } else {
        const tau = 0.18 + s.momentum * 1.5;
        state.velocity += (cruise - state.velocity) * (1 - Math.exp(-dt / tau));
        state.angle += state.velocity * dt;
        if (cruise === 0 && s.snap && Math.abs(state.velocity) < SETTLE_SPEED) state.target = nearest(state.angle);
        busy = busy || cruise !== 0 || Math.abs(state.velocity) > 0.01 || state.target !== null;
      }
      if (s.autoplay === 'step' && !paused && !state.intro && state.introDone) {
        if (!state.stepAt) state.stepAt = now + s.interval * 1000;
        if (now >= state.stepAt) { state.target = (state.target ?? nearest(state.angle)) + s.step * state.dir; state.stepAt = now + s.interval * 1000; }
        busy = true;
      } else state.stepAt = 0;
      if (now < state.holdUntil) busy = true;
      const ease = 1 - Math.exp(-dt / 0.35);
      const aimYaw = state.pointer.inside ? state.pointer.x * s.parallax * 9 : 0;
      const aimPitch = state.pointer.inside ? -state.pointer.y * s.parallax * 6 : 0;
      state.yaw += (aimYaw - state.yaw) * ease; state.pitch += (aimPitch - state.pitch) * ease;
      if (Math.abs(aimYaw - state.yaw) > 0.01 || Math.abs(aimPitch - state.pitch) > 0.01) busy = true;
      return busy;
    };

    const render = now => {
      const elapsed = state.intro ? now - state.intro.start : 0;
      const swell = 1 + s.stretch * 0.12 * Math.min(1, Math.abs(state.velocity) / 420);
      let spinOffset = 0;
      if (state.intro && state.intro.type === 'spin') spinOffset = -300 * state.dir * (1 - easeOut(clamp(elapsed / INTRO_LENGTH.spin, 0, 1)));
      else if (state.intro && state.intro.type === 'assemble') spinOffset = -32 * state.dir * (1 - easeOut(clamp(elapsed / INTRO_LENGTH.assemble, 0, 1)));
      const angle = state.angle + spinOffset, R = s.radius * swell;
      if (s.axis === 'x') { camera.style.transform = `translate3d(0, 0, ${-R}px) rotateY(${s.tilt + state.yaw}deg) rotateX(${state.pitch}deg)`; ring.style.transform = `rotateX(${-angle}deg)`; }
      else if (s.layout.inward) { camera.style.transform = `translate3d(0, 0, ${s.perspective - 1}px) rotateX(${s.tilt + state.pitch}deg) rotateY(${state.yaw}deg)`; ring.style.transform = `rotateY(${angle}deg)`; }
      else { camera.style.transform = `translate3d(0, 0, ${-R}px) rotateX(${s.tilt + state.pitch}deg) rotateY(${state.yaw}deg)`; ring.style.transform = `rotateY(${angle}deg)`; }
      for (let i = 0; i < s.count; i++) {
        const card = cards[i], base = i * s.step, mod = introCard(elapsed, base), r = R * mod.radius;
        let tr;
        if (s.axis === 'x') tr = `rotateX(${-base}deg) translateZ(${r}px)`;
        else if (s.layout.inward) tr = `rotateY(${base}deg) translateZ(${-r}px)`;
        else { tr = `rotateY(${base}deg) translateZ(${r}px)`; if (s.layout.billboard) tr += ` rotateY(${-(base + angle)}deg)`; }
        if (mod.lift) tr += s.axis === 'x' ? ` translateX(${mod.lift}px)` : ` translateY(${mod.lift}px)`;
        card.style.transform = tr;
        const world = wrap(base + angle), facing = Math.cos(world * TO_RAD);
        if (s.layout.inward) card.style.visibility = Math.abs(world) > 86 ? 'hidden' : '';
        card.style.setProperty('--cc-depth', (s.depthFade * Math.pow((1 - facing) / 2, 1.25)).toFixed(3));
        card.toggleAttribute('data-cc-front', Math.abs(world) < s.step / 2);
      }
      const index = ((Math.round(-state.angle / s.step) % s.count) + s.count) % s.count || 0;
      if (index !== active) setActive(index);
    };

    const frame = now => {
      raf = 0;
      const dt = state.last ? Math.min((now - state.last) / 1000, 0.05) : 1 / 60;
      state.last = now;
      const busy = advance(dt, now);
      render(now);
      if (busy && visible && !document.hidden) raf = requestAnimationFrame(frame); else state.last = 0;
    };
    const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };
    const sleep = () => { cancelAnimationFrame(raf); raf = 0; state.last = 0; };

    /* ---------- controls ---------- */
    const focusIndex = index => {
      let target = -index * s.step;
      target += 360 * Math.round((state.angle - target) / 360);
      state.target = target; state.holdUntil = performance.now() + 2800; wake();
    };
    const stepBy = delta => {
      const base = state.target ?? Math.round(state.angle / s.step) * s.step;
      state.target = base - delta * s.step * (s.layout.inward ? -1 : 1);
      state.holdUntil = performance.now() + 2800; wake();
    };
    const updatePointer = e => {
      const rect = root.getBoundingClientRect();
      state.pointer.x = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      state.pointer.y = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    };
    const onDown = e => {
      state.suppressClick = false;
      if (!s.draggable || e.button !== 0) return;
      state.press = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: state.angle, moved: false, origin: 0, samples: [{ time: performance.now(), angle: state.angle }] };
    };
    const onMove = e => {
      if (e.pointerType === 'mouse') { state.pointer.inside = true; updatePointer(e); }
      const press = state.press;
      if (!press || press.id !== e.pointerId) { wake(); return; }
      const delta = s.axis === 'x' ? e.clientY - press.y : e.clientX - press.x;
      const cross = s.axis === 'x' ? e.clientX - press.x : e.clientY - press.y;
      if (!press.moved) {
        if (Math.abs(delta) < DRAG_THRESHOLD) return;
        if (Math.abs(cross) > Math.abs(delta) * 1.2 && e.pointerType !== 'mouse') { state.press = null; return; }
        press.moved = true; press.origin = delta; state.drag = true; state.target = null; state.velocity = 0;
        root.setAttribute('data-dragging', '');
        try { root.setPointerCapture(e.pointerId); } catch (_) {}
      }
      const perPixel = (180 / (Math.PI * s.radius * state.fit)) * o.dragScale;
      state.angle = press.angle + (delta - press.origin) * perPixel * (s.layout.inward ? -1 : 1);
      const now = performance.now();
      press.samples.push({ time: now, angle: state.angle });
      while (press.samples.length > 2 && now - press.samples[0].time > 110) press.samples.shift();
      wake();
    };
    const onUp = e => {
      const press = state.press;
      if (!press || press.id !== e.pointerId) return;
      state.press = null;
      if (!press.moved) return;
      state.drag = false; root.removeAttribute('data-dragging'); state.suppressClick = true;
      const first = press.samples[0], last = press.samples[press.samples.length - 1], span = (last.time - first.time) / 1000;
      const velocity = span > 0.008 ? clamp((last.angle - first.angle) / span, -1400, 1400) : 0;
      state.velocity = velocity;
      if (Math.abs(velocity) > 60) state.dir = Math.sign(velocity);
      const coasting = s.autoplay === 'drift' && !(s.pauseOnHover && state.hover && e.pointerType === 'mouse');
      if (s.snap && !coasting) { const tau = 0.18 + s.momentum * 1.5; state.target = Math.round((state.angle + velocity * tau * 0.55) / s.step) * s.step; }
      wake();
    };
    const onEnter = e => { if (e.pointerType !== 'mouse') return; state.hover = true; wake(); };
    const onLeave = e => { if (e.pointerType === 'mouse') { state.hover = false; state.pointer.inside = false; } wake(); };
    const onClick = e => {
      if (state.suppressClick) { state.suppressClick = false; return; }
      const card = e.target.closest && e.target.closest('[data-cc-index]');
      if (!card) return;
      const index = Number(card.dataset.ccIndex);
      const wasActive = index === active;
      if (o.focusOnClick) focusIndex(index);
      if (o.onItemClick) o.onItemClick(list[index], index, { wasActive, card, event: e });
    };
    const onKey = e => {
      const fwd = axis === 'x' ? 'ArrowDown' : 'ArrowRight', back = axis === 'x' ? 'ArrowUp' : 'ArrowLeft';
      if (e.key === fwd) stepBy(1);
      else if (e.key === back) stepBy(-1);
      else if (e.key === 'Home') focusIndex(0);
      else if (e.key === 'End') focusIndex(count - 1);
      else if (e.key === 'Enter' || e.key === ' ') { if (o.onItemClick) o.onItemClick(list[active], active, { wasActive: true, card: cards[active], event: e }); }
      else return;
      e.preventDefault();
    };
    const onWheel = e => {
      if (!s.draggable) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
      if (!delta) return;
      e.preventDefault();
      const perPixel = (180 / (Math.PI * s.radius * state.fit)) * o.dragScale, sign = s.layout.inward ? -1 : 1;
      state.target = null; state.angle -= delta * perPixel * sign; state.velocity = -delta * perPixel * sign * 30;
      state.holdUntil = performance.now() + 1600;
      clearTimeout(state.wheelTimer);
      state.wheelTimer = setTimeout(() => { if (s.snap) state.target = nearest(state.angle + state.velocity * 0.12); wake(); }, 140);
      wake();
    };
    const onVis = () => { if (document.hidden) sleep(); else wake(); };

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKey);
    root.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('visibilitychange', onVis);
    const ro = new ResizeObserver(() => { measure(); wake(); });
    ro.observe(root);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); else sleep(); });
    io.observe(root);

    measure();
    render(performance.now());

    /* wait for the first images (max 2.4 s), then reveal and play the intro */
    const load = src => new Promise(res => { const im = new Image(); im.decoding = 'async'; im.onload = () => (im.decode ? im.decode().then(res, res) : res()); im.onerror = res; im.src = src; });
    Promise.race([Promise.all(list.slice(0, 16).map(i => load(i.src))), new Promise(r => setTimeout(r, 2400))]).then(() => {
      ready = true; root.setAttribute('data-ready', ''); wake();
    });

    return {
      focusIndex, stepBy, active: () => active,
      /* JAR addition: keep the ring still for ms (no drift) */
      hold: ms => { state.holdUntil = Math.max(state.holdUntil, performance.now() + ms); wake(); },
      destroy() {
        sleep(); ro.disconnect(); io.disconnect(); clearTimeout(state.wheelTimer);
        root.removeEventListener('wheel', onWheel); document.removeEventListener('visibilitychange', onVis);
      }
    };
  }

  window.CircularCarousel = CircularCarousel;
})();
