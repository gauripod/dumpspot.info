// The garden, before planting. Every report is a potted sapling waiting on the hill, oldest first;
// a more detailed report is a fuller sapling. Hover or tap a pot to see the report behind it. Spot lives here.
// The sky follows the visitor's own clock. Plain canvas, drawn only while it can be seen.
import { stroller, liveCanvas } from "../ui/spot.js";

const SKIES = {
  dawn: { top: "#9fb7ff", bottom: "#ffd9c4", sun: "#fff1c9", hill: ["#bcd5b4", "#9cc499", "#73ac77", "#4c8f58"], leaf: ["#3f9a4f", "#67b865"] },
  day: { top: "#8ecaf8", bottom: "#e8f5ff", sun: "#fff3bf", hill: ["#c9e6bd", "#a5d597", "#79bf76", "#4c9f5c"], leaf: ["#23924a", "#4fb867"] },
  dusk: { top: "#4b4fb8", bottom: "#f3a6a0", sun: "#ffe2a8", hill: ["#8b8fb4", "#6b7f93", "#4c6d66", "#34584d"], leaf: ["#3c7a55", "#5d9a66"] },
  night: { top: "#0b1433", bottom: "#2c3f7a", sun: "#f4f1d0", hill: ["#2f406b", "#263a5c", "#1d3346", "#152b35"], leaf: ["#2f7357", "#478f6b"] },
};
export const skyNow = () => {
  const h = new Date().getHours();
  return h >= 5 && h < 8 ? "dawn" : h >= 8 && h < 17 ? "day" : h >= 17 && h < 20 ? "dusk" : "night";
};
const TOP = [0.5, 0.62, 0.74, 0.88]; // where each hill starts, of the height
const ridge = (band, x) => Math.sin(x * 0.0042 + band * 2.1) * (13 - band * 1.5) + Math.sin(x * 0.0113 + band * 5) * (5 - band * 0.6);

