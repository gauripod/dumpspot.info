// DumpSpot entry.
import { $, $$, fmtN } from "./lib/util.js";
import { S, on, setRows, myPerson } from "./core/state.js";
import { fetchReports } from "./data/db.js";
import { ICONS } from "./ui/icons.js";
import { BRAND, stamp, watchCursor, spotWalk } from "./ui/brand.js";
import { initShell, route, moveInk, go, currentView } from "./ui/shell.js";
import { initCity, openCity, refreshCityData } from "./views/city.js";
import { initMap } from "./views/map.js";
import { initLedger } from "./views/ledger.js";
import { initDetail } from "./views/detail.js";
import { initReport } from "./views/report.js";
import { initGarden } from "./views/garden.js";
import { initKeepers } from "./views/keepers.js";
import { initStudy } from "./views/research.js";
import { initCredits } from "./views/credits.js";
import { initSystem } from "./views/system.js";
import { initHome } from "./views/home.js";

// Same inspect lock as v1 (config.js is generated at build time).
if (typeof LOCK_INSPECT_ENV !== "undefined" && LOCK_INSPECT_ENV) {
  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && ["u", "s", "a"].includes(e.key.toLowerCase())) e.preventDefault();
    if (e.key === "F12") e.preventDefault();
  });
}

// Clean paths like /study map onto the hash router.
const PATHS = ["home", "map", "reports", "gallery", "ledger", "garden", "keepers", "report", "research", "study", "credits", "system", "about"];
const seg = location.pathname.replace(/^\/+|\/+$/g, "");
if (PATHS.includes(seg)) history.replaceState(null, "", "/" + location.search + "#/" + seg);

$$("[data-icon]").forEach((el) => (el.innerHTML = ICONS[el.dataset.icon]));
$$("[data-brand]").forEach((el) => (el.innerHTML = BRAND));
$$("[data-stamp]").forEach((el) => (el.innerHTML = stamp({ spin: true })));
watchCursor();

// Smooth scroll (Lenis, MIT). Inner scroll areas keep native scrolling; reduced motion turns it off.
if (window.Lenis && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const lenis = new Lenis({
    lerp: 0.1,
    smoothWheel: true,
    prevent: (node) => !!node.closest?.(".drawer, .gd-table, .loc-results, .city-results, .city-chips, #city, .menu, .st-task, .dash, .map, .fig-map, #globe, #gd-gl"),
  });
  window.__lenis = lenis;
  // Pages are filled in after load, and Lenis doesn't always notice they grew: then the wheel does nothing.
  new ResizeObserver(() => lenis.resize()).observe(document.body);
  addEventListener("wheel", () => lenis.limit <= 0 && lenis.resize(), { capture: true, passive: true });
  const raf = (t) => {
    lenis.raf(t);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
}

initShell({ onCity: openCity });
initCity();
initMap();
initLedger();
initDetail();
initReport();
initGarden();
initKeepers();
initStudy();
initCredits();
initSystem();
initHome();

on("city", () => ($("#city-name").textContent = S.city?.name || "Choose city"));
on("data", () => {
  refreshCityData();
  paintTitleBlock();
});

// Footer: the same on every page.
function paintTitleBlock() {
  const gh = "https://github.com/gauripod/dumpspot.info";
  const ext = 'target="_blank" rel="noopener"';
  $("#title-block").innerHTML = `<div class="ft-id"><a class="brand" href="#/home"><span class="brand-mark">${BRAND}</span><span class="brand-word">DumpSpot</span></a>
      <p>Made by <a href="https://github.com/gauripod" ${ext}>Gauri</a>. Want to help? <a class="ft-contrib" href="${gh}/blob/main/CONTRIBUTION.md" ${ext}>Contribute</a></p></div>
    <nav class="ft-cols" aria-label="Footer">
      <div><b>Research</b><a href="#/research">Take the study</a><a href="#/research/results">Results</a><a href="#/research/data">Data</a><a href="${gh}/blob/main/RESEARCH.md" ${ext}>Research record</a></div>
      <div><b>Project</b><a href="#/system">Design system</a><a href="${gh}" ${ext}>GitHub</a><a href="/v1/">v1</a></div>
      <div><b>Credits</b><a href="#/credits">Tools and data</a><a href="https://www.openstreetmap.org/copyright" ${ext}>© OpenStreetMap</a></div>
    </nav>`;
}

if (S.city) $("#city-name").textContent = S.city.name;
route(); // the map asks for a city itself; nothing else needs one

document.fonts?.ready.then(moveInk);

function status(html, kind) {
  const el = $("#status");
  el.className = `status status-${kind}`;
  el.innerHTML = html;
  el.hidden = false;
}

(async () => {
  document.body.classList.add("loading");
  status(`${spotWalk()}<span>Loading reports…</span>`, "load");
  try {
    const { rows, sample } = await fetchReports();
    setRows(rows, sample);
  } catch (e) {
    S.offline = true;
    console.warn("[DumpSpot] reports database unreachable", e.cause || e);
    status(`${spotWalk({ sniff: false })}<span>Reports are <b class="off-word">offline</b> right now.</span>`, "off");
    $("#status").title = "We can't reach the reports database. Bins, air and rain still load.";
    setRows([], false);
    const meta = $(".city-meta");
    meta.classList.add("off");
    meta.innerHTML = "Reports <b class=\"off-word\">offline</b>";
  }
  document.body.classList.remove("loading");
  if (!S.offline) $("#status").hidden = true;
  paintTitleBlock();
  if (!document.body.classList.contains("city-open")) route();
})();

// Picking a city shows its map, unless you're in the middle of a report.
on("city", () => (currentView() === "report" ? route() : go("map")));
