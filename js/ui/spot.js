// Spot, alive: one dog, used in the garden, on Points and on the front page. Canvas 2D, feet at
// y = 0, about 70 units tall. Two drawings: from the side, and from the front with the logo's face.
//
// Rules that keep Spot looking right:
// - Spot is never scaled in one direction. Turning goes side, front, other side, and once a turn
//   starts it always finishes.
// - Bones have fixed lengths. A paw that would be out of reach comes in; a leg never stretches.
// - A paw on the ground moves back exactly as fast as the body goes forward, so it never slides.
import { dog } from "./brand.js";

const INK = "#10231a", BLUE = "#2448d8", RED = "#ff4a2e", TAG = "#ffd23f";
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const frac = (n) => ((n % 1) + 1) % 1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── Gait ─────────────────────────────────────────────────────────────
const STEP = 19;
const duty = (run) => mix(0.62, 0.44, run);
export const stride = (run = 0) => STEP / duty(run); // body travel per full cycle
// Walk: back left, front left, back right, front right. Trot: diagonal pairs.
export const LEGS = [
  { far: true, hind: true, w: 0.5, t: 0.5 },
  { far: true, hind: false, w: 0.75, t: 1 },
  { far: false, hind: true, w: 0, t: 0 },
  { far: false, hind: false, w: 0.25, t: 0.5 },
];
export function paw(leg, o) {
  const d = duty(o.run), u = frac(o.phase + mix(leg.w, leg.t, o.run));
  let x, y = 0, curl = 0;
  if (u < d) x = STEP / 2 - (u / d) * STEP;
  else {
    const s = (u - d) / (1 - d);
    x = -STEP / 2 + ease(s) * STEP;
    y = -Math.sin(s * Math.PI) * mix(5, 8, o.run);
    curl = Math.sin(Math.min(1, s * 1.4) * Math.PI);
  }
  return { x: x * o.gait, y: y * o.gait, curl: curl * o.gait };
}

// Two fixed bones from a toward b. Returns the joint and where the end really lands.
export function bend(a, b, l1, l2, dir) {
  let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  const r = clamp(d, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.3);
  dx *= r / d;
  dy *= r / d;
  const t = Math.atan2(dy, dx) + dir * Math.acos(clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1));
  return [[a[0] + Math.cos(t) * l1, a[1] + Math.sin(t) * l1], [a[0] + dx, a[1] + dy]];
}
export const BONES = { hind: [12.5, 13], fore: [13, 13] };
export function solveLeg(leg, f, at) {
  const s = leg.far ? 3 : 0, hip = at(leg.hind ? -17 + s : 14 + s, leg.hind ? -27 : -27);
  const foot = [(leg.hind ? -18.5 : 14.5) + s + f.x, -2 + f.y - (leg.far ? 1 : 0)];
  const off = leg.hind ? [-4.2 - f.curl * 2.5, -8.2 - f.curl] : [-0.6 - f.curl * 4, -5 + f.curl];
  const [l1, l2] = leg.hind ? BONES.hind : BONES.fore;
  const [mid, low] = bend(hip, [foot[0] + off[0], foot[1] + off[1]], l1, l2, leg.hind ? -1 : 1);
  return { leg, hip, mid, low, foot: [low[0] - off[0], low[1] - off[1]], curl: f.curl };
}

// ── Drawing helpers ──────────────────────────────────────────────────
// The outline of two circles joined by their tangents: a limb that tapers.
function hull(c, a, ra, b, rb, g) {
  ra += g;
  rb += g;
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
  if (d <= Math.abs(ra - rb) + 0.01) {
    const big = ra > rb ? [a, ra] : [b, rb];
    c.moveTo(big[0][0] + big[1], big[0][1]);
    c.arc(...big[0], big[1], 0, TAU);
    return;
  }
  const t = Math.atan2(dy, dx), k = Math.acos((ra - rb) / d);
  c.moveTo(a[0] + Math.cos(t + k) * ra, a[1] + Math.sin(t + k) * ra);
  c.arc(...a, ra, t + k, t - k + TAU);
  c.lineTo(b[0] + Math.cos(t - k) * rb, b[1] + Math.sin(t - k) * rb);
  c.arc(...b, rb, t - k, t + k);
  c.closePath();
}
const fill = (c, color, draw) => {
  c.fillStyle = color;
  c.beginPath();
  draw();
  c.fill();
};
const dot = (c, x, y, rx, ry, color, rot = 0) => fill(c, color, () => c.ellipse(x, y, rx, ry, rot, 0, TAU));
const G = 1.5; // outline thickness

