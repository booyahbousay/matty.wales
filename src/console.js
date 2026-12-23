// Builds the handheld console out of basic shapes. Two halves share a seam at z = 0:
// `front` faces the visitor, `rear` is turned around, so its +z points out of the back.
import * as THREE from 'three';

export const SIZE = { w: 6.6, h: 3.5 };
const YELLOW = 0xffc90a, INK = 0x14233f, METAL = 0xc9d0d8;

const plastic = (color, roughness = .42) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: .35, clearcoatRoughness: .5 });
const metal = (color = METAL, roughness = .28) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });

function roundRect(w, h, r, Type = THREE.Shape) {
  const s = new Type(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
function extrude(shape, depth, bevel = .06) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, bevelOffset: -bevel, curveSegments: 20,
  });
  g.translate(0, 0, bevel);
  return g;
}
const block = (w, h, d, r, mat, bevel) => new THREE.Mesh(extrude(roundRect(w, h, r), d, bevel ?? Math.min(.05, d / 4)), mat);

function shifted(shape, x, y) {
  return new THREE.Path(shape.getPoints(24).map((p) => new THREE.Vector2(p.x + x, p.y + y)));
}

// Draws a label with 2D canvas and returns a plane showing it.
function print(w, h, draw, { px = 220, roughness = .6, metalness = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px); c.height = Math.round(h * px);
  draw(c.getContext('2d'), c.width, c.height);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness, metalness }));
}
const type = (g, s, x, y, size, { weight = 700, colour = '#fff', align = 'left', stretch = 'expanded' } = {}) => {
  g.font = `${weight} ${size}px Archivo, sans-serif`;
  try { g.fontStretch = stretch; } catch {}
  g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y);
};
const at = (o, x, y, z = 0) => (o.position.set(x, y, z), o);

function makeScrew() {
  const s = new THREE.Group(), steel = metal(0xdfe4ea, .24), dark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: .7 });
  const R = .21;
  const profile = [[0, .13], [.1, .13], [.155, .115], [.195, .075], [R, .02], [R, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  const head = new THREE.Mesh(new THREE.LatheGeometry(profile.reverse(), 40), steel);
  head.rotation.x = Math.PI / 2; s.add(head);
  for (const turn of [0, Math.PI / 2]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.25, .058, .03), dark);
    arm.rotation.z = turn; arm.position.z = .1185; s.add(arm);
  }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.075, .06, .72, 20), steel);
  shaft.rotation.x = Math.PI / 2; shaft.position.z = -.36; s.add(shaft);
  const pts = [];
  for (let i = 0; i <= 150; i++) { const a = i / 150 * Math.PI * 2 * 8; pts.push(new THREE.Vector3(Math.cos(a) * .08, Math.sin(a) * .08, -.1 - i / 150 * .6)); }
  s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, .017, 5), steel));
  return s;
}

