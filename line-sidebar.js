/* LineSidebar — a plain-JavaScript port of React Bits' <LineSidebar /> (JS-CSS variant,
   https://reactbits.dev/components/line-sidebar). Same proximity effect, falloff curves and
   rAF smoothing. Two small additions for JAR: an item may be { label, meta, href } (meta is
   shown to the right of the name), and the returned object has setActive(i) so the list can
   follow the carousel (setActive(null) clears it). Options activateOnClick, onItemHover and
   onLeave let the page decide what hover and click do. Items are real links, so they work
   with the keyboard.                                                                        */
(function () {
  'use strict';

  const FALLOFF_CURVES = { linear: p => p, smooth: p => p * p * (3 - 2 * p), sharp: p => p * p * p };

  function LineSidebar(root, props) {
    const o = Object.assign({
      items: [], accentColor: '#A855F7', textColor: '#c4c4c4', markerColor: '#6c6c6c',
      showIndex: true, showMarker: true, proximityRadius: 100, maxShift: 30, falloff: 'smooth',
      markerLength: 60, markerGap: 0, tickScale: 0.5, scaleTick: true, itemGap: 20, fontSize: 1.1,
      smoothing: 100, defaultActive: null, onItemClick: null, label: 'Sections',
      activateOnClick: true, onItemHover: null, onLeave: null
    }, props || {});

    const targets = [], current = [];
    let active = o.defaultActive, raf = null, last = 0;

    const nav = document.createElement('nav');
    nav.className = 'line-sidebar' + (o.showMarker ? ' line-sidebar--markers' : '') + (o.scaleTick ? ' line-sidebar--scale-tick' : '');
    nav.setAttribute('aria-label', o.label);
    const vars = {
      '--accent-color': o.accentColor, '--text-color': o.textColor, '--marker-color': o.markerColor,
      '--marker-length': `${o.markerLength}px`, '--marker-gap': `${o.markerGap}px`, '--tick-scale': o.tickScale,
      '--max-shift': `${o.maxShift}px`, '--item-gap': `${o.itemGap}px`, '--font-size': `${o.fontSize}rem`, '--smoothing': `${o.smoothing}ms`
    };
    Object.entries(vars).forEach(([k, v]) => nav.style.setProperty(k, v));
    const list = document.createElement('ul');
    list.className = 'line-sidebar__list';
    nav.append(list);

    const items = o.items.map((raw, index) => {
      const it = typeof raw === 'string' ? { label: raw } : raw;
      const li = document.createElement('li');
      li.className = 'line-sidebar__item';
      if (o.showMarker) { const m = document.createElement('span'); m.className = 'line-sidebar__marker'; m.setAttribute('aria-hidden', 'true'); li.append(m); }
      const hit = document.createElement(it.href ? 'a' : 'button');
      hit.className = 'line-sidebar__label';
      if (it.href) hit.href = it.href; else hit.type = 'button';
      if (o.showIndex) { const n = document.createElement('span'); n.className = 'line-sidebar__index'; n.textContent = String(index + 1).padStart(2, '0'); hit.append(n); }
      const t = document.createElement('span'); t.className = 'line-sidebar__text'; t.textContent = it.label; hit.append(t);
      if (it.meta) { const m = document.createElement('span'); m.className = 'line-sidebar__meta'; m.textContent = it.meta; hit.append(m); }
      hit.addEventListener('click', e => {
        e.preventDefault();
        if (o.activateOnClick) setActive(index);
        if (o.onItemClick) o.onItemClick(index, it.label, e);
      });
      hit.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch' && o.onItemHover) o.onItemHover(index, e); });
      hit.addEventListener('focus', e => { if (o.onItemHover) o.onItemHover(index, e); });
      li.append(hit);
      list.append(li);
      return li;
    });

    /* one rAF loop eases every item's --effect toward its target (frame-rate independent) */
    const runFrame = now => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const k = 1 - Math.exp(-dt / (Math.max(o.smoothing, 1) / 1000));
      let moving = false;
      for (let i = 0; i < items.length; i++) {
        const target = Math.max(targets[i] || 0, active === i ? 1 : 0);
        const cur = current[i] || 0;
        const next = cur + (target - cur) * k;
        const settled = Math.abs(target - next) < 0.0015;
        const value = settled ? target : next;
        current[i] = value;
        items[i].style.setProperty('--effect', value.toFixed(4));
        if (!settled) moving = true;
      }
      raf = moving ? requestAnimationFrame(runFrame) : null;
    };
    const startLoop = () => {
      if (raf != null) cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(runFrame);
    };

    list.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const rect = list.getBoundingClientRect(), y = e.clientY - rect.top;
      const ease = FALLOFF_CURVES[o.falloff] || FALLOFF_CURVES.linear;
      items.forEach((el, i) => {
        const center = el.offsetTop + el.offsetHeight / 2;
        targets[i] = ease(Math.max(0, 1 - Math.abs(y - center) / o.proximityRadius));
      });
      startLoop();
    });
    list.addEventListener('pointerleave', () => { targets.fill(0); startLoop(); if (o.onLeave) o.onLeave(); });

    function setActive(index) {
      if (index === active) return;
      active = index;
      items.forEach((el, i) => { const a = el.querySelector('.line-sidebar__label'); if (i === active) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      startLoop();
    }

    root.append(nav);
    if (active != null) { const a = active; active = null; setActive(a); } else startLoop();
    return { setActive, element: nav };
  }

  window.LineSidebar = LineSidebar;
})();
