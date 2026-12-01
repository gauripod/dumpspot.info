// Research: what makes people report trash? The question, the study (study.js), everyone's answers as
// charts (studycharts.js), and the data to download.
import { $, $$, esc, fmtN, fmtDate } from "../lib/util.js";
import { S, on } from "../core/state.js";
import { registerView, currentView } from "../ui/shell.js";
import { mapStyle } from "./mapstyle.js";
import { SETS, LEVELS, WHO, STOP, counted, valid, centre, meanKm, median, toCSV, VERSION } from "../data/studydata.js";
import { start, stop, running, ready, report, mine, everyone, flush, seenResults, markSeen } from "./study.js";
import { rating, bars, tips } from "./studycharts.js";

const ASKS = [
  ["Form", "Does a photo, a map or a few words change how bad a spot seems?", "The same real report, shown one of three ways"],
  ["Distance", "Do people care less when it's further from home?", "Your street, 10 minutes away, across the city"],
  ["Crowd", "Do people step back once others have reported it?", "Nobody, 3 people or 20 people before you"],
  ["Place", "With one crew, where would people send it?", "Six real Delhi reports on a map"],
  ["Duty", "Whose job is it, and what gets in the way?", "Two questions at the end"],
];
// Before taking part, people only see what they'll do: knowing what's being tested would change answers.
const DO = [
  ["1", "Look at 12 real reports", "Say how bad they are, and what you'd do"],
  ["2", "Place one cleaning crew", "On a map of real Delhi reports"],
  ["3", "Answer three questions", "Tap to choose"],
];
const open = () => mine().length > 0 || seenResults();
let data = null, cmap = null, filter = "all", load = 0, landed = false;
const root = () => $("#v-research");

export function initStudy() {
  registerView("research", {
    enter() {
      landed = false;
      if (!running()) page(), refresh();
      requestAnimationFrame(jump);
    },
    leave: () => (cmap?.remove(), (cmap = null)),
  });
  on("data", () => currentView() === "research" && !running() && (page(), refresh()));
  addEventListener("hashchange", () => currentView() === "research" && !running() && requestAnimationFrame(jump));
}
function jump() {
  const sel = { results: ".rs-res", data: ".rs-data" }[location.hash.split("/")[2]], el = sel && $(sel, root());
  window.__lenis?.resize(); // it learns the page's new height late, and would stop short
  if (el) window.__lenis ? window.__lenis.scrollTo(el, { offset: -90, immediate: !landed }) : el.scrollIntoView({ behavior: "smooth" });
}

