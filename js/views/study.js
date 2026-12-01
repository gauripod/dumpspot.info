// A session of the study: 12 real reports, one map task, three questions. Kept to choices, so the
// answers can be public. Nothing is saved until the person presses Send at the end.
import { $, $$, esc, store } from "../lib/util.js";
import { S } from "../core/state.js";
import { catMeta, sevRank } from "../data/derive.js";
import { mapStyle } from "./mapstyle.js";
import { insertStudy, fetchStudy } from "../data/db.js";
import { VERSION, SETS, LEVELS, WHO, STOP, assign, valid, clean } from "../data/studydata.js";

const KEY = "ds.study.v2"; // sessions from this device: { id, data, sent }
export const mine = () => store.get(KEY, []);
export const seenResults = () => store.get("ds.study.seen", false);
export const markSeen = () => store.set("ds.study.seen", true);
export const report = (id) => S.all.find((r) => r.id === id);
export const ready = () => Object.values(SETS).flat().every((id) => report(id)?.photos.length);

// ── Saving ───────────────────────────────────────────────────────────
// A finished session is kept here first, then sent. If sending fails it's tried again next time.
export async function flush() {
  for (const row of mine().filter((x) => !x.sent)) {
    if ((await insertStudy({ id: row.id, v: row.data.v, data: row.data })) !== "ok") return false;
    store.set(KEY, mine().map((x) => (x.id === row.id ? { ...x, sent: true } : x)));
  }
  return true;
}
// Everyone's answers, plus any from this device that haven't been sent yet.
export async function everyone() {
  const got = await fetchStudy();
  const rows = got.rows.filter((r) => valid(r.data)).map((r) => ({ id: r.id, data: clean(r.data) })), have = new Set(rows.map((r) => r.id));
  return { state: got.state, rows: [...rows, ...mine().filter((m) => valid(m.data) && !have.has(m.id))] };
}

// ── The session ──────────────────────────────────────────────────────
let ses = null, map = null, host = null, onEnd = null;
export const running = () => !!ses;
const drop = () => (map?.remove(), (map = null));

export function start(el, done) {
  const a = assign();
  host = el;
  onEnd = done;
  ses = { id: crypto.randomUUID(), t0: performance.now(), i: -1, plan: a.trials, d: { v: VERSION, again: mine().length > 0, seen: seenResults(), g: a.g, screen: innerWidth < 720 ? "phone" : "wide", trials: [] } };
  intro();
}
export function stop() {
  drop();
  ses = null;
  onEnd?.();
}

