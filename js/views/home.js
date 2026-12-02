// Front page (#/home): what DumpSpot does, with a demo you can use.
// The demo runs entirely in the page. It never touches the database.
import { $, $$, esc, fmtN } from "../lib/util.js";
import { S, on } from "../core/state.js";
import { CATS, citiesFromData } from "../data/derive.js";
import { encodeDigipin, formatDigipin } from "../lib/geo.js";
import { ICONS } from "../ui/icons.js";
import { registerView, currentView } from "../ui/shell.js";

const PLUS = `<svg class="i-plus" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// ── The drawn neighbourhood ──────────────────────────────────────────
const U = 46, OX = 690, OY = 18;
const iso = (x, y, z = 0) => [OX + (x - y) * U, OY + (x + y) * U * 0.5 - z];
const poly = (pts, fill, extra = "") => `<polygon points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="${fill}" ${extra}/>`;
const rnd = (a, b) => ((Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1 + 1) % 1;
const tree = ([x, y], k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-2" y="-12" width="4" height="13" fill="#8a7a66"/><circle cy="-22" r="13" fill="#3fb565"/><circle cx="-4" cy="-26" r="7" fill="#6bcf88"/></g>`;

function neighbourhood() {
  let out = "";
  const isRoad = (n) => ((n % 4) + 4) % 4 === 3;
  for (let s = -22; s <= 46; s++)
    for (let x = -12; x <= 24; x++) {
      const y = s - x;
      if (y < -12 || y > 24) continue;
      const [cx, cy] = iso(x, y);
      if (cx < -90 || cx > 1210 || cy < -130 || cy > 760 || isRoad(x) || isRoad(y)) continue;
      const bx = Math.floor((x + 1) / 4), by = Math.floor((y + 1) / 4);
      const sq = (z, p) => [iso(x + p, y + p, z), iso(x + 1 - p, y + p, z), iso(x + 1 - p, y + 1 - p, z), iso(x + p, y + 1 - p, z)];
      if (rnd(bx, by) < 0.24) {
        out += poly(sq(0, 0), "#cdeed5");
        if (rnd(x, y) > 0.45) out += tree(iso(x + 0.5, y + 0.5), 0.8);
        continue;
      }
      const h = 12 + Math.floor(rnd(x + 5, y) * 5) * 13, p = 0.09;
      const [a, b, c, d] = sq(h, p), g = sq(0, p);
      out += poly([d, c, g[2], g[3]], h > 50 ? "#a9bbf2" : "#c9d5f7") + poly([c, b, g[1], g[2]], h > 50 ? "#8ba2ea" : "#b3c3f3") + poly([a, b, c, d], h > 50 ? "#e3e9fd" : "#ffffff");
    }
  return out;
}

const PHOTO = `<svg viewBox="0 0 320 220" aria-hidden="true">
  <rect width="320" height="220" fill="#dbe7fb"/><rect y="20" width="320" height="112" fill="#b9c8ee"/>
  <path d="M0 48h320M0 76h320M0 104h320M40 20v28M120 20v28M200 20v28M280 20v28M80 48v28M160 48v28M240 48v28M40 76v28M120 76v28M200 76v28M280 76v28M80 104v28M160 104v28M240 104v28" stroke="#a5b7e6" stroke-width="2"/>
  <rect y="132" width="320" height="88" fill="#e9edf6"/><rect y="132" width="320" height="9" fill="#cbd5ea"/>
  <ellipse cx="166" cy="186" rx="118" ry="15" fill="#10231a" opacity=".12"/>
  <path d="M60 184c-8-40 8-66 32-70l-4-14 12 5 10-6 0 15c28 8 40 36 30 70z" fill="#26382f"/><path d="M78 168c-2-22 6-38 18-42" fill="none" stroke="#4c6257" stroke-width="4" stroke-linecap="round"/>
  <path d="M128 186c-6-32 10-50 30-52l-3-12 11 4 9-5v13c24 6 34 28 26 52z" fill="#2448d8"/><path d="M146 172c0-16 5-26 14-30" fill="none" stroke="#7d93f0" stroke-width="4" stroke-linecap="round"/>
  <path d="M206 188l6-44 50 2 6 42z" fill="#c9a878"/><path d="M206 146l-12-14 22 4zM262 147l14-12-22 2z" fill="#b08e5e"/>
  <g transform="rotate(68 112 190)"><rect x="104" y="176" width="14" height="34" rx="5" fill="#7fc6ef"/><rect x="107" y="168" width="8" height="9" fill="#2448d8"/></g>
  <circle cx="232" cy="196" r="7" fill="#e5c14a"/><path d="M180 196l20 4-4 8-20-3z" fill="#fff"/><path d="M44 196l18-5 6 10-18 5z" fill="#f2f5fc"/>
</svg>`;

