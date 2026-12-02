// Reports: the city's map fills the screen. One panel floats over it with the spots, the kinds,
// the dates and open-data layers. Hovering a row previews it on the map, clicking commits it.
import { $, $$, esc, ago, fmtN, clamp, debounce } from "../lib/util.js";
import { hexBin, padBBox, inCity, encodeDigipin, formatDigipin } from "../lib/geo.js";
import { S, on, setCity, toggleCat, applyFilters, EVERYWHERE } from "../core/state.js";
import { CATS, catMeta, sevRank, sevLabel, SEV_COLORS, normName, citiesFromData } from "../data/derive.js";
import { ICONS, catIcon } from "../ui/icons.js";
import { go, registerView , currentView } from "../ui/shell.js";
import { mountPhotos, renderPhotos } from "./ledger.js";
import { mountTimeline } from "./timeline.js";
import { mapStyle } from "./mapstyle.js";
import { mountLayers, attachLayers, nearestBins } from "./layers.js";
import { thumbs } from "../ui/seg.js";

let map = null, ready = false, is3d = false;
let clusters = [], annos = [], step = "", focus = null;
const CHEV = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const EMPTY = { type: "FeatureCollection", features: [] };
const DIM = "#C9D2DE", HOT = "#2448D8", INK = "#10231A";

export function initMap() {
  $("#v-map").innerHTML = `
  <div class="ex">
        <div class="ex-mode" id="ex-mode" role="group" aria-label="Show reports as"><button type="button" data-mode="map" aria-pressed="true">Map</button><button type="button" data-mode="photos" aria-pressed="false">Photos</button></div>
        <div class="ex-photos" id="ex-photos"></div>
        <div class="fig-map">
          <div id="map" class="map"></div>
          <div class="fig-tools">
            <button class="icon-plate" id="t-3d" title="Tilt into 3D" aria-pressed="false">3D</button>
            <button class="icon-plate" id="t-fit" title="Show the whole city">${ICONS.target}</button>
          </div>
          <button class="fig-full" id="t-full" title="Full screen (F)" aria-pressed="false"><svg class="i-exp" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><svg class="i-col" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Full screen</span></button>
          <div class="fig-coord" id="fig-coord" aria-hidden="true"></div>
          <div class="fig-legend" id="fig-legend"></div>
          <div class="map-tip plate" id="map-tip"></div>
        </div>
    <aside class="ex-panel" id="ex-panel" aria-label="About this city">
      <button class="ex-grab" id="ex-grab" type="button" aria-label="Show or hide details" aria-expanded="true"><i></i></button>
      <header><div class="ex-scope" id="ex-scope" role="group" aria-label="Show"><button type="button" data-all="1">Everywhere</button><button type="button" id="ex-city"></button></div><h1 id="s-h"></h1><p id="s-dek"></p></header>
      <div class="ex-tabs" id="ex-tabs" role="tablist" aria-label="Details">
        ${[["spots", "Spots"], ["kinds", "Kinds"], ["dates", "Dates"], ["layers", "Layers"]].map(([k, t]) => `<button type="button" role="tab" data-step="${k}" aria-controls="ex-body">${t}</button>`).join("")}
      </div>
      <div class="ex-body" id="ex-body" role="tabpanel">
        <section data-step="spots"><ol class="ex-spots" id="ex-spots"></ol><div class="kp-pager" id="ex-pager"></div></section>
        <section data-step="kinds"><div class="bars" id="d-cats"></div></section>
        <section data-step="dates"><div class="tl-wrap" id="timeline"></div></section>
        <section data-step="layers"><div id="layers"></div></section>
      </div>
    </aside>
    <p class="ex-src"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> · OpenFreeMap</p>
  </div>`;

  mountPhotos($("#ex-photos"));
  $$("#ex-mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode, true)));
  addEventListener("hashchange", () => currentView() === "map" && setMode(fromHash()));
  mountTimeline($("#timeline"));
  mountLayers($("#layers"));
  $("#t-3d").addEventListener("click", toggle3d);
  $("#t-fit").addEventListener("click", () => fitCity(true));
  $("#t-full").addEventListener("click", () => setFull(!full));
  document.addEventListener("keydown", (e) => {
    if (currentView() !== "map" || e.target.matches("input, textarea")) return;
    if (e.key === "Escape" && full) setFull(false);
    if (e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey) setFull(!full);
  });
  // Only leave our full mode when the browser's own full screen ends after we really entered it.
  let inFS = false;
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement) inFS = true;
    else if (inFS) (inFS = false), full && setFull(false, true);
  });

  const tabs = $$("#ex-tabs button");
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => (setStep(b.dataset.step), setSheet(true)));
    b.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], open = tabs.filter((t) => !t.hidden);
      if (!d) return;
      const t = open[(open.indexOf(b) + d + open.length) % open.length];
      t.click();
      t.focus();
    });
  });
  $('#ex-scope [data-all]').addEventListener("click", () => S.city.all || setCity(EVERYWHERE));
  $("#ex-city").addEventListener("click", () => import("./city.js").then((m) => m.openCity()));
  // phones: the panel is a sheet that can be put away
  $("#ex-grab").addEventListener("click", () => setSheet(!sheet));
  addEventListener("resize", debounce(() => currentView() === "map" && (pad(), renderSpots(), refit()), 150));

  const refresh = () => {
    pushData();
    renderStory();
    mode === "photos" && renderPhotos();
  };
  on("data", refresh);
  on("filter", refresh);
  on("city", () => {
    spotPage = 0;
    picked = null;
    if (!map) return;
    applyCityFrame();
    // Arriving from the globe: pick up where the globe dive ended (wide, centred on the city) and keep flying in.
    if (S.arriving) map.jumpTo({ center: [S.city.lng, S.city.lat], zoom: 4, pitch: 0, bearing: 0 });
    fitCity(true);
  });

  // The map was opened before a city was picked: start the map once there is one.
  on("city", () => !map && currentView() === "map" && boot());

  registerView("map", {
    enter() {
      if (!map) boot();
      else if (map) setTimeout(() => map.resize(), 30);
      setTimeout(thumbs, 30);
      renderStory();
      if (!step) setStep("spots");
      setMode(fromHash());
      pad();
      requestAnimationFrame(refit); // the window may have changed shape while on another page
    },
  });
}