export function createGardenScene(cv, { onHover, onPick }) {
  let sky = skyNow(), reports = [], points = () => 30, pots = [], laidFor = "", spot = null, W = 0, H = 0, hov = null, px = 0;
  const mouse = { x: 0, y: -1, in: false };
  const flies = Array.from({ length: 34 }, (_, i) => [(i * 0.618) % 1, (i * 0.377) % 1, i * 1.7]);
  const stars = Array.from({ length: 80 }, (_, i) => [(i * 0.754877) % 1, (i * 0.569840) % 1]);
  const yAt = (band, x) => H * TOP[band] + ridge(band, x + band * 400);

  // Rows fill from the front hill back. Only as many as fit comfortably; the newest stay.
  function layout() {
    const key = `${W}x${H}:${reports.length}:${reports[0]?.id}`;
    if (key === laidFor) return;
    laidFor = key;
    const gap = W < 720 ? 36 : 58, per = Math.max(4, Math.floor((W - 48) / gap));
    const rows = [2, 1, 0], shown = reports.slice(-per * rows.length), n = shown.length;
    const used = Math.ceil(n / per) || 1, each = Math.ceil(n / used);
    pots = shown.map((r, i) => {
      const row = Math.floor(i / each), count = Math.min(each, n - row * each), k = i - row * each;
      const step = Math.min(W < 720 ? 44 : 92, (W - 48) / count);
      return { r, n: reports.length - n + i + 1, band: rows[row], x: W / 2 + (k - (count - 1) / 2) * step + Math.sin(i * 7.3) * step * 0.12, size: (W < 720 ? 0.72 : 1) * (1 - row * 0.12), grow: Math.max(0.08, Math.min(1, (points(r) - 12) / 42)), lean: Math.sin(i * 4.1), k: 1 };
    });
    onHover(null);
  }

  function pot(c, p, time) {
    const y = yAt(p.band, p.x) + 7, s = p.size * p.k, L = SKIES[sky].leaf;
    p.sy = y;
    c.save();
    c.translate(p.x, y);
    c.scale(s, s);
    c.fillStyle = "rgba(10,25,30,.16)";
    c.beginPath();
    c.ellipse(0, 0, 15, 3, 0, 0, 7);
    c.fill();
    // stem and leaves
    const h = 12 + p.grow * 26, sway = Math.sin(time * 1.3 + p.x * 0.05) * 1.6 + p.lean * 2;
    c.strokeStyle = L[0];
    c.lineWidth = 2.6;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, -20);
    c.quadraticCurveTo(0, -20 - h * 0.6, sway, -20 - h);
    c.stroke();
    const pairs = 1 + Math.round(p.grow * 2);
    for (let i = 0; i < pairs; i++) {
      const t = pairs === 1 ? 1 : 0.42 + (0.58 * i) / (pairs - 1), big = 6.5 + p.grow * 5 - i * 1.2;
      for (const k of [-1, 1]) {
        c.save();
        c.translate(sway * t * t, -20 - h * t);
        c.rotate(k * (0.72 - i * 0.12) + sway * 0.02);
        c.fillStyle = k < 0 ? L[0] : L[1];
        c.beginPath();
        c.moveTo(0, 1);
        c.bezierCurveTo(k * big * 0.9, -big * 0.3, k * big * 0.8, -big * 1.5, k * big * 0.2, -big * 1.9);
        c.bezierCurveTo(-k * big * 0.35, -big * 1.2, -k * big * 0.3, -big * 0.4, 0, 1);
        c.fill();
        c.restore();
      }
    }
    const dark = sky === "night" || sky === "dusk";
    c.fillStyle = p === hov ? "#2448d8" : dark ? "#8fa3d8" : "#fff";
    c.beginPath();
    c.moveTo(-10, -18);
    c.lineTo(10, -18);
    c.lineTo(7.5, 0);
    c.quadraticCurveTo(0, 2, -7.5, 0);
    c.closePath();
    c.fill();
    c.fillStyle = p === hov ? "#1a35a8" : dark ? "#a9bae6" : "#dfe7f8";
    c.beginPath();
    c.roundRect(-12, -22, 24, 6, 2.5);
    c.fill();
    c.restore();
  }

  const live = liveCanvas(cv, (c, w, h, dt, time, still) => {
    W = w;
    H = h;
    layout();
    const S = SKIES[sky], goal = mouse.in && !still ? (mouse.x / W - 0.5) * 2 : 0;
    px += (goal - px) * (1 - Math.exp(-dt * 4));
    const g = c.createLinearGradient(0, 0, 0, H * 0.8);
    g.addColorStop(0, S.top);
    g.addColorStop(1, S.bottom);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const sx = W * (W < 720 ? 0.8 : 0.88) - px * 8, sy = H * (W < 720 ? 0.38 : 0.25);
    if (sky === "night") {
      c.fillStyle = "rgba(255,255,255,.75)";
      stars.forEach(([a, b], i) => (c.globalAlpha = 0.45 + Math.sin(time * 1.3 + i) * 0.3, c.beginPath(), c.arc(a * W, b * H * 0.48, i % 4 ? 0.8 : 1.4, 0, 7), c.fill()));
      c.globalAlpha = 1;
    }
    c.fillStyle = S.sun;
    for (const [r, a] of [[78, 0.12], [56, 0.18], [34, 1]]) (c.globalAlpha = a), c.beginPath(), c.arc(sx, sy, W < 720 ? r * 0.7 : r, 0, 7), c.fill();
    c.globalAlpha = 1;
    // clouds
    if (sky !== "night") {
      c.fillStyle = sky === "dusk" ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.6)";
      for (let i = 0; i < 3; i++) {
        const x = (((i * 0.37 * W + time * (4 + i * 2)) % (W + 260)) + W + 260) % (W + 260) - 130, y = H * (0.31 + i * 0.065);
        c.beginPath();
        for (const [dx, dy, r] of [[-34, 4, 15], [-12, -5, 22], [16, -2, 19], [38, 6, 13]]) c.moveTo(x + dx + r, y + dy), c.arc(x + dx, y + dy, r, 0, 7);
        c.fill();
      }
    }
    for (let b = 0; b < 4; b++) {
      c.fillStyle = S.hill[b];
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, yAt(b, x));
      c.lineTo(W, H);
      c.fill();
      for (const p of pots) if (p.band === b) (p.k += ((p === hov ? 1.16 : 1) - p.k) * (1 - Math.exp(-dt * 12))), pot(c, p, time);
    }
    // Spot walks in front, on the nearest hill
    const size = W < 720 ? 0.95 : 1.3;
    if (!spot || spot.scale !== size) spot = stroller({ x: W * 0.3, scale: size });
    if (spot.x > W - 30) spot.x = W - 56; // the window got narrower
    const near = mouse.in && Math.hypot(mouse.x - spot.x, mouse.y - (yAt(3, spot.x) - 32 * size)) < 46 * size;
    if (!still) spot.tick(dt, 56, W - (W > 900 ? 260 : 56), near);
    c.save();
    c.translate(spot.x, yAt(3, spot.x) + 12);
    spot.draw(c, time, sky === "night");
    c.restore();
    if (sky === "night" || sky === "dusk") {
      c.fillStyle = "#ffec8c";
      for (const [a, b, k] of flies) (c.globalAlpha = 0.4 + Math.sin(time * 2.4 + k) * 0.4), c.beginPath(), c.arc(((a + Math.cos(time * 0.2 + k) * 0.02 + 1) % 1) * W, H * (0.5 + b * 0.46) + Math.sin(time * 0.5 + k) * 8, 1.7, 0, 7), c.fill();
      c.globalAlpha = 1;
    }
  });

  const find = (x, y) => pots.slice().reverse().find((p) => Math.abs(x - p.x) < 17 * p.size + 3 && y < (p.sy ?? yAt(p.band, p.x) + 7) + 6 && y > (p.sy ?? 0) - 66 * p.size) || null;
  function over(x, y) {
    const p = find(x, y);
    if (p === hov) return;
    hov = p;
    cv.style.cursor = p ? "pointer" : "";
    onHover(p && p.r, p && { x: Math.max(130, Math.min(W - 130, p.x)), y: p.sy - 64 * p.size }, p?.n);
    live.redraw();
  }
  const at = (e) => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  cv.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    [mouse.x, mouse.y] = at(e);
    mouse.in = true;
    over(mouse.x, mouse.y);
  });
  cv.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && ((mouse.in = false), over(-1, -1)));
  // mouse: click opens. touch: first tap shows whose it is, second opens.
  let touched = null;
  cv.addEventListener("click", (e) => {
    const [x, y] = at(e), p = find(x, y), touch = e.pointerType === "touch";
    if (p && (!touch || touched === p)) return onPick(p.r);
    touched = touch ? p : null;
    over(x, y);
  });

  return {
    setReports(rows, pts) {
      points = pts;
      laidFor = "";
      reports = rows.slice().sort((a, b) => new Date(a.ts) - new Date(b.ts));
      live.redraw();
    },
    setSky(k) {
      sky = k || skyNow();
      live.redraw();
    },
    sky: () => sky,
  };
}