// ── Demo ─────────────────────────────────────────────────────────────
const STEPS = [
  { t: "Photo", q: "Take a photo", h: "Of the trash. Not of people.", b: "Take photo" },
  { t: "Place", q: "Drop a pin", h: "Tap the map where you saw it.", b: "Next" },
  { t: "Kind", q: "What is it?", h: "Pick one or more.", b: "Send report" },
  { t: "Done", q: "It's on the map", h: "Anyone can see it now.", b: "Play again" },
];
const HOMEPIN = [760, 330];
const D = { i: 0, shot: false, pin: null, cats: new Set(), auto: true, timer: 0, seen: false };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// The drawing stands in for a real neighbourhood, so the DigiPin shown is a real code.
const codeAt = ([x, y]) => formatDigipin(encodeDigipin(12.9719 - (y - 300) * 0.00001, 77.6412 + (x - 560) * 0.00001));

function paintDemo() {
  const st = STEPS[D.i];
  $$("#dm-tabs button").forEach((b, i) => {
    b.classList.toggle("on", i === D.i);
    b.classList.toggle("done", i < D.i);
    b.setAttribute("aria-selected", i === D.i);
    b.tabIndex = i === D.i ? 0 : -1;
  });
  $("#dm").dataset.step = D.i;
  $("#dm").classList.toggle("shot", D.shot);
  $("#dm-q").textContent = st.q;
  $("#dm-h").textContent = st.h;
  $("#dm-play").textContent = D.auto ? "Pause" : "Play";
  $("#dm-next").textContent = D.i === 0 && D.shot ? "Next" : st.b;
  $("#dm-next").disabled = (D.i === 1 && !D.pin) || (D.i === 2 && !D.cats.size);
  $("#dm-real").hidden = D.i !== 3;
  const body = $("#dm-body");
  if (D.i === 0) body.innerHTML = `<div class="dm-photo">${PHOTO}<span class="dm-focus"></span></div>`;
  if (D.i === 1) body.innerHTML = `<dl class="dm-facts"><div><dt>DigiPin</dt><dd>${D.pin ? codeAt(D.pin) : "Waiting for a pin"}</dd></div></dl>`;
  if (D.i === 2) {
    body.innerHTML = `<div class="dm-kinds">${CATS.slice(0, 6).map((c) => `<button type="button" data-k="${esc(c.key)}" aria-pressed="${D.cats.has(c.key)}">${ICONS[c.icon]}${esc(c.label)}</button>`).join("")}</div>`;
    $$("[data-k]", body).forEach((b) =>
      b.addEventListener("click", () => {
        const k = b.dataset.k;
        D.cats.has(k) ? D.cats.delete(k) : D.cats.add(k);
        paintDemo();
        $(`#dm-body [data-k="${k}"]`)?.focus({ preventScroll: true });
      }),
    );
  }
  if (D.i === 3)
    body.innerHTML = `<div class="dm-card"><div class="dm-thumb">${PHOTO}</div><div><b>${[...D.cats].map((k) => esc(CATS.find((c) => c.key === k).label)).join(", ") || "Trash"}</b><small>${codeAt(D.pin || HOMEPIN)}</small></div></div><p class="dm-tree">${ICONS.tree}<span>1 report = 1 tree</span></p>`;
  const pin = $("#dm-pin");
  pin.style.display = D.pin && D.i > 0 ? "" : "none";
  if (D.pin) pin.setAttribute("transform", `translate(${D.pin[0]} ${D.pin[1]})`);
}

function goStep(i) {
  D.i = i;
  // jumping ahead fills in what was skipped, so every step makes sense on its own
  if (i > 0) D.shot = true;
  if (i > 1 && !D.pin) D.pin = HOMEPIN;
  if (i > 2 && !D.cats.size) D.cats.add(CATS[0].key);
  paintDemo();
}
function reset() {
  D.shot = false;
  D.pin = null;
  D.cats.clear();
  goStep(0);
}
function next() {
  if (D.i === 0 && !D.shot) return (D.shot = true), paintDemo();
  D.i === 3 ? reset() : goStep(D.i + 1);
}
function tick() {
  if (D.i === 3) return setAuto(false); // plays once, then rests
  if (D.i === 1 && !D.pin) return (D.pin = HOMEPIN), paintDemo();
  if (D.i === 2 && !D.cats.size) return D.cats.add(CATS[0].key), paintDemo();
  next();
}
function schedule() {
  clearTimeout(D.timer);
  if (!D.auto || !D.seen || currentView() !== "home" || document.hidden) return;
  D.timer = setTimeout(() => (tick(), schedule()), D.i === 3 ? 4200 : 1700);
}
function setAuto(v) {
  D.auto = v;
  $("#dm-play").textContent = v ? "Pause" : "Play";
  schedule();
}

