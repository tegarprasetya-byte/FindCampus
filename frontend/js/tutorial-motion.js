/* FindCampus tutorial motion engine.
 * Original animation system inspired by spring-driven guided UI patterns:
 * the real DOM target is tracked every animation frame; mascot and limbs use
 * independently damped springs. No external assets or dependencies.
 */
(function (global) {
  'use strict';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const spring = (state, goal, stiffness, friction, dt) => {
    state.v += ((goal - state.x) * stiffness - state.v * friction) * dt;
    state.x += state.v * dt;
  };
  const coord = x => ({ x, v: 0 });
  const reduced = () => !!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function create(root, onTargetMove) {
    const box = root.querySelector('.fc-guide-mascot');
    const ring = root.querySelector('.fc-guide-outline');
    const pointer = root.querySelector('.fc-guide-pointer');
    const svg = box.querySelector('.fc-mascot-svg');
    const left = svg.querySelector('.fc-mascot-arm-left');
    const right = svg.querySelector('.fc-mascot-arm-right');
    const body = svg.querySelector('.fc-mascot-body');
    const wraps = [left, right, body].map((part) => {
      const wrap = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      part.parentNode.insertBefore(wrap, part);
      wrap.appendChild(part);
      return wrap;
    });
    const [leftWrap, rightWrap, bodyWrap] = wraps;
    const guards = Object.fromEntries(['top', 'bottom', 'left', 'right'].map(n =>
      [n, root.querySelector('.fc-guide-guard-' + n)]));

    let running = false, id = 0, last = 0, tracked = null;
    const travel = { started: 0, duration: 0, lift: 0 };
    let lastTargetRect = null, facing = 'right';
    let lastOnTargetMove = 0, activeFocus = false, pressUntil = 0;
    const px = coord(innerWidth / 2 - 90), py = coord(innerHeight / 3);
    const leftAngle = coord(0), rightAngle = coord(0), bodyAngle = coord(0);
    const focus = Object.fromEntries(['x', 'y', 'w', 'h', 'r'].map(n => [n, coord(0)]));
    const dest = { x: px.x, y: py.x, aimX: innerWidth / 2, aimY: innerHeight / 2 };
    let focusGoal = null;

    function setGuard(el, x, y, w, h) {
      const key = Math.round(x) + ',' + Math.round(y) + ',' + Math.max(0, Math.ceil(w)) + ',' + Math.max(0, Math.ceil(h));
      if (el._fcKey === key) return;
      el._fcKey = key;
      el.style.left = Math.round(x) + 'px';
      el.style.top = Math.round(y) + 'px';
      el.style.width = Math.max(0, Math.ceil(w)) + 'px';
      el.style.height = Math.max(0, Math.ceil(h)) + 'px';
    }
    let clipCache = { el: null, parents: [], radius: 9 };
    function resolveClip(el) {
      if (clipCache.el === el) return clipCache;
      const parents = [];
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const style = getComputedStyle(p);
        if (/auto|scroll|hidden|clip/.test(style.overflowX + ' ' + style.overflowY)) parents.push(p);
      }
      clipCache = { el, parents, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 9 };
      return clipCache;
    }
    function clipRect(el) {
      if (!el || !el.isConnected || !el.getClientRects().length) return null;
      const cache = resolveClip(el);
      const r = el.getBoundingClientRect();
      let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
      for (const p of cache.parents) {
        const b = p.getBoundingClientRect();
        x1 = Math.max(x1, b.left);
        y1 = Math.max(y1, b.top);
        x2 = Math.min(x2, b.right);
        y2 = Math.min(y2, b.bottom);
      }
      if (x2 - x1 < 3 || y2 - y1 < 3) return null;
      const p = 8;
      const x = clamp(x1 - p, 4, innerWidth - 4);
      const y = clamp(y1 - p, 4, innerHeight - 4);
      const w = clamp(x2 + p, x, innerWidth - 4) - x;
      const h = clamp(y2 + p, y, innerHeight - 4) - y;
      return { x, y, w, h, r: clamp(cache.radius + p, 5, Math.min(w, h) / 2) };
    }

    function follow(el) {
      tracked = el || null;
      clipCache = { el: null, parents: [], radius: 9 };
      lastTargetRect = null;
      if (tracked) {
        const r = clipRect(tracked);
        focusGoal = r;
        if (r && (!activeFocus || focus.w.x < 1)) {
          // Grow spotlight out from the new target center.
          Object.assign(focus.x, { x: r.x + r.w / 2, v: 0 });
          Object.assign(focus.y, { x: r.y + r.h / 2, v: 0 });
          focus.w.x = 1; focus.w.v = 0;
          focus.h.x = 1; focus.h.v = 0;
          focus.r.x = r.r;
        }
      } else focusGoal = null;
      activeFocus = !!focusGoal;
    }

    function moveTo(x, y, aimX, aimY) {
      const distance=Math.hypot(x-dest.x,y-dest.y);
      if(distance>24&&!reduced()){
        travel.started=performance.now();travel.duration=clamp(430+distance*.38,480,900);
        travel.lift=clamp(15+distance*.045,17,38);
      }
      dest.x = x; dest.y = y;
      if (Number.isFinite(aimX)) dest.aimX = aimX;
      if (Number.isFinite(aimY)) dest.aimY = aimY;
    }

    function press() {
      pressUntil = performance.now() + 650;
      root.classList.add('fc-guide-pressing');
      const pulse = document.createElement('span');
      pulse.className = 'fc-guide-ripple';
      const c = focusGoal || { x: dest.aimX, y: dest.aimY, w: 0, h: 0 };
      pulse.style.left = (c.x + c.w / 2) + 'px';
      pulse.style.top = (c.y + c.h / 2) + 'px';
      root.appendChild(pulse);
      pulse.addEventListener('animationend', () => pulse.remove(), { once: true });
      global.setTimeout(() => root.classList.remove('fc-guide-pressing'), 650);
    }

    function drawFocus() {
      const W = innerWidth, H = innerHeight;
      root.dataset.spotlight=activeFocus?'on':'off';
      if (!activeFocus && focus.w.x < .6 && focus.h.x < .6) {
        setGuard(guards.top, 0, 0, W, H);
        for (const n of ['left', 'right', 'bottom']) setGuard(guards[n], 0, 0, 0, 0);
        ring.style.opacity = '0';
        ring._fcKey = null;
        return;
      }
      const x = clamp(focus.x.x, 0, W), y = clamp(focus.y.x, 0, H);
      const w = clamp(focus.w.x, 0, W - x), h = clamp(focus.h.x, 0, H - y);
      setGuard(guards.top, 0, 0, W, y);
      setGuard(guards.bottom, 0, y + h, W, H - y - h);
      setGuard(guards.left, 0, y, x, h);
      setGuard(guards.right, x + w, y, W - x - w, h);
      const ringKey = [x, y, w, h, focus.r.x].map(v => v.toFixed(1)).join(',') + (activeFocus ? 1 : 0);
      if (ring._fcKey === ringKey) return;
      ring._fcKey = ringKey;
      ring.style.left = x + 'px'; ring.style.top = y + 'px';
      ring.style.width = w + 'px'; ring.style.height = h + 'px';
      ring.style.borderRadius = Math.max(3, focus.r.x) + 'px';
      ring.style.opacity = activeFocus ? '1' : '0';
    }

    function drawMascot(now, dt, snap) {
      const w = box.offsetWidth || 175, h = box.offsetHeight || 240;
      const floatY = Math.sin(now * .0011) * 1.8;
      let arcY=0;
      if(!snap&&travel.duration){
        const progress=clamp((now-travel.started)/travel.duration,0,1);
        if(progress<1)arcY=-Math.sin(progress*Math.PI)*travel.lift;
        else{const settle=clamp((now-travel.started-travel.duration)/420,0,1);arcY=-Math.sin(settle*Math.PI*3)*4*(1-settle);}
      }
      if (snap) {
        px.x = dest.x; py.x = dest.y; px.v = py.v = 0;
      } else {
        for (let n = 0; n < 3; n++) {
          spring(px, dest.x, 72, 14, dt / 3);
          spring(py, dest.y, 72, 14, dt / 3);
        }
      }
      box.style.transform = 'translate3d(' + px.x.toFixed(2) + 'px,' +
        (py.x + (snap ? 0 : floatY + arcY)).toFixed(2) + 'px,0)';
      const facingLeft = (dest.aimX < px.x + w * .5);
      facing = facingLeft ? 'left' : 'right';
      root.dataset.facing = facing;

      const gesture = root.dataset.gesture;
      const mood = root.dataset.mood;
      const radians = Math.atan2(dest.aimY - (py.x + h * .51),
        dest.aimX - (px.x + w * .50));
      const degrees = radians * 180 / Math.PI;
      const pointRight = !facingLeft;
      const pressed = now < pressUntil;
      let wantedLeft = 0, wantedRight = 0;
      if (gesture === 'point' || gesture === 'typing' || pressed) {
        if (pointRight) wantedRight = clamp(degrees - (-27), -72, 70);
        else wantedLeft = clamp(degrees - (-160), -80, 67);
        if (gesture === 'typing') {
          if (pointRight) wantedRight += Math.sin(now * .014) * 4;
          else wantedLeft += Math.sin(now * .014) * 4;
        }
        if (pressed) {
          if (pointRight) wantedRight += Math.sin(now * .02) * 10;
          else wantedLeft += Math.sin(now * .02) * 10;
        }
      } else if (gesture === 'wave') {
        wantedLeft = -20 + Math.sin(now * .01) * 19;
      } else if (gesture === 'celebrate' || mood === 'success') {
        wantedLeft = -41 + Math.sin(now * .02) * 8;
        wantedRight = -45 - Math.sin(now * .02) * 8;
      } else if (gesture === 'thinking' || mood === 'thinking' || mood === 'sleepy') {
        wantedRight = 35; wantedLeft = -5;
      } else {
        wantedLeft = Math.sin(now * .002) * 5;
        wantedRight = Math.sin(now * .0025) * 5;
      }
      const lean = mood === 'sleepy' ? 12 :
        mood === 'thinking' ? 6 :
        clamp(px.v * .026, -9, 9) + Math.sin(now * .0011) * 1.3;
      if (snap) {
        leftAngle.x = wantedLeft; rightAngle.x = wantedRight;
        bodyAngle.x = lean;
        leftAngle.v = rightAngle.v = bodyAngle.v = 0;
      } else {
        for (let n = 0; n < 3; n++) {
          spring(leftAngle, wantedLeft, 190, 19, dt / 3);
          spring(rightAngle, wantedRight, 190, 19, dt / 3);
          spring(bodyAngle, lean, 125, 20, dt / 3);
        }
      }
      leftWrap.setAttribute('transform', 'rotate(' + leftAngle.x.toFixed(2) + ' 61 155)');
      rightWrap.setAttribute('transform', 'rotate(' + rightAngle.x.toFixed(2) + ' 178 160)');
      bodyWrap.setAttribute('transform', 'rotate(' + bodyAngle.x.toFixed(2) + ' 120 146)');
    }

    function tick(now) {
      if (!running) return;
      const dt = clamp((now - (last || now)) / 1000, 0, .04);
      last = now;
      if (tracked) {
        const r = clipRect(tracked);
        focusGoal = r;
        activeFocus = !!r;
        if (r) {
          dest.aimX = r.x + r.w / 2;
          dest.aimY = r.y + r.h / 2;
          const key = [r.x, r.y, r.w, r.h].map(v => Math.round(v)).join(',');
          if (key !== lastTargetRect && now - lastOnTargetMove > 90) {
            lastTargetRect = key;
            lastOnTargetMove = now;
            onTargetMove?.();
          }
        }
      }
      const goal = focusGoal || { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0, r: 0 };
      const snap = reduced();
      for (const name of ['x', 'y', 'w', 'h', 'r']) {
        if (snap) {
          focus[name].x = goal[name]; focus[name].v = 0;
        } else {
          // Friction and no overshoot keeps the clear hole properly aligned.
          focus[name].x = lerp(focus[name].x, goal[name], 1 - Math.exp(-dt * 16));
        }
      }
      drawFocus();
      drawMascot(now, dt, snap);
      id = requestAnimationFrame(tick);
    }

    return {
      start() {
        if (running) return;
        running = true; last = 0;
        id = requestAnimationFrame(tick);
      },
      stop() {
        running = false;
        root.dataset.spotlight='off';
        cancelAnimationFrame(id);
        tracked = null; focusGoal = null; activeFocus = false;
      },
      follow, moveTo, press,
      refresh() { lastTargetRect = null; },
      getAim() { return { x: dest.aimX, y: dest.aimY }; },
    };
  }

  global.FindCampusMotion = { create };
})(window);
