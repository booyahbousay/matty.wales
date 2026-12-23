import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildConsole, SIZE } from './console.js';
import { createGame, W as GW, H as GH } from './game.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width:860px) and (orientation:portrait)');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const PI = Math.PI;

// One pose per section. rot is the whole console; side is where it sits on wide screens.
const VIEW = [
  { rot: [.22, -.42, .05], scale: 1, side: 1 },             // hello
  { rot: [.12, PI - .22, -.03], scale: 1, side: 1 },        // screws
  { rot: [.28, PI + .24, .02], scale: 1.02, side: -1 },     // board
  { rot: [.3, PI + .42, 0], scale: 1, side: -1 },        // hackathon
  { rot: [.2, PI - .35, 0], scale: .95, side: 1, y: -.75 }, // mail server
  { rot: [.42, PI + .98, 0], scale: .66, side: -1.12 },        // every part
  { rot: [.16, PI * 2 - .3, .03], scale: 1, side: 1 },      // back together
];
// Where each part goes, as an offset from home: [x, y, z, turn]. Missing means home.
const GONE = [0, -9, 4, -1.2];
const MOVES = {
  back: { 2: GONE, 3: GONE, 4: GONE, 5: [0, 0, 2.7, 0] },
  radio: { 3: [-.25, .1, 2.6, .12], 5: [0, 0, 1.75, 0] },
  cart: { 4: [0, 1.55, .9, 0], 5: [0, .9, 1.2, 0] },
  battery: { 5: [0, 0, 1.2, 0] },
  board: { 5: [0, 0, .5, 0] },
  screen: { 5: [0, 0, 1.0, 0] },
  shell: { 5: [0, 0, 2.2, 0] },
  buttons: { 5: [0, 0, 3.3, 0] },
};
const SCREWS = { 2: [0, -9, 4.6, 0], 3: [0, -9, 4.6, 0], 4: [0, -9, 4.6, 0], 5: [0, 0, 3.7, 0] };