const STEPS = 12 + 1 + 3;
function frame(n, body, cls = "") {
  drop();
  host.innerHTML = `<div class="sx ${cls}"><div class="sx-bar"><i style="width:${(n / STEPS) * 100}%"></i></div><button type="button" class="sx-stop" id="sx-stop">Stop</button>${body}</div>`;
  $("#sx-stop").addEventListener("click", stop);
  window.__lenis ? window.__lenis.scrollTo(0, { immediate: true }) : scrollTo(0, 0);
  $(".sx h2", host)?.focus({ preventScroll: true });
}
function intro() {
  frame(0, `<div class="sx-one"><h2 tabindex="-1">Before you start</h2>
    <ul class="sx-list"><li>It takes about 4 minutes.</li><li>You'll see real reports of trash, with photos.</li><li>There are no right answers. Say what you'd really do.</li><li>We save what you choose, how long you took, and whether you're on a phone. No name, no email, no location.</li><li>Answers are public, so anyone can study them. Since they have no name, they can't be removed later.</li><li>You can stop at any time. Nothing is saved until you press Send at the end.</li></ul>
    <button type="button" class="sx-go" id="sx-next">I'm 18 or older, start</button></div>`);
  $("#sx-next").addEventListener("click", next);
}
const place = (r) => `${r.specific.split(",")[0].trim()}`;
const kinds = (r) => r.cats.map((c) => catMeta(c).label.toLowerCase()).join(", ");
const scale = (name, q, lo, hi) => `<fieldset class="sx-scale" data-k="${name}"><legend>${q}</legend><div>${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-pressed="false" aria-label="${n} of 5${n === 1 ? ", " + lo : n === 5 ? ", " + hi : ""}">${n}</button>`).join("")}</div><p><span>${lo}</span><span>${hi}</span></p></fieldset>`;

function next() {
  ses.i++;
  if (ses.i < 12) trial(ses.plan[ses.i]);
  else if (ses.i === 12) crew();
  else questions();
}

// One report. The clock starts when there's something to look at, not while it loads.
function trial(t) {
  const r = report(t.r), spot = t.p === "form" ? t.c : "photo";
  const lead = { form: "", dist: { street: "Imagine this is on your street.", walk: "Imagine this is a 10 minute walk from your home.", far: "Imagine this is across the city from you." }, crowd: { 0: "Imagine nobody has reported this yet.", 3: "Imagine 3 people have already reported this.", 20: "Imagine 20 people have already reported this." } }[t.p];
  const show = spot === "photo" ? `<img alt="Reported spot" src="${esc(r.photos[0])}">` : spot === "map" ? `<div id="sx-map"></div>` : `<p class="sx-words">Reported: ${esc(kinds(r))}.</p>`;
  frame(ses.i, `<div class="sx-two"><div class="sx-see ${spot}">${show}${t.p === "form" ? `<p class="sx-place">${esc(place(r))}</p>` : ""}</div>
    <div class="sx-ask">${lead ? `<h2 tabindex="-1">${lead[t.c]}</h2>` : `<h2 tabindex="-1">A reported spot</h2>`}
      ${t.p === "form" ? scale("bad", "How bad is it?", "Not bad", "Very bad") : ""}
      ${scale("act", "How likely are you to report it?", "Not at all", "Definitely")}
      <button type="button" class="sx-go" id="sx-next" disabled>Next</button></div></div>`);
  let t0 = 0;
  const a = {}, need = t.p === "form" ? ["bad", "act"] : ["act"], btns = $$(".sx-scale button", host);
  btns.forEach((b) => (b.disabled = true));
  const shown = (ok) => {
    if (t0 || ses?.plan[ses.i] !== t) return;
    t0 = performance.now();
    a.ok = ok;
    btns.forEach((b) => (b.disabled = false));
  };
  if (spot === "photo") {
    const img = $(".sx-see img", host);
    img.complete && img.naturalWidth ? shown(true) : ((img.onload = () => shown(true)), (img.onerror = () => shown(false)));
  } else if (spot === "map") {
    map = new maplibregl.Map({ container: "sx-map", style: mapStyle(), center: [r.lng, r.lat], zoom: 15, interactive: false, attributionControl: false });
    const el = document.createElement("div");
    el.className = "sx-pin";
    new maplibregl.Marker({ element: el }).setLngLat([r.lng, r.lat]).addTo(map);
    map.once("load", () => shown(true));
  } else shown(true);
  setTimeout(() => shown(false), 9000); // never leave someone stuck on a slow connection; ok marks it
  btns.forEach((b) =>
    b.addEventListener("click", () => {
      const f = b.closest("fieldset");
      $$("button", f).forEach((x) => x.setAttribute("aria-pressed", x === b));
      a[f.dataset.k] = +b.dataset.n;
      a.ms = Math.max(1, Math.round(performance.now() - t0));
      $("#sx-next").disabled = !need.every((k) => a[k]);
    }),
  );
  $("#sx-next").addEventListener("click", () => {
    ses.d.trials.push({ ...t, ...(a.bad ? { bad: a.bad } : {}), act: a.act, ms: a.ms, ok: !!a.ok });
    next();
  });
}

// One crew, six real reports: where would you send it?
function crew() {
  const pts = SETS.crew.map(report), sized = ses.d.g.map === "sized";
  frame(12, `<div class="sx-two wide"><div class="sx-see map"><div id="sx-map"></div></div><div class="sx-ask"><h2 tabindex="-1">You have one cleaning crew.</h2><p>These are real reports in Delhi. Tap the map where you'd send them today.${sized ? " Bigger circles are worse." : ""}</p><p class="sx-picked" id="sx-picked" aria-live="polite">No spot picked yet</p><button type="button" class="sx-go" id="sx-next" disabled>Next</button></div></div>`);
  const xs = pts.map((r) => r.lng), ys = pts.map((r) => r.lat);
  map = new maplibregl.Map({ container: "sx-map", style: mapStyle(), bounds: [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], fitBoundsOptions: { padding: 56 }, maxBounds: [[76.6, 28.1], [77.8, 29.1]], dragRotate: false, pitchWithRotate: false, maxPitch: 0, attributionControl: false });
  if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__smap = map;
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  for (const r of pts) {
    const el = document.createElement("div"), d = sized ? 10 + sevRank(r.sev) * 7 : 18;
    el.className = "sx-dot";
    el.style.cssText = `width:${d}px;height:${d}px`;
    new maplibregl.Marker({ element: el }).setLngLat([r.lng, r.lat]).addTo(map);
  }
  let t0 = 0, pick = null, mark = null;
  const on = () => (t0 ||= performance.now());
  map.once("load", on);
  setTimeout(on, 9000);
  const set = (ll) => {
    on();
    pick = { lat: +ll.lat.toFixed(4), lng: +ll.lng.toFixed(4), ms: Math.max(1, Math.round(performance.now() - t0)) };
    const el = document.createElement("div");
    el.className = "sx-pin";
    mark ||= new maplibregl.Marker({ element: el });
    mark.setLngLat(ll).addTo(map);
    $("#sx-picked").textContent = "Picked. Tap again to move it.";
    $("#sx-next").disabled = false;
  };
  map.on("click", (e) => set(e.lngLat));
  // keyboard: move the map with the arrow keys, Enter picks its centre
  map.getCanvas().addEventListener("keydown", (e) => e.key === "Enter" && set(map.getCenter()));
  $("#sx-next").addEventListener("click", () => ((ses.d.crew = pick), next()));
}