// ── Map or photos ────────────────────────────────────────────────────
// The same reports, filtered the same way, shown on the map or as photos.
let mode = "map";
const fromHash = () => (location.hash.split("/")[2] === "photos" ? "photos" : "map");
function setMode(m, user) {
  if (user) history.replaceState(null, "", m === "photos" ? "#/map/photos" : "#/map");
  if (m === mode) return;
  mode = m;
  $(".ex").classList.toggle("photos", m === "photos");
  $$("#ex-mode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === m));
  renderStory(); // the photos already show every spot, so the Spots list steps aside
  if (m === "photos") {
    if (step === "spots") setStep("kinds");
    if (full) setFull(false);
    if (phone()) setSheet(false);
    renderPhotos();
  } else {
    if (step !== "spots") setStep("spots");
    if (phone()) setSheet(true);
    if (map) setTimeout(() => (map.resize(), pad()), 30);
  }
}

// ── Story text, written from the data ────────────────────────────────
function topPlaces(rows) {
  const g = new Map();
  for (const r of rows) {
    const k = normName(r.specific);
    if (!g.has(k)) g.set(k, { name: r.specific, items: [] });
    g.get(k).items.push(r);
  }
  return [...g.values()].sort((a, b) => b.items.length - a.items.length);
}

function renderStory() {
  const c = S.city;
  if (!c) return;
  const all = S.inCity, n = all.length;
  if (S.offline) {
    $("#s-h").innerHTML = `Reports are <b class="off-word">offline</b>`;
    $("#s-dek").textContent = "Bins, air and rain still work.";
  } else if (!n) {
    $("#s-h").textContent = "No reports yet";
    $("#s-dek").innerHTML = `Be the first around ${esc(c.name)}. <a href="#/report">Report a spot</a>`;
  } else {
    const top = CATS.map((k) => [k.label, all.filter((r) => r.cats.includes(k.key)).length]).sort((a, b) => b[1] - a[1])[0];
    $("#s-h").textContent = `${fmtN(n)} ${n === 1 ? "report" : "reports"}`;
    $("#s-dek").textContent = `${c.all ? "" : `Around ${c.name}. `}${top[1] ? `Mostly ${top[0].toLowerCase()}. ` : ""}Last one ${ago(all[0].ts)}.`;
  }
  $('#ex-scope [data-all]').setAttribute("aria-pressed", !!c.all);
  $("#ex-city").setAttribute("aria-pressed", !c.all);
  $("#ex-city").textContent = c.all ? "Pick a city" : c.name;
  // layers only make sense up close
  $$("#ex-tabs button").forEach((b) => (b.hidden = b.dataset.step === "layers" ? !!c.all || mode === "photos" : b.dataset.step === "spots" ? !n || mode === "photos" : !n));
  if (c.all && step === "layers") setStep("spots");
  // an empty city only has layers to show; go back to the spots when there are some
  if (!n && !c.all) (forced ||= step !== "layers"), setStep("layers");
  else if (forced) (forced = false), setStep("spots");
  $("#fig-legend").hidden = !n;
  legendFor(focus);
  if (n) renderBars(), renderSpots();
}

// Spots: every place with a report, most reported first. As many as fit, then pages.
let spotPage = 0, picked = null;
function renderSpots() {
  const host = $("#ex-spots"), sec = host.parentElement;
  if (step !== "spots" || !sec.clientHeight) return;
  const places = topPlaces(S.filtered);
  $("#ex-panel").style.setProperty("--rows", Math.min(7, places.length)); // sets the panel height, so before measuring
  const per = Math.max(2, Math.floor((sec.clientHeight - 42) / 66));
  const pages = Math.max(1, Math.ceil(places.length / per));
  spotPage = Math.min(spotPage, pages - 1);
  const from = spotPage * per;
  host.innerHTML = places.length
    ? places.slice(from, from + per).map((p, i) => {
        const r = p.items[0], sv = Math.max(...p.items.map((x) => sevRank(x.sev)));
        return `<li class="${picked === r.id ? "on" : ""}"><button type="button" data-i="${from + i}">
          <span class="ex-ph">${catIcon(r.cats[0] || "Mixed / general")}${r.photos[0] ? `<img src="${esc(r.photos[0])}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>
          <span class="ex-t"><b>${esc(p.name)}</b><small><i style="background:${SEV_COLORS[sv]}"></i>${p.items.length > 1 ? `${p.items.length} reports · ` : ""}${ago(r.ts)}</small></span></button>
          <a href="#/r/${encodeURIComponent(r.id)}" aria-label="Open ${esc(p.name)}">${ICONS.arrow}</a></li>`;
      }).join("")
    : `<li class="muted">Nothing matches this filter.</li>`;
  $("#ex-pager").innerHTML = pages > 1
    ? `<button type="button" data-d="-1" aria-label="Previous" ${spotPage ? "" : "disabled"}>${CHEV}</button><span>${from + 1} to ${Math.min(places.length, from + per)} of ${places.length}</span><button type="button" data-d="1" aria-label="Next" ${spotPage < pages - 1 ? "" : "disabled"}>${CHEV}</button>`
    : "";
  $$("#ex-pager button").forEach((b) => b.addEventListener("click", () => ((spotPage += +b.dataset.d), renderSpots())));
  $$("button", host).forEach((b) => {
    const r = places[+b.dataset.i].items[0];
    b.addEventListener("mouseenter", () => highlight(r.id));
    b.addEventListener("mouseleave", () => highlight(picked));
    b.addEventListener("click", () => {
      picked = r.id;
      $$("li", host).forEach((li) => li.classList.toggle("on", li.contains(b)));
      flyToReport(r);
    });
  });
}

function renderBars() {
  const base = S.inCity.filter((r) => !S.range || (+new Date(r.ts) >= S.range[0] && +new Date(r.ts) <= S.range[1]));
  const counts = CATS.map((k) => ({ ...k, n: base.filter((r) => r.cats.includes(k.key)).length })).filter((k) => k.n);
  const max = Math.max(1, ...counts.map((k) => k.n));
  $("#d-cats").innerHTML =
    counts
      .sort((a, b) => b.n - a.n)
      .map(
        (k) => `<button class="bar-row ${S.cats.has(k.key) ? "on" : ""} ${S.cats.size && !S.cats.has(k.key) ? "dim" : ""}" data-k="${esc(k.key)}" aria-pressed="${S.cats.has(k.key)}">
        <span class="bar-l">${esc(k.label)}</span>
        <span class="bar-t"><b style="width:${(k.n / max) * 100}%"></b></span>
        <span class="bar-n">${k.n}</span></button>`,
      )
      .join("") + (S.cats.size ? `<button class="link-btn" id="cat-clear">Show everything again</button>` : "");
  $$("#d-cats .bar-row").forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener("mouseenter", () => preview({ kind: "cat", key: k }));
    b.addEventListener("focus", () => preview({ kind: "cat", key: k }));
    b.addEventListener("mouseleave", () => preview(null));
    b.addEventListener("blur", () => preview(null));
    b.addEventListener("click", () => toggleCat(k));
  });
  $("#cat-clear")?.addEventListener("click", () => {
    S.cats.clear();
    applyFilters();
  });
}

// ── Panel ────────────────────────────────────────────────────────────
let forced = false, sheet = true;
function setStep(name) {
  if (step === name) return;
  step = name;
  $$("#ex-tabs button").forEach((b) => {
    const on = b.dataset.step === name;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1;
  });
  $$("#ex-body > section").forEach((x) => x.classList.toggle("on", x.dataset.step === name));
  focus = null;
  picked = null;
  if (name === "spots") renderSpots();
  if (!ready) return;
  highlight(null);
  applyFocus(null);
}

const phone = () => innerWidth <= 720;
function setSheet(on) {
  sheet = on;
  $("#ex-panel").classList.toggle("down", !on);
  $("#ex-grab").setAttribute("aria-expanded", on);
  pad();
}
// The part of the map under the panel doesn't count: everything centres in what you can see.
function pad(now) {
  if (!map) return;
  const p = $("#ex-panel").getBoundingClientRect(), m = $("#map").getBoundingClientRect();
  const none = { left: 0, right: 0, top: 0, bottom: 0 };
  const padding = full ? none : phone() ? { ...none, top: 64, bottom: sheet ? Math.round(m.bottom - p.top) : 120 } : { ...none, left: Math.round(p.right - m.left), top: 76 };
  if (now) map.setPadding(padding);
  else if (map.isMoving()) map.once("moveend", () => setTimeout(pad, 0)); // never cut a flight short
  else map.easeTo({ padding, duration: 300 });
}

// A preview is temporary (hover); the step's own focus comes back on leave.
function preview(f) {
  applyFocus(f || focus);
}

// The legend always explains what the map is showing right now.
function legendFor(f) {
  const el = $("#fig-legend");
  if (!el || !S.inCity.length) return;
  const sw = (c, t, round = true) => `<span><i style="background:${c};${round ? "" : "border-radius:0"}"></i>${esc(t)}</span>`;
  if (!f) el.innerHTML = `<span class="label">Worst problem reported</span>${[1, 2, 3, 4].map((i) => sw(SEV_COLORS[i], sevLabel(i))).join("")}`;
  else if (f.kind === "cat") el.innerHTML = `<span class="label">Showing</span>${sw(HOT, catMeta(f.key).label)}${sw(DIM, "Everything else")}`;
  else el.innerHTML = `<span class="label">Showing</span>${sw(HOT, "Last 7 days")}${sw(DIM, "Earlier")}`;
}

function applyFocus(f) {
  if (!ready) return;
  legendFor(f);
  if (!f) {
    map.setPaintProperty("clusters", "circle-opacity", ["interpolate", ["linear"], ["zoom"], 13, 0.85, 14.5, 0]);
    map.setPaintProperty("pts", "icon-opacity", ["interpolate", ["linear"], ["zoom"], 12.5, 0, 13.5, 1]);
    map.setPaintProperty("pts", "icon-color", ["case", [">=", ["get", "sev"], 3], HOT, INK]);
    placeAnnotations();
    return;
  }
  const cond = f.kind === "cat" ? ["in", f.key, ["get", "cats"]] : ["==", ["get", "recent"], 1];
  map.setPaintProperty("clusters", "circle-opacity", 0.12);
  map.setPaintProperty("pts", "icon-opacity", ["case", cond, 1, 0.35]);
  map.setPaintProperty("pts", "icon-color", ["case", cond, HOT, DIM]);
  annos.forEach((m) => m.remove());
  annos = [];
}

// ── Map ──────────────────────────────────────────────────────────────
function boot() {
  if (typeof maplibregl === "undefined") return;
  const c = S.city;
  map = new maplibregl.Map({
    container: "map",
    style: mapStyle(),
    center: [c.lng, c.lat],
    zoom: S.arriving ? 4 : 10.5,
    pitch: 0,
    maxPitch: 70,
    attributionControl: false,
    cooperativeGestures: false,
  });
  if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__map = map;
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: "metric" }), "bottom-right");
  map.on("load", () => {
    ready = true;
    addLayers();
    attachLayers(map);
    applyCityFrame();
    pushData();
    renderStory();
    shape = innerWidth * 1e4 + innerHeight;
    fitCity(!!S.arriving);
    applyFocus(focus);
  });
  map.on("moveend", () => !focus && placeAnnotations());
  map.on("mousemove", (e) => {
    const { lat, lng } = e.lngLat;
    const dp = encodeDigipin(lat, lng);
    $("#fig-coord").textContent = `${Math.abs(lat).toFixed(5)}°${lat >= 0 ? "N" : "S"}  ${Math.abs(lng).toFixed(5)}°${lng >= 0 ? "E" : "W"}${dp ? "  ·  " + formatDigipin(dp) : ""}`;
  });
  map.on("mouseout", () => ($("#fig-coord").textContent = ""));
}

function addLayers() {
  ["mask", "frame", "clusters", "pts", "sel", "rings", "links", "prisms", "cnames"].forEach((s) => map.addSource(s, { type: "geojson", data: EMPTY }));
  map.addImage("asterisk", asterisk(), { sdf: true, pixelRatio: 2 });
  const sevColor = ["match", ["get", "sev"], 1, SEV_COLORS[1], 2, SEV_COLORS[2], 3, SEV_COLORS[3], 4, SEV_COLORS[4], SEV_COLORS[0]];

  map.addLayer({ id: "mask", type: "fill", source: "mask", paint: { "fill-color": "#FFFFFF", "fill-opacity": 0 } });
  // Zoomed in, every hotspot becomes a glass hexagon prism standing in the street grid:
  // taller is more reports, darker is worse. It grows out of the ground between zoom 12.5 and 14.
  map.addLayer({
    id: "prisms",
    type: "fill-extrusion",
    source: "prisms",
    minzoom: 12,
    paint: {
      "fill-extrusion-color": ["match", ["get", "sev"], 1, SEV_COLORS[1], 2, SEV_COLORS[2], 3, SEV_COLORS[3], 4, SEV_COLORS[4], "#C7D1F6"],
      "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 12.5, 0, 14, ["*", 70, ["get", "n"]]],
      "fill-extrusion-base": 0,
      "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0, 13.5, 0.78],
      "fill-extrusion-vertical-gradient": true,
    },
  });
  map.addLayer({
    id: "prism-rims",
    type: "line",
    source: "prisms",
    minzoom: 12.5,
    paint: { "line-color": "#2448D8", "line-width": 1.5, "line-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 0, 14, 0.9] },
  });
  map.addLayer({
    id: "frame",
    type: "line",
    source: "frame",
    paint: { "line-color": INK, "line-width": 1, "line-opacity": 0, "line-opacity-transition": { duration: 700 }, "line-dasharray": [3, 3] },
  });
  map.addLayer({
    id: "clusters",
    type: "circle",
    source: "clusters",
    paint: {
      "circle-color": sevColor,
      "circle-opacity": 0,
      "circle-opacity-transition": { duration: 600, delay: 300 },
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, ["+", 4, ["*", 2.4, ["sqrt", ["get", "n"]]]], 9, ["+", 2, ["*", 2.6, ["sqrt", ["get", "n"]]]], 13, ["+", 4, ["*", 5.2, ["sqrt", ["get", "n"]]]]],
      "circle-stroke-color": "#FFFFFF",
      "circle-stroke-width": 1,
    },
  });
  map.addLayer({ id: "rings", type: "line", source: "rings", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": "#2448D8", "line-width": 1, "line-dasharray": [3, 2] } });
  map.addLayer({ id: "links", type: "line", source: "links", paint: { "line-color": "#2448D8", "line-width": 2 } });
  map.addLayer({
    id: "ring-labels",
    type: "symbol",
    source: "rings",
    filter: ["==", ["geometry-type"], "Point"],
    layout: { "text-field": ["get", "t"], "text-font": ["Noto Sans Regular"], "text-size": 10, "text-allow-overlap": true },
    paint: { "text-color": INK, "text-halo-color": "#FFFFFF", "text-halo-width": 2 },
  });
  map.addLayer({
    id: "pts",
    type: "symbol",
    source: "pts",
    layout: { "icon-image": "asterisk", "icon-anchor": "bottom", "icon-size": ["interpolate", ["linear"], ["zoom"], 9, 0.45, 13, 0.7, 17, 1], "icon-allow-overlap": true },
    paint: { "icon-color": INK, "icon-halo-color": "#FFFFFF", "icon-halo-width": 1.5, "icon-opacity": 0, "icon-opacity-transition": { duration: 300 }, "icon-color-transition": { duration: 300 } },
  });
  // Everywhere: name each city, until you're close enough to read the map itself
  map.addLayer({
    id: "cnames",
    type: "symbol",
    source: "cnames",
    maxzoom: 8.5,
    layout: { "text-field": ["concat", ["get", "name"], "  ", ["to-string", ["get", "n"]]], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-variable-anchor": ["left", "right", "top", "bottom"], "text-radial-offset": 0.8, "text-justify": "auto", "symbol-sort-key": ["-", 0, ["get", "n"]] },
    paint: { "text-color": INK, "text-halo-color": "#FFFFFF", "text-halo-width": 1.8 },
  });
  // an invisible mark over every dot, so city names never sit on top of one
  map.addLayer({ id: "keepclear", type: "symbol", source: "clusters", maxzoom: 8.5, layout: { "text-field": "O", "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true, "text-padding": 0 }, paint: { "text-opacity": 0 } });
  map.addLayer({ id: "sel", type: "circle", source: "sel", paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 12, "circle-stroke-color": INK, "circle-stroke-width": 1.5 } });

  const tip = $("#map-tip");
  const showTip = (html, e) => {
    tip.innerHTML = html;
    const r = $("#map").getBoundingClientRect();
    tip.style.transform = `translate(${clamp(e.point.x + 14, 8, r.width - 250)}px, ${clamp(e.point.y + 14, 8, r.height - 120)}px)`;
    tip.classList.add("on");
  };
  const hideTip = () => {
    map.getCanvas().style.cursor = "";
    tip.classList.remove("on");
  };
  map.on("mousemove", "pts", (e) => {
    const r = S.all.find((x) => x.id === e.features[0].properties.id);
    if (!r) return;
    map.getCanvas().style.cursor = "pointer";
    const sv = sevRank(r.sev);
    showTip(`${r.photos?.[0] ? `<img class="tip-img" src="${esc(r.photos[0])}" alt="">` : ""}
      <div class="tip-b">
        <div class="tip-k">${catIcon(r.cats[0])}<span>${esc(catMeta(r.cats[0]).label)}</span><i class="tip-sev" style="--c:${SEV_COLORS[sv]}"><b></b>${sevLabel(sv)}</i></div>
        <div class="tip-t">${esc(r.specific)}</div>
        <div class="tip-m">${esc(r.area)} · ${ago(r.ts)}</div>
      </div>`, e);
  });
  map.on("mouseleave", "pts", hideTip);
  map.on("click", "pts", (e) => go("r/" + encodeURIComponent(e.features[0].properties.id)));
  map.on("mousemove", "clusters", (e) => {
    if (focus || map.queryRenderedFeatures(e.point, { layers: ["pts"] }).length) return;
    const p = e.features[0].properties;
    map.getCanvas().style.cursor = "zoom-in";
    const h = clusters.find((c) => c.name === p.name && c.items.length === p.n);
    const mix = [0, 0, 0, 0, 0], kinds = new Map();
    (h?.items || []).forEach((r) => {
      mix[sevRank(r.sev)]++;
      const c = r.cats[0] || "Mixed / general";
      kinds.set(c, (kinds.get(c) || 0) + 1);
    });
    const top = [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 3);
    showTip(`<div class="tip-b">
        <div class="tip-big"><b>${p.n}</b><span>${p.n === 1 ? "report" : "reports"} around<br><strong>${esc(p.name)}</strong></span></div>
        <div class="tip-mix">${mix.map((n, i) => (n ? `<i style="flex:${n};background:${SEV_COLORS[i]}"></i>` : "")).join("")}</div>
        <div class="tip-kinds">${top.map(([c, n]) => `<span>${catIcon(c)}${esc(catMeta(c).label)} <em>${n}</em></span>`).join("")}</div>
        <div class="tip-hint">Click to zoom in</div>
      </div>`, e);
  });
  map.on("mouseleave", "clusters", hideTip);
  map.on("click", "clusters", (e) => {
    if (focus || map.queryRenderedFeatures(e.point, { layers: ["pts"] }).length) return;
    map.flyTo({ center: JSON.parse(e.features[0].properties.c), zoom: Math.max(map.getZoom() + 2, 14.5), duration: 1200 });
  });
}

function applyCityFrame() {
  if (!ready || !S.city) return;
  if (S.city.all) return void (map.getSource("mask").setData(EMPTY), map.getSource("frame").setData(EMPTY));
  const b = padBBox(S.city.bbox, 0.12);
  const ring = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]];
  map.getSource("mask").setData({ type: "Feature", geometry: { type: "Polygon", coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ring.slice().reverse()] } });
  map.getSource("frame").setData({ type: "Feature", geometry: { type: "LineString", coordinates: ring } });
}

function fitCity(animate) {
  if (!map || !S.city) return;
  // frame what's been reported; the whole city when nothing has
  let b = S.city.bbox;
  if (S.inCity.length) {
    const xs = S.inCity.map((r) => r.lng), ys = S.inCity.map((r) => r.lat);
    b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const arriving = !!S.arriving;
  S.arriving = false;
  map.stop();
  pad(true);
  if (arriving && !is3d) {
    // Arriving from the globe lands in 3D: buildings up, camera tilted.
    is3d = true;
    $("#t-3d")?.classList.add("on");
    $("#t-3d")?.setAttribute("aria-pressed", true);
    map.setLayoutProperty("building", "visibility", "visible");
  }
  const cam = map.cameraForBounds([[b[0], b[1]], [b[2], b[3]]], { padding: phone() ? 30 : 90, maxZoom: 12.4 });
  const opts = { ...cam, zoom: arriving ? Math.min(13.2, cam.zoom + 0.6) : cam.zoom, pitch: is3d ? 52 : 0, bearing: is3d ? -18 : 0, essential: true };
  if (!animate) map.jumpTo(opts);
  // Straight in: no zoom-out arc, fast start, soft landing.
  else map.flyTo({ ...opts, duration: arriving ? 1500 : 1100, curve: 1, easing: (t) => 1 - Math.pow(1 - t, 4) });
}

// A different window shape: frame it again, unless you've gone looking at something.
let shape = 0;
function refit() {
  const now = innerWidth * 1e4 + innerHeight;
  if (ready && !picked && shape && now !== shape) map.resize(), fitCity(false);
  shape = now;
}

function pushData() {
  if (!ready || !S.city) return;
  const rows = S.filtered;
  const now = Date.now();
  map.getSource("pts").setData({
    type: "FeatureCollection",
    features: rows.map((r) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [r.lng, r.lat] },
      properties: { id: r.id, sev: sevRank(r.sev), cats: (r.cats || []).join("|"), recent: now - new Date(r.ts) < 7 * 864e5 ? 1 : 0 },
    })),
  });
  map.getSource("cnames").setData(S.city.all ? { type: "FeatureCollection", features: citiesFromData(rows.length ? rows : []).map((c) => ({ type: "Feature", geometry: { type: "Point", coordinates: [c.lng, c.lat] }, properties: { name: c.name, n: c.count } })) } : EMPTY);
  const span = (S.city.bbox[2] - S.city.bbox[0]) * 111 * Math.cos((S.city.lat * Math.PI) / 180);
  const size = clamp((span * 1000) / 36, 300, 900);
  clusters = hexBin(rows, S.city, size).map((h) => ({ ...h, name: topPlaces(h.items)[0].name, sev: Math.max(...h.items.map((r) => sevRank(r.sev))) }));
  map.getSource("clusters").setData({
    type: "FeatureCollection",
    features: clusters.map((h) => ({ type: "Feature", geometry: { type: "Point", coordinates: h.center }, properties: { n: h.items.length, sev: h.sev, name: h.name, c: JSON.stringify(h.center) } })),
  });
  map.getSource("prisms").setData({ type: "FeatureCollection", features: clusters.map((h) => hexagon(h.center, Math.min(140, 60 + h.items.length * 12), { n: h.items.length, sev: h.sev })) });
  if (!focus) placeAnnotations();
}

// A flat-topped hexagon of radius r metres around [lng, lat].
function hexagon([lng, lat], r, props) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110540, ring = [];
  for (let i = 0; i <= 6; i++) {
    const a = (Math.PI / 3) * (i % 6);
    ring.push([lng + (Math.cos(a) * r) / kx, lat + (Math.sin(a) * r) / ky]);
  }
  return { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: props };
}

// Up to three notes on the biggest clusters, like a newspaper graphic. Click one to go there.
function placeAnnotations() {
  annos.forEach((m) => m.remove());
  annos = [];
  if (!ready || focus || S.city.all || map.getZoom() > 13.5) return;
  const b = map.getBounds();
  const top = clusters.filter((h) => h.items.length > 1 && b.contains(h.center)).sort((a, b) => b.items.length - a.items.length).slice(0, 8);
  const placed = [];
  for (const h of top) {
    if (annos.length >= 3) break;
    const p = map.project(h.center);
    if (placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 170)) continue;
    placed.push(p);
    const left = annos.length % 2 === 1;
    const el = document.createElement("button");
    el.className = "anno anno-" + (left ? "l" : "r");
    el.setAttribute("aria-label", `${h.name}, ${h.items.length} reports. Zoom in.`);
    el.innerHTML = `<i></i><span><b>${esc(h.name)}</b>${h.items.length} reports</span>`;
    el.addEventListener("click", () => map.flyTo({ center: h.center, zoom: 14.5, duration: 1200 }));
    annos.push(new maplibregl.Marker({ element: el, anchor: left ? "bottom-right" : "bottom-left" }).setLngLat(h.center).addTo(map));
  }
}

// Full screen: the map takes the whole screen (the browser's own full screen where allowed), tilts
// into 3D with buildings, and scroll-zoom works without the two-finger hint. Esc or F brings it back.
let full = false, was3d = false, holder = null;
function setFull(on, fromBrowser) {
  full = on;
  const fig = $(".fig-map.full") || $("#v-map .fig-map");
  // Lift the map out to <body> while full, so no ancestor's transform or sticky context can trap it.
  if (on && fig.parentElement !== document.body) {
    holder = document.createComment("map");
    fig.before(holder);
    document.body.appendChild(fig);
  } else if (!on && holder) {
    holder.replaceWith(fig);
    holder = null;
  }
  fig.classList.toggle("full", on);
  document.body.classList.toggle("map-full", on);
  $("#t-full").setAttribute("aria-pressed", on);
  $("#t-full span").textContent = on ? "Exit full screen" : "Full screen";
  if (on && fig.requestFullscreen && !document.fullscreenElement) fig.requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement && !fromBrowser) document.exitFullscreen().catch(() => {});
  if (!map) return;
  if (on) {
    was3d = is3d;
    if (!is3d) toggle3d();
  } else {
    if (is3d && !was3d) toggle3d();
  }
  setTimeout(() => map.resize(), 60);
  setTimeout(() => (map.resize(), pad(true)), 400);
}

function toggle3d() {
  is3d = !is3d;
  $("#t-3d").classList.toggle("on", is3d);
  $("#t-3d").setAttribute("aria-pressed", is3d);
  if (!ready) return;
  map.easeTo({ pitch: is3d ? 55 : 0, bearing: is3d ? -15 : 0, duration: 900 });
}

// The report marker: a map pin with a hollow centre, drawn once as an SDF so MapLibre can tint it
// (by severity) and give it a white halo.
function asterisk() {
  const w = 48, h = 64, c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = "#000";
  x.beginPath();
  x.arc(24, 22, 17, Math.PI * 0.82, Math.PI * 2.18);
  x.quadraticCurveTo(34, 40, 24, 58);
  x.quadraticCurveTo(14, 40, 24 - 17 * Math.cos(Math.PI * 0.18), 22 + 17 * Math.sin(Math.PI * 0.18));
  x.closePath();
  x.fill();
  x.globalCompositeOperation = "destination-out";
  x.beginPath();
  x.arc(24, 22, 7, 0, Math.PI * 2);
  x.fill();
  const d = x.getImageData(0, 0, w, h);
  return { width: w, height: h, data: new Uint8Array(d.data.buffer) };
}

// 250 m / 500 m / 1 km rings: how far is this from everything around it, on foot.
function ringsFor(r) {
  const feats = [];
  const kx = 111320 * Math.cos((r.lat * Math.PI) / 180), ky = 110540;
  for (const m of [250, 500, 1000]) {
    const ring = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      ring.push([r.lng + (Math.cos(a) * m) / kx, r.lat + (Math.sin(a) * m) / ky]);
    }
    feats.push({ type: "Feature", geometry: { type: "LineString", coordinates: ring }, properties: {} });
    feats.push({ type: "Feature", geometry: { type: "Point", coordinates: [r.lng, r.lat + m / ky] }, properties: { t: m < 1000 ? m + " m" : "1 km" } });
  }
  return { type: "FeatureCollection", features: feats };
}

export function highlight(id) {
  if (!ready) return;
  const r = id && S.all.find((x) => x.id === id);
  map.getSource("sel").setData(r ? { type: "Feature", geometry: { type: "Point", coordinates: [r.lng, r.lat] } } : EMPTY);
  map.getSource("rings").setData(r ? ringsFor(r) : EMPTY);
  const bins = r ? nearestBins(r, 3) : [];
  map.getSource("links").setData({
    type: "FeatureCollection",
    features: bins.map((b) => ({ type: "Feature", geometry: { type: "LineString", coordinates: [[r.lng, r.lat], [b.lng, b.lat]] }, properties: {} })),
  });
}

let pending = null;
export function flyToReport(r) {
  if (!r) return;
  if (!map || !ready) {
    pending = r;
    if (map) map.once("idle", () => pending && (flyToReport(pending), (pending = null)));
    return;
  }
  highlight(r.id);
  map.flyTo({ center: [r.lng, r.lat], zoom: 15.5, duration: 1400, essential: true });
}