async function run() {
  await Promise.all(['800 40px Archivo', '500 40px Archivo', '16px Silkscreen'].map((f) => document.fonts.load(f))).catch(() => {});
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .5;
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 80);
  camera.position.z = 19;
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.position.set(-5, 8, 13); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 34 });
  scene.add(sun);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShadowMaterial({ color: 0x04122e, opacity: .42 }));
  mat.position.z = -4; mat.receiveShadow = true; scene.add(mat);

  const scoreEl = $('#score');
  const game = createGame((n, of) => { scoreEl.textContent = `You spotted ${n} of ${of} screws.`; });
  const { root, parts, screws, display, screenMap } = buildConsole(game.canvas);
  const rig = new THREE.Group(); rig.add(root); scene.add(rig);

  // Detection boxes are real buttons, so they work from the keyboard too.
  const undone = [0, 0, 0, 0], clicked = [false, false, false, false];
  const boxes = screws.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.innerHTML = '<span>Phillips screw</span>'; b.setAttribute('aria-label', `Undo Phillips screw ${i + 1} of 4`);
    b.addEventListener('click', () => { clicked[i] = true; });
    $('#boxes').append(b); return b;
  });

  let width, height, vw, tops = [], dirty = true;
  const sections = $$('main > section');
  function measure() {
    const r = $('#bench').getBoundingClientRect();
    if (width !== r.width || height !== r.height) {
      width = r.width; height = r.height;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.updateProjectionMatrix();
    }
    vw = 2 * camera.position.z * Math.tan(camera.fov * PI / 360) * camera.aspect;
    tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
    dirty = true;
  }
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure); measure();

  // 0 at the first section, 1 at the second and so on, resting while each is being read.
  function progress() {
    const centre = scrollY + innerHeight * (phone.matches ? .74 : .55), reach = innerHeight * (phone.matches ? .2 : .36);
    let p = 0;
    for (let i = 1; i < tops.length; i++) p += clamp((centre + reach - tops[i]) / (2 * reach));
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) p = tops.length - 1;
    return calm ? Math.round(p) : p;
  }

  let p = progress();
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!calm) addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5;
  });

  const v = new THREE.Vector3(), zero = [0, 0, 0, 0];
  function pose() {
    const i = Math.min(Math.floor(p), VIEW.length - 2), f = p - i;
    const a = VIEW[i], b = VIEW[i + 1], t = ease(f);
    const late = ease(clamp((f - .3) / .7)); // screws leave before the lid does
    root.rotation.set(mix(a.rot[0], b.rot[0], t) + mouse.y * .14, mix(a.rot[1], b.rot[1], t) + mouse.x * .22, mix(a.rot[2], b.rot[2], t));

    const wide = !phone.matches, room = wide ? vw * .47 : vw * .86;
    const fit = Math.min(room / SIZE.w, wide ? 1.12 : 1.1);
    rig.scale.setScalar(fit * mix(a.scale, b.scale, t));
    rig.position.set(wide ? mix(a.side, b.side, t) * vw * .22 : 0, mix(a.y || 0, b.y || 0, t) * fit - (wide ? 0 : .35), 0);

    const pop = undone.every((u) => u > .9) && p < 1.6 ? 1 : 0;
    parts.back.userData.pop = mix(parts.back.userData.pop || 0, pop, calm ? 1 : .12);
    for (const [name, moves] of Object.entries(MOVES)) {
      const part = parts[name], from = moves[i] || zero, to = moves[i + 1] || zero, k = name === 'back' && i === 1 ? late : t;
      part.position.copy(part.userData.home).add(v.set(mix(from[0], to[0], k), mix(from[1], to[1], k), mix(from[2], to[2], k)));
      part.rotation.x = mix(from[3], to[3], k);
      if (name === 'back') part.position.z += part.userData.pop * .5 * (1 - late * (i === 1));
    }
    screws.forEach((s, n) => {
      const goal = p < .75 || p > 5.55 ? 0 : (clicked[n] || p > 1.04 + n * .05 ? 1 : 0);
      if (p < .75) clicked[n] = false;
      undone[n] = calm ? goal : mix(undone[n], goal, .085);
      const from = SCREWS[i] || zero, to = SCREWS[i + 1] || zero, k = i === 1 ? late : t, u = undone[n];
      s.position.copy(s.userData.home).add(v.set(mix(from[0], to[0], k), mix(from[1], to[1], k), mix(from[2], to[2], k) + u * 1.25));
      s.rotation.z = .5 + n * .8 + u * PI * 7;
    });
  }

  function placeBoxes() {
    const show = Math.abs(p - 1) < .3;
    screws.forEach((s, n) => {
      const on = show && !clicked[n] && undone[n] < .05;
      boxes[n].classList.toggle('on', on);
      if (!on) return;
      s.getWorldPosition(v).project(camera);
      boxes[n].classList.toggle('flip', v.x > .55);
      const size = Math.max(34, .62 * rig.scale.x * width / vw);
      boxes[n].style.width = boxes[n].style.height = `${size}px`;
      boxes[n].style.transform = `translate(${(v.x + 1) / 2 * width - size / 2}px,${(1 - v.y) / 2 * height - size / 2}px)`;
    });
  }

  // ---- Playing on the screen ------------------------------------------------
  const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
  function screenAt(e) {
    const r = canvas.getBoundingClientRect();
    if (e.clientY > r.bottom) return null;
    pt.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(pt, camera);
    const hit = ray.intersectObject(display)[0];
    return hit ? [hit.uv.x * GW, (1 - hit.uv.y) * GH] : null;
  }
  const facing = () => p < .3 || p > VIEW.length - 1.3;
  const busy = (e) => e.target.closest?.('a,button');
  let lastPress = 0;
  addEventListener('pointerdown', (e) => {
    if (!facing() || !game.playing || busy(e)) return;
    const s = screenAt(e); if (s) { game.press(...s, performance.now()); lastPress = e.timeStamp; }
  });
  addEventListener('click', (e) => {
    if (!facing() || game.playing || busy(e) || e.timeStamp - lastPress < 400) return;
    const s = screenAt(e); if (s) game.press(...s, performance.now());
  });
  addEventListener('pointermove', (e) => {
    document.documentElement.style.cursor = e.pointerType === 'mouse' && facing() && !busy(e) && screenAt(e) ? 'pointer' : '';
  });
  addEventListener('keydown', (e) => { if (facing() && game.key(e.key, performance.now())) e.preventDefault(); });
  $$('[data-play]').forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => { b.blur(); scoreEl.textContent = 'Game started. Use the arrow keys and Enter, or click the screws.'; game.start(performance.now()); });
  });
  $$('[data-3d]').forEach((el) => { el.hidden = false; });

  let last = 0, before = '';
  function frame(now) {
    const goal = progress(), dt = Math.min(now - last, 60); last = now;
    p = calm || Math.abs(goal - p) < .0005 ? goal : mix(p, goal, 1 - Math.exp(-dt / 130));
    for (const k of ['x', 'y']) mouse[k] = mix(mouse[k], mouse['t' + k], 1 - Math.exp(-dt / 160));
    if (!facing() && game.playing) game.stop();
    pose();
    // Only draw when something moved, so an idle page costs next to nothing.
    const live = facing() && (game.playing || !calm);
    const state = [p, mouse.x, mouse.y, parts.back.userData.pop, ...undone].map((n) => n.toFixed(4)).join() + (live ? Math.floor(now / (game.playing ? 16 : 60)) : '');
    if (dirty || state !== before) {
      if (facing()) { game.draw(now, calm); screenMap.needsUpdate = true; }
      rig.updateMatrixWorld(true); placeBoxes(); renderer.render(scene, camera);
      before = state; dirty = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  measure();
}

run().catch((e) => { console.warn('3D is off:', e.message); $('#scene').hidden = true; $('#poster').hidden = false; });