function page() {
  const took = mine().length;
  root().innerHTML = `<div class="rs">
    <header class="rs-top"><h1>What makes people report trash?</h1>
      <div><p>A short study with real DumpSpot reports, about how people see trash in their city and what they do about it.</p>
      <div class="rs-cta">${S.offline ? `<p>Reports are <b class="off-word">offline</b>, so the study can't run right now.</p>` : `<button type="button" class="sx-go" id="rs-go" ${ready() ? "" : "disabled"}>${took ? "Take it again" : "Take the study"}</button><span>About 4 minutes, no name</span>`}</div></div>
    </header>
    <section class="rs-sec"><h2>${open() ? "What we asked" : "What you'll do"}</h2><ol class="rs-asks">${(open() ? ASKS : DO).map(([k, q, how]) => `<li><em>${k}</em><b>${q}</b><span>${how}</span></li>`).join("")}</ol></section>
    <section class="rs-sec rs-res"><h2>Results</h2><div id="rs-res"><p>Loading answers.</p></div></section>
    <section class="rs-sec rs-data"><h2>The data</h2><div id="rs-data"></div></section>
  </div>`;
  $("#rs-go")?.addEventListener("click", () => {
    cmap?.remove();
    cmap = null;
    start(root(), () => (page(), refresh(), mine().length > took && window.__lenis ? setTimeout(() => window.__lenis.scrollTo($(".rs-res"), { offset: -90 }), 200) : null));
  });
}

async function refresh() {
  const n = ++load;
  await flush().catch(() => {});
  const got = await everyone();
  if (n !== load || running() || currentView() !== "research") return;
  data = got;
  results();
  if (!landed) requestAnimationFrame(() => (jump(), (landed = true))); // the page is taller now: land on the section the link asked for
}

function results() {
  const all = data.rows, use = all.filter((r) => counted(r.data)).map((r) => r.data), last = mine().filter((m) => valid(m.data)).pop()?.data;
  const unsent = mine().filter((m) => !m.sent).length, down = data.state !== "ok";
  const note = down ? `<p class="rs-note">${data.state === "missing" ? "Shared saving isn't switched on yet." : "Can't reach the shared answers right now."}${unsent ? ` Yours ${unsent === 1 ? "is" : "are"} kept on this device and will be sent when it's back.` : ""}</p>` : "";
  $("#rs-data").innerHTML = `<p>Every answer, one row each, with no names. Free to use.</p><div class="rs-dl"><button type="button" class="sx-line" id="rs-csv" ${all.length ? "" : "disabled"}>Download CSV</button><button type="button" class="sx-line" id="rs-json" ${all.length ? "" : "disabled"}>Download JSON</button></div><p class="rs-s">${fmtN(all.length)} ${all.length === 1 ? "session" : "sessions"}, ${fmtN(use.length)} counted in the charts. Left out: repeats, people who saw the results first, and anyone who clicked through too fast to have looked. They're still in the download, marked.</p>${note}`;
  const el = $("#rs-res");
  const guard = (fn) => () => {
    if (!open() && !confirm("The download shows how people answered. If you take the study after this, your answers won't be counted. Download it?")) return;
    markSeen();
    fn();
  };
  $("#rs-csv").addEventListener("click", guard(() => save("dumpspot-study.csv", toCSV(all), "text/csv")));
  $("#rs-json").addEventListener("click", guard(() => save("dumpspot-study.json", JSON.stringify({ version: VERSION, sessions: all.map(({ id, data }) => ({ id, ...data })) }, null, 1), "application/json")));
  if (!use.length) {
    el.innerHTML = `<p>No answers yet.${down ? "" : " Yours would be the first."}</p>${last ? `<p class="rs-s">Your session isn't counted because you'd taken it before, had seen the results, or went too fast.</p>` : ""}`;
    return;
  }
  if (!open()) {
    el.innerHTML = `<p><b>${fmtN(use.length)}</b> ${use.length === 1 ? "person has" : "people have"} taken it. Take it first: knowing what others said would change your answers.</p><button type="button" class="sx-line" id="rs-peek">Show results anyway</button><p class="rs-s">If you look first, your answers won't be counted.</p>`;
    $("#rs-peek").addEventListener("click", () => (markSeen(), page(), refresh()));
    return;
  }
  const few = use.length < 20;
  el.innerHTML = `<p class="rs-n"><b>${fmtN(use.length)}</b> ${use.length === 1 ? "person" : "people"} so far.${few ? " Too few to conclude anything yet." : ""} Each faint dot is a person, the big dot is the average${use.length >= 5 ? ", and the line is the 95% interval" : ""}.${last ? " A ring marks you." : ""}</p>
    <div class="ch-grid">
      ${rating("Form: how bad does it seem?", use, last, "form", "bad", "Not bad", "Very bad")}
      ${rating("Form: would you report it?", use, last, "form", "act", "Not at all", "Definitely")}
      ${rating("Distance: would you report it?", use, last, "dist", "act", "Not at all", "Definitely")}
      ${rating("Crowd: would you report it, if others had?", use, last, "crowd", "act", "Not at all", "Definitely")}
      ${bars("Duty: whose job is it first?", use, WHO, (d) => d.who, last)}
      ${bars("Duty: what would stop you?", use, STOP, (d) => d.stop, last)}
      <figure class="ch ch-wide"><figcaption>Place: where people sent the crew</figcaption>
        <div class="ch-f" role="group" aria-label="Which map people saw">${[["all", "Everyone"], ...LEVELS.map].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${k === filter}">${k === "all" ? l : `Saw "${l}"`}</button>`).join("")}</div>
        <div class="ch-map" id="ch-map"></div>
        <p class="ch-key"><span><i class="k1"></i>Report</span><span><i class="k2"></i>A person's pick</span><span><i class="k3"></i>Closest to all six</span></p><p id="ch-sum"></p></figure>
    </div>`;
  tips($(".ch-grid"));
  $$(".ch-f button").forEach((b) => b.addEventListener("click", () => ((filter = b.dataset.f), $$(".ch-f button").forEach((x) => x.setAttribute("aria-pressed", x === b)), picks(use))));
  crewMap(use);
}

function crewMap(use) {
  cmap?.remove();
  cmap = null;
  if (typeof maplibregl === "undefined") return picks(use);
  const pts = SETS.crew.map(report).filter(Boolean), xs = pts.map((r) => r.lng), ys = pts.map((r) => r.lat);
  if (!pts.length) return;
  cmap = new maplibregl.Map({ container: "ch-map", style: mapStyle(), bounds: [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], fitBoundsOptions: { padding: 50 }, cooperativeGestures: true, dragRotate: false, attributionControl: false });
  const add = (cls, ll, label) => {
    const el = document.createElement("div");
    el.className = cls;
    el.title = label;
    new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(cmap);
  };
  const best = centre(pts);
  pts.forEach((r) => add("ch-r", [r.lng, r.lat], r.specific));
  add("ch-best", [best.lng, best.lat], "The point closest to all six reports");
  const m = cmap;
  m.on("load", () => {
    if (cmap !== m) return;
    m.addSource("picks", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    m.addLayer({ id: "picks", type: "circle", source: "picks", paint: { "circle-radius": 8, "circle-color": "#2448d8", "circle-opacity": 0.42, "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } });
    picks(use);
  });
  picks(use);
}
function picks(use) {
  const f = use.filter((d) => filter === "all" || d.g.map === filter), pts = SETS.crew.map(report).filter(Boolean);
  cmap?.getSource?.("picks")?.setData({ type: "FeatureCollection", features: f.map((d) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [d.crew.lng, d.crew.lat] } })) });
  $("#ch-sum").textContent = f.length && pts.length ? `${fmtN(f.length)} ${f.length === 1 ? "pick" : "picks"}. A typical pick is ${median(f.map((d) => meanKm(d.crew, pts))).toFixed(1)} km from the reports on average. The best possible is ${meanKm(centre(pts), pts).toFixed(1)} km.` : "No picks on this map yet.";
}

function save(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