function questions() {
  const n = ses.i - 13;
  const one = (q, list, many) => {
    frame(ses.i, `<div class="sx-one"><h2 tabindex="-1">${q}</h2>${many ? "<p>Pick any.</p>" : ""}<div class="sx-opts">${list.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="false">${l}</button>`).join("")}</div><button type="button" class="sx-go" id="sx-next" disabled>Next</button></div>`);
    let v = [];
    const btns = $$(".sx-opts button", host);
    btns.forEach((b) =>
      b.addEventListener("click", () => {
        const k = b.dataset.k;
        if (!many) v = [k];
        else if (k === "nothing") v = v.includes(k) ? [] : [k];
        else v = v.includes(k) ? v.filter((x) => x !== k) : [...v.filter((x) => x !== "nothing"), k];
        btns.forEach((x) => x.setAttribute("aria-pressed", v.includes(x.dataset.k)));
        $("#sx-next").disabled = !v.length;
      }),
    );
    return (save) => $("#sx-next").addEventListener("click", () => (save(v), next()));
  };
  if (n === 0) one("Have you ever reported trash to anyone?", [["yes", "Yes"], ["no", "No"]])((v) => (ses.d.prior = v[0] === "yes"));
  else if (n === 1) one("Whose job is it first?", WHO)((v) => (ses.d.who = v[0]));
  else if (n === 2) one("What would stop you from reporting?", STOP, true)((v) => (ses.d.stop = v));
  else finish();
}

function finish() {
  ses.d.ms = Math.round(performance.now() - ses.t0);
  frame(STEPS, `<div class="sx-one"><h2 tabindex="-1">That's it. Send your answers?</h2><p>They'll be added to the public results, with no name.</p><div class="sx-end"><button type="button" class="sx-go" id="sx-send">Send my answers</button><button type="button" class="sx-link" id="sx-drop">Throw them away</button></div></div>`);
  $("#sx-drop").addEventListener("click", stop);
  $("#sx-send").addEventListener("click", async (e) => {
    e.target.disabled = true;
    e.target.textContent = "Sending";
    store.set(KEY, [...mine(), { id: ses.id, data: ses.d, sent: false }]);
    await flush();
    stop();
  });
}
