/* KIRO Runners: the nine shoes wrapped round a tilted cylinder. It turns on
   its own, drag spins it with a throw, scrolling turns it too. Click a shoe and
   the cylinder brings it round, stands up straight and the camera walks in
   while the sheet slides out with sizes and price. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = (a, b, t) => a + (b - a) * t;
const SHOES = [...document.querySelectorAll('#rows button')].map((b) => ({ ...b.dataset, i: +b.dataset.i }));
const N = SHOES.length, SLOT = (Math.PI * 2) / N;

/* ---------- the sheet: details, sizes, bag ---------- */
const SIZES = [7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 12];
let open = -1, bag = 0, size = null;
const sheet = $('#sheet'), scrim = $('#scrim');
function fill(i) {
  const s = SHOES[i];
  $('#sCount').textContent = `${String(i + 1).padStart(2, '0')} of ${String(N).padStart(2, '0')}`;
  $('#sName').textContent = s.name;
  $('#sLine').textContent = `${s.colour}. ${s.line}`;
  $('#sWeight').textContent = `${s.weight} g`;
  $('#sDrop').textContent = `${s.drop} mm`;
  $('#sUse').textContent = s.use;
  $('#sPrice').textContent = `$${s.price}`;
  size = null;
  $('#sizes').innerHTML = '<legend>Size, US men’s</legend>' + SIZES.map((z) => `<label><input type="radio" name="size" value="${z}"><span>${z}</span></label>`).join('');
  const add = $('#add'); add.disabled = true; add.textContent = 'Pick a size';
}
$('#sizes').addEventListener('change', (e) => { size = e.target.value; const add = $('#add'); add.disabled = false; add.textContent = 'Add to bag'; });
$('#add').addEventListener('click', () => {
  if (!size) return;
  bag++; $('#bagN').textContent = bag;
  toast(`${SHOES[open].name}, US ${size}, in your bag`);
});
$('#bagBtn').addEventListener('click', () => toast(bag ? `${bag} in your bag. This is a demo, nothing is charged.` : 'Your bag is empty.'));
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }

let fromHero = false;
function openShoe(i, hero) {
  open = i; fromHero = hero; fill(i);
  sheet.classList.add('on'); sheet.setAttribute('aria-hidden', 'false');
  scrim.classList.add('on'); scrim.classList.toggle('clear', hero);
  if (hero) { focusCard(i); $('.hero').classList.add('focused'); }
  setTimeout(() => $('#close').focus({ preventScroll: true }), 300);
}
function closeShoe() {
  if (open < 0) return;
  const was = open; open = -1;
  sheet.classList.remove('on'); sheet.setAttribute('aria-hidden', 'true'); scrim.classList.remove('on');
  unfocus(); $('.hero').classList.remove('focused');
  if (!fromHero) document.querySelector(`#rows button[data-i="${was}"]`)?.focus({ preventScroll: true });
}
$('#close').addEventListener('click', closeShoe);
scrim.addEventListener('click', closeShoe);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeShoe(); });
$('#rows').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) openShoe(+b.dataset.i, false); });