function tail(c, pts, pass, coat) {
  fill(c, pass ? coat : INK, () => {
    for (let i = 0; i < pts.length - 1; i++) {
      const r = (k) => mix(2.9, 1.5, k / (pts.length - 1));
      hull(c, pts[i], r(i), pts[i + 1], r(i + 1), pass ? 0 : G);
    }
  });
}
function chain(from, angle, n, len, bendEach) {
  const pts = [from];
  let a = angle;
  for (let i = 0; i < n; i++) {
    a += bendEach(i / n);
    pts.push([pts[i][0] + Math.cos(a) * len, pts[i][1] + Math.sin(a) * len]);
  }
  return pts;
}

// ── From the side ────────────────────────────────────────────────────
function side(c, o) {
  const coat = o.night ? "#e6ebf6" : "#fff", shade = o.night ? "#b3bed6" : "#d3dbee";
  const beat = o.phase * TAU * 2, breathe = Math.sin(o.time * 2.2) * 0.3 * (1 - o.gait);
  const bob = -Math.cos(beat) * mix(0.6, 1.5, o.run) * o.gait + o.sniff * 1.5;
  const pitch = Math.sin(beat + 0.6) * 0.014 * o.gait + o.sniff * 0.06;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const at = (x, y) => [x * cp - (y + 30) * sp, -30 + x * sp + (y + 30) * cp + bob];
  dot(c, 1, 0.4, 29, 3, o.night ? "rgba(0,0,0,.34)" : "rgba(16,35,26,.15)");

  const legs = LEGS.map((l) => solveLeg(l, paw(l, o), at));
  const leg = (l, pass, color) =>
    fill(c, pass ? color : INK, () => {
      const g = pass ? 0 : G, [r0, r1, r2, r3] = l.leg.hind ? [7.6, 4.2, 2.6, 2.5] : [5.2, 3.5, 2.6, 2.5];
      hull(c, l.hip, r0, l.mid, r1, g);
      hull(c, l.mid, r1, l.low, r2, g);
      hull(c, l.low, r2, l.foot, r3, g);
      hull(c, l.foot, r3, [l.foot[0] + 3.6 - l.curl * 1.6, l.foot[1] + 0.2 + l.curl * 2], 2.2, g);
    });
  for (const pass of [0, 1]) legs.filter((l) => l.leg.far).forEach((l) => leg(l, pass, shade));

  const wag = mix(0.05, 0.1, Math.max(o.happy, o.sniff)), speed = mix(4.5, 11, Math.max(o.happy, o.sniff));
  const tl = chain(at(-23, -35), -2.5 + o.sniff * 0.2, 9, 2.7, (k) => 0.15 + Math.sin(o.time * speed - k * 3) * wag);

  const nod = Math.sin(beat + 0.9) * 0.035 * o.gait;
  const na = mix(-0.98, 0.8, o.sniff) + nod - o.happy * 0.06, nb = at(17, -36), reach = mix(19, 22, o.sniff);
  const hx = nb[0] + Math.cos(na) * reach, hy = nb[1] + Math.sin(na) * reach;
  const ha = mix(0.08, 0.46, o.sniff) + nod * 0.7 - o.happy * 0.14 + (o.sniff > 0.5 ? Math.sin(o.time * 15) * 0.035 : 0);
  const ch = Math.cos(ha), sh = Math.sin(ha), head = (x, y) => [hx + x * ch - y * sh, hy + x * sh + y * ch];
  const trunk = (g) => {
    hull(c, at(-16, -33.5), 8.8, at(-3, -35 - breathe), 7.6, g);
    hull(c, at(-3, -35 - breathe), 7.6, at(13, -31.5), 10.8, g);
    hull(c, at(13, -31.5), 10.8, at(17, -33), 8.5, g);
  };
  for (const pass of [0, 1]) {
    const g = pass ? 0 : G, col = pass ? coat : INK;
    tail(c, tl, pass, coat);
    fill(c, col, () => trunk(g));
    fill(c, col, () => hull(c, nb, 8, [hx, hy], 6.4, g));
    legs.filter((l) => !l.leg.far).forEach((l) => leg(l, pass, coat));
    fill(c, col, () => {
      hull(c, head(-0.5, -1.2), 9.2, head(2.5, -0.4), 8.4, g); // skull
      hull(c, head(4.5, 1.8), 6.2, head(13.6, 3.2), 3.7, g); // muzzle
    });
  }
  // saddle patch, kept inside the coat
  c.save();
  c.beginPath();
  trunk(-0.1);
  c.clip();
  dot(c, ...at(-7, -43.5), 10.5, 7, RED, 0.05);
  c.restore();
  // near thigh and shoulder
  c.strokeStyle = INK;
  c.lineWidth = 1.1;
  c.lineCap = "round";
  c.beginPath();
  c.arc(...at(-17, -28.5), 7.4, -0.5, 0.45);
  c.stroke();

  // collar
  const cx = mix(nb[0], hx, 0.5), cy = mix(nb[1], hy, 0.5), nx = -Math.sin(na), ny = Math.cos(na);
  c.strokeStyle = BLUE;
  c.lineWidth = 3.2;
  c.beginPath();
  c.moveTo(cx - nx * 6, cy - ny * 6);
  c.quadraticCurveTo(cx + Math.cos(na) * -1.6, cy + Math.sin(na) * -1.6, cx + nx * 6.4, cy + ny * 6.4);
  c.stroke();
  dot(c, cx + nx * 8.4, cy + ny * 8.4 + 0.4, 2, 2, TAG);

  c.save();
  c.translate(hx, hy);
  c.rotate(ha);
  // the patch covers this side of the face, as in the logo
  c.save();
  c.beginPath();
  hull(c, [-0.5, -1.2], 9.2, [2.5, -0.4], 8.4, -0.1);
  c.clip();
  dot(c, 5.4, -3.4, 5.2, 4.8, RED, 0.25);
  c.restore();
  const shut = o.time % 4.3 < 0.12;
  if (shut) {
    c.strokeStyle = INK;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(3.9, -2.8);
    c.lineTo(6.9, -2.6);
    c.stroke();
  } else {
    dot(c, 5.4, -2.9, 1.6, 1.9, INK);
    dot(c, 6, -3.6, 0.55, 0.55, "#fff");
  }
  if (o.happy > 0.1) dot(c, 10.8, 7.2 + o.happy, 1.8, 2.6 * o.happy, RED, 0.15);
  dot(c, 16.4, 1.5, 2.5, 2.1, INK, 0.12);
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(15.2, 4.4);
  c.quadraticCurveTo(12, 6.6, 7.6, 5 - o.happy * 0.8);
  c.stroke();
  // ear, a beat behind the step
  c.translate(-2.4, -7.8);
  c.rotate(0.2 - ha * 0.7 + Math.sin(beat - 0.8) * mix(0.06, 0.17, o.run) * o.gait);
  c.fillStyle = BLUE;
  c.strokeStyle = INK;
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(-3, -1.2);
  c.bezierCurveTo(-8.6, 2.6, -8.8, 12, -5.4, 14.6);
  c.bezierCurveTo(-1.2, 16.4, 3.4, 9, 3.2, 2.4);
  c.bezierCurveTo(3.2, -1, 0, -2.6, -3, -1.2);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

// ── From the front: sitting, or standing mid-turn ────────────────────
// The head is the logo itself, parsed once.
let face = null;
const logoHead = () =>
  (face ||= [...dog().matchAll(/<(path|ellipse|circle)\s([^>]*?)\/>/g)].map(([, tag, at]) => {
    const get = (k, d) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(at)?.[1] ?? d;
    const p = tag === "path" ? new Path2D(get("d")) : new Path2D();
    const r = tag === "circle" ? [get("r"), get("r")] : [get("rx"), get("ry")];
    if (tag !== "path") p.ellipse(+get("cx"), +get("cy"), +r[0], +r[1], 0, 0, TAU);
    const f = get("fill", INK);
    return { p, fill: f === "none" ? null : f, stroke: get("stroke"), a: +get("opacity", 1), w: +get("stroke-width", 2), eye: at.includes("spot-eye") };
  }));
function front(c, o) {
  const coat = o.night ? "#e6ebf6" : "#fff", shade = o.night ? "#b3bed6" : "#d3dbee", s = o.sit;
  const breathe = Math.sin(o.time * 2.2) * 0.35, drop = s * 4;
  dot(c, 0, 0.4, mix(14, 20, s), 3, o.night ? "rgba(0,0,0,.34)" : "rgba(16,35,26,.15)");
  const wag = Math.sin(o.time * mix(5, 11, o.happy)) * mix(0.35, 0.6, o.happy) * s;
  const tl = chain([mix(0, 9, s), -14 + drop], -0.85 + wag * 0.5, 8, 2.5, () => -0.05 + wag * 0.06);
  for (const pass of [0, 1]) {
    const g = pass ? 0 : G;
    if (s > 0.3) tail(c, tl, pass, coat);
    // back legs: folded at the sides when sitting, tucked behind when standing
    for (const k of [-1, 1])
      fill(c, pass ? (s > 0.5 ? coat : shade) : INK, () => {
        hull(c, [k * mix(6, 10, s), mix(-18, -9, s)], mix(5, 7.6, s), [k * mix(7.5, 12.5, s), -3], mix(2.6, 3.4, s), g);
        hull(c, [k * mix(7.5, 12.5, s), -2.6], 2.6, [k * mix(8, 15, s), -2.4], 2.3, g);
      });
  }
  for (const pass of [0, 1]) {
    const g = pass ? 0 : G, col = pass ? coat : INK;
    fill(c, col, () => hull(c, [0, -34 + drop], 9, [0, -22 + drop - breathe], mix(10, 11.5, s), g));
    for (const k of [-1, 1])
      fill(c, col, () => {
        hull(c, [k * 5.4, -24 + drop], 4.6, [k * 5, -3], 2.8, g);
        hull(c, [k * 4.8, -2.7], 2.7, [k * 5.8, -2.4], 2.5, g);
      });
    fill(c, col, () => hull(c, [0, -34 + drop], 8.2, [0, -24 + drop], 8.6, pass ? -0.4 : -2));
  }
  c.strokeStyle = BLUE;
  c.lineWidth = 3.2;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-8, -37 + drop);
  c.quadraticCurveTo(0, -32.5 + drop, 8, -37 + drop);
  c.stroke();
  dot(c, 0, -32 + drop, 2, 2, TAG);
  c.save();
  c.translate(0, -50 + drop - breathe * 0.6);
  c.rotate(Math.sin(o.time * 0.9) * 0.05 * s);
  c.scale(0.56, 0.56);
  c.translate(-36.5, -37);
  c.lineCap = c.lineJoin = "round";
  const shut = o.time % 4.3 < 0.12;
  for (const k of logoHead()) {
    c.globalAlpha = k.a;
    if (k.eye && shut) {
      c.globalAlpha = 1;
      continue;
    }
    if (k.fill) (c.fillStyle = o.night && k.fill === "#FFFFFF" ? coat : k.fill), c.fill(k.p);
    if (k.stroke) (c.strokeStyle = k.stroke), (c.lineWidth = k.w * 1.15), c.stroke(k.p);
    c.globalAlpha = 1;
  }
  c.restore();
}