function bindDemo() {
  const dm = $("#dm");
  // the visitor's hands win: any touch, focus-driven key or click stops the autoplay
  const stop = (e) => !e.target.closest("#dm-play") && D.auto && setAuto(false);
  dm.addEventListener("pointerdown", stop);
  dm.addEventListener("keydown", (e) => e.key !== "Tab" && stop(e));
  $("#dm-play").addEventListener("click", () => (!D.auto && D.i === 3 && reset(), setAuto(!D.auto)));
  $("#dm-next").addEventListener("click", next);
  const tabs = $$("#dm-tabs button");
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => goStep(i));
    b.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      const j = (i + d + tabs.length) % tabs.length;
      goStep(j);
      tabs[j].focus();
    });
  });
  const svg = $("#dm-map");
  svg.addEventListener("click", (e) => {
    if (D.i !== 1) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    D.pin = [Math.round(p.x), Math.round(p.y)];
    paintDemo();
  });
  new IntersectionObserver(([e]) => ((D.seen = e.isIntersecting), schedule()), { threshold: 0.35 }).observe(dm);
  document.addEventListener("visibilitychange", schedule);
}

// ── Live data ────────────────────────────────────────────────────────
function paintLive() {
  const n = S.all.length, nc = citiesFromData(S.all).length;
  $("#hm-count").innerHTML = S.offline
    ? `Reports are <b class="off-word">offline</b> right now.`
    : n ? `<b>${fmtN(n)}</b> ${n === 1 ? "report" : "reports"} in <b>${fmtN(nc)}</b> ${nc === 1 ? "city" : "cities"} so far` : "";
}

export function initHome() {
  $("#v-home").innerHTML = `<div class="home">
    <section class="hm-hero">
      <h1>See trash?<br>Put it on the map.</h1>
      <p>Take a photo, drop a pin, and everyone can see the spot.</p>
      <div class="hm-cta"><a class="sign sign-report" href="#/report">${PLUS}Report a spot</a><a class="hm-btn" href="#/map">See the reports</a></div>
      <p class="hm-count" id="hm-count"></p>
    </section>

    <section class="hm-demo" aria-labelledby="dm-label">
      <div class="dm" id="dm" data-step="0">
        <div class="dm-top">
          <div class="dm-tabs" id="dm-tabs" role="tablist" aria-label="Demo steps">${STEPS.map((s, i) => `<button type="button" role="tab" aria-controls="dm-panel"><i>${i + 1}</i>${s.t}</button>`).join("")}</div>
          <button type="button" class="dm-play" id="dm-play">Pause</button>
        </div>
        <svg class="dm-map" id="dm-map" viewBox="0 0 1120 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="1120" height="560" fill="#eef2fb"/>${neighbourhood()}
          <g class="dm-others">${[[540, 150], [920, 210], [610, 450], [1010, 420]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#2448d8" stroke="#fff" stroke-width="3"/>`).join("")}</g>
          <g class="dm-grow" transform="translate(850 420)"><g>${tree([0, 0], 2.4)}</g></g>
          <g id="dm-pin"><g class="dm-drop"><ellipse rx="13" ry="5" fill="#10231a" opacity=".2"/><path d="M0 0C-8-16-20-25-20-40a20 20 0 1 1 40 0C20-25 8-16 0 0z" fill="#2448d8" stroke="#fff" stroke-width="3"/><circle cy="-40" r="7" fill="#fff"/></g></g>
        </svg>
        <div class="dm-panel" id="dm-panel" role="tabpanel">
          <h2 id="dm-q"></h2><p id="dm-h"></p>
          <div class="dm-body" id="dm-body"></div>
          <div class="dm-act"><button type="button" class="dm-next" id="dm-next"></button><a class="hm-link" id="dm-real" href="#/report" hidden>Report a real one</a></div>
        </div>
      </div>
      <p class="dm-note" id="dm-label">Try it. This is a demo.</p>
    </section>

    <section class="hm-sec hm-qa">
      <h2>Questions</h2>
      <div>
        <details><summary>Do I need an account?</summary><p>No. Pick a username and use the same one each time. Your reports and points add up under it.</p></details>
        <details><summary>Does DumpSpot clean it up?</summary><p>No. It puts the spot on a public map with a photo and a location, so anyone can see it and share it.</p></details>
        <details><summary>What's public?</summary><p>Your photo, the location, your username and anything you write. Please keep people out of the photo.</p></details>
        <details><summary>Where do the trees go?</summary><p>Wherever there's space to plant them. Planting hasn't started yet.</p></details>
      </div>
    </section>
  </div>`;
  bindDemo();
  // the header's report button waits until the big one has scrolled away
  document.body.classList.add("hero-on");
  new IntersectionObserver(([e]) => currentView() === "home" && document.body.classList.toggle("hero-on", e.isIntersecting), { rootMargin: "-64px 0px 0px" }).observe($(".hm-cta"));
  if (calm()) D.auto = false;
  reset();
  paintLive();
  on("data", paintLive);
  registerView("home", { enter: schedule, leave: () => clearTimeout(D.timer) });
}