/* ---------- the cylinder ---------- */
const cv = $('#spin');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch { renderer = null; }
let focusCard = () => {}, unfocus = () => {};
if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const R = 3.3, CW = 1.72, CH = CW * 4 / 3;
  const tilt = new THREE.Group(), ring = new THREE.Group();
  const TILT = { x: 0.2, z: -0.17 };
  scene.add(tilt); tilt.add(ring);

  const vs = `varying vec2 vUv; uniform float uHover; uniform float uLift;
    void main(){ vUv = uv; vec3 p = position + normal * (uHover * 0.16 + uLift * 0.1);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
  const fs = `varying vec2 vUv; uniform sampler2D uMap; uniform float uHover, uDim;
    float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
    void main(){
      vec2 uv = vUv;
      // rounded corners
      if (box(uv - 0.5, vec2(0.5), 0.035) > 0.) discard;
      vec3 c;
      if (!gl_FrontFacing) {
        // the back of a card, seen across the drum: mirrored, dim and grey
        c = texture2D(uMap, vec2(1. - uv.x, uv.y)).rgb;
        float g = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(vec3(g), c, 0.35) * 0.42;
      } else {
        c = texture2D(uMap, uv).rgb * (1. + uHover * 0.06) * mix(1., 0.55, uDim);
      }
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`;
  const loader = new THREE.TextureLoader();
  const cards = SHOES.map((s, i) => {
    const g = new THREE.PlaneGeometry(CW, CH, 28, 1);
    const pos = g.attributes.position, nor = g.attributes.normal;
    // bend the card onto the drum at its own angle
    for (let k = 0; k < pos.count; k++) {
      const a = i * SLOT + pos.getX(k) / R, y = pos.getY(k);
      pos.setXYZ(k, R * Math.sin(a), y, R * Math.cos(a));
      nor.setXYZ(k, Math.sin(a), 0, Math.cos(a));
    }
    const tex = loader.load(`assets/shoes/${s.slug}.webp`);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, uniforms: { uMap: { value: tex }, uHover: { value: 0 }, uLift: { value: 0 }, uDim: { value: 0 } } });
    const mesh = new THREE.Mesh(g, m);
    mesh.userData = { i, hover: 0 };
    ring.add(mesh);
    return mesh;
  });

  // a soft shadow under the drum
  const sh = document.createElement('canvas'); sh.width = sh.height = 128;
  const sx = sh.getContext('2d'), gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(25,23,20,0.32)'); gr.addColorStop(1, 'rgba(25,23,20,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.8, R * 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -CH / 2 - 0.55;
  tilt.add(floor);

  let W = 0, H = 0, baseZ = 12;
  function size() {
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    // keep the whole drum in frame on a narrow screen
    const t = Math.tan(THREE.MathUtils.degToRad(15));
    baseZ = Math.max(12.5, (R * 2 + 1.6) / (2 * t * camera.aspect));
  }
  new ResizeObserver(size).observe(cv); size();

  // spin state: angle, throw velocity, and the focus blend (0 the drum, 1 one shoe)
  let rot = 0.35, vel = 0, focus = 0, focusTo = 0, target = null, hovered = -1;
  const AUTO = 0.0022;
  focusCard = (i) => {
    // the nearest turn that brings card i to face the camera
    let goal = -i * SLOT;
    goal += Math.round((rot - goal) / (Math.PI * 2)) * Math.PI * 2;
    target = goal; focusTo = 1; vel = 0;
    cards.forEach((c) => { c.userData.dimTo = c.userData.i === i ? 0 : 1; });
  };
  unfocus = () => { target = null; focusTo = 0; cards.forEach((c) => { c.userData.dimTo = 0; }); };

  // drag to spin, with a throw; a click that did not move opens the shoe
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null, lastX = 0, moved = 0;
  const pick = (e) => {
    const r = cv.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(cards)[0];
    return hit ? hit.object.userData.i : -1;
  };
  cv.addEventListener('pointerdown', (e) => { if (open >= 0) return; down = e.pointerId; lastX = e.clientX; moved = 0; cv.classList.add('drag'); });
  cv.addEventListener('pointermove', (e) => {
    if (down === e.pointerId) { const dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx); vel = dx * 0.0045; rot += dx * 0.0045; }
    else if (e.pointerType === 'mouse' && open < 0) { hovered = pick(e); cv.style.cursor = hovered >= 0 ? 'pointer' : ''; }
  });
  const up = (e) => {
    if (down !== e.pointerId) return;
    down = null; cv.classList.remove('drag');
    if (moved < 6) { const i = pick(e); if (i >= 0) openShoe(i, true); }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', () => { down = null; cv.classList.remove('drag'); });
  cv.addEventListener('pointerleave', () => { hovered = -1; });

  // scrolling turns it as well
  let lastY = scrollY;
  addEventListener('scroll', () => { const d = scrollY - lastY; lastY = scrollY; if (open < 0) rot += d * 0.0022; }, { passive: true });

  const facing = $('#facing');
  let shownFace = -1, visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(cv);
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    const still = reduce.matches;
    if (target != null) { rot = lerp(rot, target, still ? 1 : 0.08); }
    else if (down == null) { vel = lerp(vel, still ? 0 : AUTO, 0.04); rot += vel; }
    focus = lerp(focus, focusTo, still ? 1 : 0.07);
    ring.rotation.y = rot;
    tilt.rotation.x = TILT.x * (1 - focus); tilt.rotation.z = TILT.z * (1 - focus);
    // walk in on the chosen shoe; on a wide screen keep it left of the sheet
    const wide = W > 760;
    const nearZ = wide ? 8.6 : Math.max(10, baseZ * 0.62);
    camera.position.set(wide ? focus * 1.25 : 0, lerp(1.0, 0.05, focus) - (wide ? 0 : focus * 2.6), lerp(baseZ, nearZ, focus));
    camera.lookAt(wide ? focus * 1.25 : 0, wide ? 0 : -focus * 2.6, 0);
    cards.forEach((c) => {
      const u = c.material.uniforms, d = c.userData;
      d.hover = lerp(d.hover, hovered === d.i && open < 0 ? 1 : 0, 0.12);
      u.uHover.value = d.hover;
      u.uDim.value = lerp(u.uDim.value, d.dimTo || 0, 0.08);
      u.uLift.value = lerp(u.uLift.value, open === d.i ? 1 : 0, 0.08);
    });
    const face = ((Math.round(-rot / SLOT) % N) + N) % N;
    if (face !== shownFace) { shownFace = face; facing.textContent = String(face + 1).padStart(2, '0'); }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
