/* KIRO Runners, the pile: when the section comes into view the nine shoes fall
   in from above one after another, tumble and settle into a heap (matter.js
   rigid bodies, drawn by hand on a canvas). With a mouse you can grab a shoe
   and throw it; a tap or click on a shoe kicks it up into the air. Touch never
   grabs, so the page still scrolls on a phone. Reduced motion skips the fall
   and shows the heap already settled. */
(() => {
  const sec = document.getElementById('pile');
  const cv = sec && sec.querySelector('canvas');
  if (!cv || !window.Matter) return;
  const { Engine, Bodies, Body, Composite, Mouse, MouseConstraint, Query, Events } = Matter;
  const cx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine)').matches;
  const NAMES = ['nightline', 'bukhan-low', 'tempo-max', 'euljiro-79', 'cloudbank', 'mono', 'race-flat-02', 'ridge', 'first-mile'];
  const pics = NAMES.map((n) => { const i = new Image(); i.src = `assets/drop/${n}.webp`; return i; });

  const engine = Engine.create({ gravity: { y: 1.1 } });
  let W = 0, H = 0, dpr = 1, walls = [], shoes = [], started = false, visible = false;

  function size() {
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    Composite.remove(engine.world, walls);
    const t = 200;
    walls = [
      Bodies.rectangle(W / 2, H + t / 2, W * 3, t, { isStatic: true }),
      Bodies.rectangle(-t / 2, H / 2 - H, t, H * 4, { isStatic: true }),
      Bodies.rectangle(W + t / 2, H / 2 - H, t, H * 4, { isStatic: true }),
    ];
    Composite.add(engine.world, walls);
  }

  function drop() {
    if (started) return;
    started = true;
    const phone = W < 760, count = phone ? 9 : 14;
    const sw = Math.min(phone ? W * 0.46 : W * 0.2, 320);
    for (let i = 0; i < count; i++) {
      const k = i % NAMES.length, img = pics[k];
      const ar = img.naturalHeight / img.naturalWidth || 0.5;
      const w = sw * (0.9 + Math.random() * 0.2), h = w * ar;
      // on a wide screen the heap lands right of the heading
      const x = phone ? W * (0.15 + Math.random() * 0.7) : W * (0.34 + Math.random() * 0.6);
      // the body is a little smaller than the picture: soles and toes are rounded
      const b = Bodies.rectangle(x, -h - i * (reduce.matches ? 0 : 90), w * 0.94, h * 0.74, {
        chamfer: { radius: h * 0.3 }, restitution: 0.28, friction: 0.6, frictionAir: 0.012, density: 0.0016,
        angle: (Math.random() - 0.5) * 1.2,
      });
      b.plugin = { img, w, h, flip: Math.random() < 0.5 };
      shoes.push(b);
    }
    Composite.add(engine.world, shoes);
    // with reduced motion, settle the heap before anyone sees it
    if (reduce.matches) for (let i = 0; i < 600; i++) Engine.update(engine, 1000 / 60);
  }

  // grab and throw with a mouse
  if (fine) {
    const mouse = Mouse.create(cv);
    mouse.pixelRatio = 1;
    // the canvas should not eat the page's wheel scrolling
    mouse.element.removeEventListener('wheel', mouse.mousewheel);
    mouse.element.removeEventListener('mousewheel', mouse.mousewheel);
    mouse.element.removeEventListener('DOMMouseScroll', mouse.mousewheel);
    const mc = MouseConstraint.create(engine, { mouse, constraint: { stiffness: 0.18, render: { visible: false } } });
    Composite.add(engine.world, mc);
    Events.on(mc, 'startdrag', () => cv.classList.add('grab'));
    Events.on(mc, 'enddrag', () => cv.classList.remove('grab'));
    cv.addEventListener('mousemove', (e) => {
      const r = cv.getBoundingClientRect();
      cv.classList.toggle('over', Query.point(shoes, { x: e.clientX - r.left, y: e.clientY - r.top }).length > 0);
    });
  }
  // a tap or a quick click kicks the shoe under it
  let downAt = null;
  cv.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  cv.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8 || performance.now() - downAt.t > 300) return;
    const r = cv.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const hit = Query.point(shoes, p)[0];
    if (!hit) return;
    Body.setVelocity(hit, { x: (hit.position.x - p.x) * 0.15 + (Math.random() - 0.5) * 6, y: -18 - Math.random() * 6 });
    Body.setAngularVelocity(hit, (Math.random() - 0.5) * 0.5);
  });

  function draw() {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    for (const b of shoes) {
      const { img, w, h, flip } = b.plugin;
      if (!img.complete) continue;
      // a soft contact shadow on the floor, smaller the higher the shoe is
      const lift = Math.max(0, H - (b.position.y + h * 0.4));
      const a = Math.max(0, 0.32 - lift / H * 0.5);
      if (a > 0.01) {
        cx.save(); cx.globalAlpha = a; cx.fillStyle = getComputedStyle(cv).color;
        cx.beginPath(); cx.ellipse(b.position.x, H - 6, w * 0.42 * (1 - lift / H * 0.5), 7, 0, 0, Math.PI * 2); cx.fill(); cx.restore();
      }
      cx.save();
      cx.translate(b.position.x, b.position.y);
      cx.rotate(b.angle);
      if (flip) cx.scale(-1, 1);
      cx.drawImage(img, -w / 2, -h / 2, w, h);
      cx.restore();
    }
  }

  let last = 0;
  function frame(now) {
    if (!visible) return;
    const dt = Math.min(now - (last || now), 33); last = now;
    if (!reduce.matches && dt > 0) Engine.update(engine, dt);
    draw();
    requestAnimationFrame(frame);
  }

  size();
  new ResizeObserver(() => { size(); }).observe(cv);
  Promise.all(pics.map((i) => i.decode().catch(() => {}))).then(() => {
    new IntersectionObserver(([en]) => {
      const was = visible; visible = en.isIntersecting;
      if (en.intersectionRatio > 0.35) drop();
      if (visible && !was) { last = 0; requestAnimationFrame(frame); }
    }, { threshold: [0, 0.35] }).observe(sec);
  });
})();