export function buildConsole(screenCanvas) {
  const { w: W, h: H } = SIZE, R = .75;
  const root = new THREE.Group(), front = new THREE.Group(), rear = new THREE.Group();
  rear.rotation.y = Math.PI; root.add(front, rear);
  const yellow = plastic(YELLOW), navy = plastic(INK, .5), black = plastic(0x0b0f16, .25);

  // ---- Front shell -------------------------------------------------------
  const SW = 3.2, SH = SW * screenCanvas.height / screenCanvas.width;
  const shell = new THREE.Group();
  const face = roundRect(W, H, R); face.holes.push(roundRect(SW + .1, SH + .1, .1, THREE.Path));
  const plate = new THREE.Mesh(extrude(face, .16, .05), yellow); plate.position.z = .4; shell.add(plate);
  const wall = roundRect(W, H, R); wall.holes.push(roundRect(W - .3, H - .3, R - .15, THREE.Path));
  const wallGeo = extrude(wall, .44, .02);
  shell.add(new THREE.Mesh(wallGeo, yellow));
  const bezelShape = roundRect(SW + .5, SH + .46, .22); bezelShape.holes.push(roundRect(SW, SH, .06, THREE.Path));
  shell.add(at(new THREE.Mesh(extrude(bezelShape, .07, .025), black), 0, 0, .54));
  shell.add(at(print(1.6, .2, (g, w, h) => type(g, 'matty.wales', w / 2, h / 2, h * .8, { align: 'center', colour: '#14233f', weight: 800 })), 0, -1.53, .565));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(.045, 16), black); shell.add(at(hole, 2.3 + i * .16, -1.12 - j * .17, .562));
  }
  front.add(shell);

  // ---- Buttons -----------------------------------------------------------
  const buttons = new THREE.Group();
  for (const [w, h] of [[.92, .32], [.32, .92]]) buttons.add(at(block(w, h, .3, .07, navy, .045), -2.6, .35, .42));
  const red = plastic(0xd3122f, .35);
  for (const [x, y, s] of [[2.87, .6, 'A'], [2.33, .14, 'B']]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.24, .25, .32, 40), red);
    b.rotation.x = Math.PI / 2; buttons.add(at(b, x, y, .55));
    buttons.add(at(print(.3, .3, (g, w, h) => type(g, s, w / 2, h * .54, h * .7, { align: 'center', weight: 800 })), x, y, .716));
  }
  for (const x of [-2.82, -2.38]) { const b = block(.34, .12, .16, .055, navy, .03); b.rotation.z = .45; buttons.add(at(b, x, -.98, .48)); }
  front.add(buttons);

  // ---- Screen ------------------------------------------------------------
  const screen = new THREE.Group();
  screen.add(at(block(SW + .3, SH + .3, .14, .08, black), 0, 0, .3));
  const screenMap = new THREE.CanvasTexture(screenCanvas);
  screenMap.colorSpace = THREE.SRGBColorSpace; screenMap.magFilter = THREE.NearestFilter; screenMap.anisotropy = 8;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false }));
  screen.add(at(display, 0, 0, .5));
  front.add(screen);

  // ---- Circuit board (rear side) -----------------------------------------
  const board = new THREE.Group();
  const BW = W - .55, BH = H - .55;
  board.add(block(BW, BH, .07, .5, new THREE.MeshStandardMaterial({ color: 0x0d4a3a, roughness: .45 }), .012));
  board.add(at(print(BW - .1, BH - .1, (g, w, h) => {
    const u = w / (BW - .1), X = (x) => w / 2 + x * u, Y = (y) => h / 2 - y * u;
    g.strokeStyle = '#2a8062'; g.lineWidth = u * .022; g.lineJoin = 'round';
    const trace = (...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke(); };
    for (let i = 0; i < 9; i++) {
      const o = i * .075;
      trace([-1.35 + o, .95], [-1.35 + o, .5 - o * .4], [-1.0 + o, .15 - o * .4], [-1.0 + o, -.5]);
      trace([-.35, -.35 - o], [.3 + o * .4, -.35 - o], [.6 + o * .4, -.05 - o], [1.9, -.05 - o]);
      trace([-2.8, .2 - o], [-2.1 + o * .3, .2 - o], [-1.75 + o * .3, -.15 - o], [-1.5, -.15 - o]);
    }
    for (let i = 0; i < 46; i++) {
      const x = ((i * 137.5) % 560) / 100 - 2.8, y = ((i * 71.3) % 250) / 100 - 1.25;
      g.fillStyle = '#d9a93a'; g.beginPath(); g.arc(X(x), Y(y), u * .035, 0, 7); g.fill();
      g.fillStyle = '#0b2b22'; g.beginPath(); g.arc(X(x), Y(y), u * .016, 0, 7); g.fill();
    }
  }), 0, 0, .073));
  const gold = metal(0xe2b04a, .3), chipMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: .55 });
  function chip(name, sub, x, y, w, h) {
    const c = new THREE.Group(); c.add(block(w, h, .17, .04, chipMat, .025));
    c.add(at(print(w, h, (g, cw, ch) => {
      const size = Math.min(ch * .3, cw * 1.25 / name.length);
      type(g, name, cw / 2, ch * (sub ? .43 : .52), size, { align: 'center', colour: '#f1f4f8' });
      if (sub) type(g, sub, cw / 2, ch * .72, Math.min(ch * .13, 26), { align: 'center', weight: 500, colour: '#a9b4c4', stretch: 'normal' });
      g.fillStyle = '#5a6472'; g.beginPath(); g.arc(cw * .1, ch * .14, ch * .035, 0, 7); g.fill();
    }), 0, 0, .173));
    const n = Math.floor(w / .12), pin = new THREE.BoxGeometry(.05, h + .2, .04);
    const pins = new THREE.InstancedMesh(pin, gold, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) pins.setMatrixAt(i, m.makeTranslation((i - (n - 1) / 2) * .12, 0, .03));
    c.add(pins); board.add(at(c, x, y, .07));
  }
  chip('Python', 'main processor', -1.0, -.72, 1.45, .92);
  chip('Java', '', -2.42, .52, .8, .46);
  chip('C++', '', -2.42, -.32, .8, .46);
  chip('JavaScript', '', .42, -.82, .98, .46);
  chip('SQL', 'memory', 2.38, .72, .92, .62);
  const cap = new THREE.CylinderGeometry(.11, .11, .24, 24);
  for (const [x, y] of [[-2.7, -.88], [-2.42, -.88], [-2.14, -.88]]) {
    const c = new THREE.Mesh(cap, metal(0xb9c1ca, .35)); c.rotation.x = Math.PI / 2; board.add(at(c, x, y, .18));
  }
  board.add(at(block(1.8, .3, .2, .04, black), 0, .28, .07)); // cartridge connector
  board.position.z = -.12; rear.add(board);

  // ---- Battery, radio, cartridge -----------------------------------------
  const battery = new THREE.Group();
  battery.add(block(1.3, .95, .2, .08, new THREE.MeshStandardMaterial({ color: 0xe9edf2, roughness: .4 })));
  battery.add(at(print(1.3, .95, (g, w, h) => {
    g.fillStyle = '#d3122f'; g.fillRect(w * .06, h * .1, w * .88, h * .2);
    type(g, 'BATTERY', w * .1, h * .205, h * .13);
    type(g, 'First Class', w * .08, h * .52, h * .16, { colour: '#14233f', weight: 800 });
    type(g, 'Keep away from boredom', w * .08, h * .77, h * .085, { colour: '#3c4a63', weight: 500, stretch: 'normal' });
  }), 0, 0, .203));
  rear.add(at(battery, 2.05, -.78, -.04));

  const radio = new THREE.Group();
  radio.add(block(1.0, .8, .2, .06, metal(0xd5dae0, .34), .035));
  radio.add(at(print(1.0, .8, (g, w, h) => {
    type(g, '1st', w / 2, h * .42, h * .46, { align: 'center', weight: 850, colour: '#1a2436' });
    type(g, 'IBM Hackathon 2024', w / 2, h * .77, h * .095, { align: 'center', weight: 600, colour: '#1a2436', stretch: 'normal' });
  }), 0, 0, .203));
  const under = block(.92, .72, .05, .05, new THREE.MeshStandardMaterial({ color: 0x0d4a3a }), .01); radio.add(at(under, 0, 0, -.05));
  rear.add(at(radio, 1.36, .74, .02));

  const cart = new THREE.Group();
  const cw = 1.75, ch = 1.6;
  cart.add(block(cw, ch, .26, .1, plastic(0xe6ebf2, .5)));
  cart.add(at(print(cw - .22, ch - .5, (g, w, h) => {
    g.fillStyle = '#d3122f'; g.beginPath(); g.roundRect(0, 0, w, h, h * .07); g.fill();
    const ex = w * .32, ey = h * .13, ew = w * .36, eh = h * .4;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(ex, ey, ew, eh, 8); g.fill();
    g.strokeStyle = '#d3122f'; g.lineWidth = h * .035; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(ex, ey + 4); g.lineTo(ex + ew / 2, ey + eh * .6); g.lineTo(ex + ew, ey + 4); g.stroke();
    type(g, 'MAIL SERVER', w / 2, h * .77, h * .135, { align: 'center', weight: 850 });
  }), 0, .12, .263));
  for (let i = 0; i < 9; i++) cart.add(at(new THREE.Mesh(new THREE.BoxGeometry(.1, .2, .02), gold), (i - 4) * .155, -.68, .262));
  rear.add(at(cart, 0, 1.12, -.02));

  // ---- Back shell and screws ----------------------------------------------
  const back = new THREE.Group();
  const spots = [[-2.75, 1.2], [2.75, 1.2], [-2.75, -1.2], [2.75, -1.2]];
  const lid = roundRect(W, H, R);
  for (const [x, y] of spots) lid.holes.push(new THREE.Path().absarc(x, y, .29, 0, Math.PI * 2, true));
  back.add(at(new THREE.Mesh(extrude(lid, .14, .045), yellow), 0, 0, .42));
  back.add(new THREE.Mesh(wallGeo, yellow));
  const wellMat = new THREE.MeshStandardMaterial({ color: 0xa87700, roughness: .7 });
  for (const [x, y] of spots) back.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .06, 32).rotateX(Math.PI / 2), wellMat), x, y, .4));
  for (let i = 0; i < 7; i++) back.add(at(block(.07, .62, .02, .034, navy, .004), 1.35 + i * .17, .62, .548));
  back.add(at(print(2.9, 1.36, (g, w, h) => {
    g.fillStyle = '#f3f5f9'; g.beginPath(); g.roundRect(0, 0, w, h, h * .07); g.fill();
    const c = { colour: '#14233f' }, l = w * .055;
    type(g, 'Matthew Bousie', l, h * .17, h * .15, { ...c, weight: 850 });
    g.fillStyle = '#14233f'; g.fillRect(l, h * .29, w - l * 2, 4);
    [['Type', 'Software engineer'], ['Origin', 'South Wales'], ['Tested at', 'University of Leicester'], ['Result', 'First Class']].forEach(([a, b], i) => {
      const y = h * (.41 + i * .155);
      type(g, a, l, y, h * .095, { ...c, weight: 500, stretch: 'normal' }); type(g, b, w * .3, y, h * .1, { ...c, weight: 700, stretch: 'normal' });
    });
  }), -.55, -.4, .566));
  rear.add(back);
  const screws = spots.map(([x, y]) => { const s = at(makeScrew(), x, y, .44); s.userData.home = s.position.clone(); rear.add(s); return s; });

  const parts = { shell, buttons, screen, board, battery, radio, cart, back };
  for (const p of Object.values(parts)) p.userData.home = p.position.clone();
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = !o.material.transparent; });
  display.castShadow = false;
  return { root, parts, screws, display, screenMap };
}
