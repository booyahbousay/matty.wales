// Screw Spotter: the little game that runs on the console's screen.
// Click Phillips screws, leave the other heads alone.
export const W = 320, H = 224;
const COLS = 4, ROWS = 3, TOP = 32, CW = W / COLS, CH = (H - TOP) / ROWS;
const DARK = '#14251f', MID = '#4f7a55', LIGHT = '#c9e6a8';

export function createGame(onEnd) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  let mode = 'title', cells = [], score = 0, seen = 0, ends = 0, next = 0, cursor = -1, endedAt = 0;

  const text = (s, x, y, size = 16, align = 'center', colour = DARK) => {
    g.fillStyle = colour; g.font = `${size}px Silkscreen, monospace`;
    g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y);
  };
  function head(kind, x, y, r, turn = 0, flash = 0) {
    g.save(); g.translate(x, y); g.rotate(turn);
    g.fillStyle = flash < 0 ? '#a33' : DARK; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = flash > 0 ? '#fff' : LIGHT; g.beginPath(); g.arc(0, 0, r - 3, 0, 7); g.fill();
    g.fillStyle = DARK;
    const a = r * .62, b = r * .2;
    if (kind === 'phillips') { g.fillRect(-a, -b, a * 2, b * 2); g.fillRect(-b, -a, b * 2, a * 2); }
    if (kind === 'slot') g.fillRect(-a * 1.15, -b, a * 2.3, b * 2);
    if (kind === 'hex') { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(Math.cos(i * Math.PI / 3) * a, Math.sin(i * Math.PI / 3) * a); g.fill(); }
    if (kind === 'square') g.fillRect(-a * .7, -a * .7, a * 1.4, a * 1.4);
    g.restore();
  }

  function start(now) {
    mode = 'play'; score = seen = 0; ends = now + 20000; next = now; cursor = -1;
    cells = Array(COLS * ROWS).fill(null);
  }
  function hit(i, now) {
    const c = cells[i];
    if (!c || c.hit) return;
    c.hit = c.kind === 'phillips' ? 1 : -1; c.dies = now + 180;
    score = Math.max(0, score + c.hit);
  }
  return {
    canvas,
    get playing() { return mode === 'play'; },
    start,
    stop() { mode = 'title'; },
    press(x, y, now) {
      if (mode !== 'play') { if (now - endedAt > 700) start(now); return; }
      if (y < TOP) return;
      hit(Math.floor((y - TOP) / CH) * COLS + Math.floor(x / CW), now);
    },
    key(k, now) {
      if (mode !== 'play') return false;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[k];
      if (step) { cursor = cursor < 0 ? 0 : (cursor + step + cells.length) % cells.length; return true; }
      if (k === 'Enter' || k === ' ') { if (cursor >= 0) hit(cursor, now); return true; }
      if (k === 'Escape') { mode = 'title'; return true; }
      return false;
    },
    draw(now, still) {
      g.fillStyle = LIGHT; g.fillRect(0, 0, W, H);
      if (mode === 'title') {
        text('CROESO!', W / 2, 40, 32);
        const t = still ? 0 : now / 900;
        ['slot', 'phillips', 'hex'].forEach((k, i) => head(k, W / 2 + (i - 1) * 72, 105, 26, t + i));
        text('SCREW SPOTTER', W / 2, 160, 24);
        if (still || now % 1200 < 800) text('PRESS TO PLAY', W / 2, 194, 16, 'center', MID);
        return;
      }
      if (mode === 'end') {
        text('YOU SPOTTED', W / 2, 46, 24);
        text(String(score), W / 2, 104, 64);
        text(`OF ${seen} SCREWS`, W / 2, 158, 24);
        text('PRESS TO PLAY AGAIN', W / 2, 196, 16, 'center', MID);
        return;
      }
      const left = ends - now;
      if (left <= 0) { mode = 'end'; endedAt = now; onEnd(score, seen); return; }
      if (now >= next) {
        const free = cells.flatMap((c, i) => c ? [] : [i]);
        if (free.length && left > 900) {
          const kind = Math.random() < .55 ? 'phillips' : ['slot', 'hex', 'square'][Math.random() * 3 | 0];
          if (kind === 'phillips') seen++;
          cells[free[Math.random() * free.length | 0]] = { kind, born: now, dies: now + 1000 + left / 25, turn: Math.random() * 3 };
        }
        next = now + 330 + left / 60;
      }
      g.fillStyle = DARK; g.fillRect(0, 0, W, TOP - 4);
      text(`SCREWS ${score}`, 10, 14, 16, 'left', LIGHT);
      text(`${Math.ceil(left / 1000)}`, W - 10, 14, 16, 'right', LIGHT);
      cells.forEach((c, i) => {
        const x = (i % COLS + .5) * CW, y = TOP + (Math.floor(i / COLS) + .5) * CH;
        g.fillStyle = MID; g.fillRect(x - 2, y - 2, 4, 4);
        if (c && now > c.dies) { cells[i] = null; c = null; }
        if (c) head(c.kind, x, y, 26 * Math.min(1, (now - c.born) / 90 + .3), c.turn, c.hit || 0);
        if (i === cursor) { g.strokeStyle = DARK; g.lineWidth = 3; g.strokeRect(x - CW / 2 + 4, y - CH / 2 + 3, CW - 8, CH - 6); }
      });
    },
  };
}