export function drawSpot(c, opt) {
  const o = { phase: 0, gait: 0, run: 0, sniff: 0, happy: 0, time: 0, night: false, view: "side", dir: 1, sit: 0, ...opt };
  c.save();
  if (o.view === "front") front(c, o);
  else {
    if (o.dir < 0) c.scale(-1, 1); // a mirror, never a squash
    side(c, o);
  }
  c.restore();
}

// ── Body: the one place that decides how Spot moves ──────────────────
// Ask for a velocity; Spot brakes before turning, finishes every turn, and eases into each gait.
export function body({ x = 0, scale = 1.2, dir = 1 } = {}) {
  const b = { x, v: 0, dir, phase: 0, gait: 0, run: 0, sniff: 0, happy: 0, sit: 0, view: "side", turn: null, scale };
  const to = (k, v, rate, dt) => (b[k] += (v - b[k]) * (1 - Math.exp(-rate * dt)));
  b.step = (dt, want = 0, { sniff = 0, sit = false, happy = 0 } = {}) => {
    if (b.turn != null) {
      b.v = 0;
      b.turn += dt / 0.24;
      if (b.turn >= 1) (b.turn = null), (b.dir = -b.dir);
    } else if (want && Math.sign(want) !== b.dir) {
      to("v", 0, 16, dt);
      if (Math.abs(b.v) < 12 && b.sit < 0.05) (b.v = 0), (b.turn = 0);
    } else {
      to("v", b.sit > 0.05 ? 0 : want, want ? 5 : 11, dt);
      if (!want && Math.abs(b.v) < 2) b.v = 0;
    }
    const dx = b.v * dt, sp = Math.abs(b.v) / scale;
    b.x += dx;
    b.run = clamp(b.run + clamp(clamp((sp - 60) / 60, 0, 1) - b.run, -dt * 2.2, dt * 2.2), 0, 1);
    b.phase += Math.abs(dx) / (stride(b.run) * scale);
    to("gait", clamp(sp / 16, 0, 1), 11, dt);
    to("sniff", sp < 4 && !sit ? sniff : 0, 6, dt);
    to("happy", happy, 6, dt);
    const down = sit && !want && b.v === 0 && b.turn == null;
    b.sit = clamp(b.sit + (down ? dt : -dt) / 0.2, 0, 1);
    b.view = b.sit > 0.02 || (b.turn != null && b.turn > 0.2 && b.turn < 0.8) ? "front" : "side";
    return b;
  };
  b.draw = (c, time, night) => {
    c.save();
    c.scale(scale, scale);
    // a small hop carries the turn
    if (b.turn != null) c.translate(0, -Math.sin(b.turn * Math.PI) * 3);
    drawSpot(c, { ...b, sit: ease(b.sit), time, night });
    c.restore();
  };
  return b;
}

// Spot out for a walk: strolls, sniffs, sits down facing you, and turns back at the edges.
export function stroller({ x = 140, scale = 1.2, speed = 34 } = {}) {
  const b = body({ x, scale });
  let state = "walk", timer = 4 + Math.random() * 4, heading = 1;
  b.tick = (dt, min, max, near) => {
    timer -= dt;
    if (near) (state = "sit"), (timer = Math.max(timer, 1.2));
    else if (timer <= 0) {
      const r = Math.random();
      if (state !== "walk") (state = "walk"), (timer = 6 + Math.random() * 7), r < 0.25 && (heading = -heading);
      else if (r < 0.6) (state = "sniff"), (timer = 2 + Math.random() * 2);
      else (state = "sit"), (timer = 3 + Math.random() * 3);
    }
    if (b.x > max) heading = -1;
    if (b.x < min) heading = 1;
    b.step(dt, state === "walk" ? heading * speed * scale : 0, { sniff: state === "sniff" ? 1 : 0, sit: state === "sit", happy: near ? 1 : 0 });
  };
  return b;
}

// Run a canvas only while it can be seen. draw(ctx, w, h, dt, time, still) gets CSS pixels.
export function liveCanvas(cv, draw) {
  const c = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let on = false, last = 0, id = 0;
  const frame = (t) => {
    const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(2, devicePixelRatio || 1);
    if (w && h) {
      if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) (cv.width = Math.round(w * r)), (cv.height = Math.round(h * r));
      c.setTransform(r, 0, 0, r, 0, 0);
      c.clearRect(0, 0, w, h);
      draw(c, w, h, last ? Math.min(0.05, (t - last) / 1000) : 0, t / 1000, still.matches);
    }
    last = t;
    id = on && !still.matches ? requestAnimationFrame(frame) : 0;
  };
  const redraw = () => on && !id && (id = requestAnimationFrame(frame));
  new IntersectionObserver(([e]) => ((on = e.isIntersecting), (last = 0), redraw())).observe(cv);
  new ResizeObserver(redraw).observe(cv);
  still.addEventListener("change", redraw);
  return { redraw };
}
