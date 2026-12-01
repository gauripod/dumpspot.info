// Reports: a wall of photos. What people saw, everywhere, newest first. Route: #/reports
import { $, $$, esc, debounce, ago } from "../lib/util.js";
import { S, on } from "../core/state.js";
import { CATS, catMeta, citiesFromData, atName } from "../data/derive.js";
import { ICONS, catIcon } from "../ui/icons.js";
import { registerView, currentView } from "../ui/shell.js";

const F = { q: "", city: "", cat: "" };
const cityOf = (r) => citiesFromData([r])[0]?.name || r.area;

export function initLedger() {
  $("#v-ledger").innerHTML = `
    <div class="wall">
      <div class="wl-bar">
        <h1>Reports</h1>
        <label class="rp-search">${ICONS.search}<input id="ledger-q" type="search" placeholder="Place, @username or ID" autocomplete="off" aria-label="Search reports" /></label>
        <select id="rp-city" aria-label="City"></select>
        <select id="rp-cat" aria-label="Kind"></select>
      </div>
      <div id="lg-list" aria-live="polite"></div>
    </div>`;
  $("#ledger-q").addEventListener("input", debounce((e) => ((F.q = e.target.value.trim().toLowerCase()), render()), 140));
  $("#rp-city").addEventListener("change", (e) => ((F.city = e.target.value), render()));
  $("#rp-cat").addEventListener("change", (e) => ((F.cat = e.target.value), render()));
  on("data", () => currentView() === "reports" && render());
  registerView("reports", { enter: render });
}

// A photo that fails to load gives way to the report's next one, then to a plain tile.
const onerr = `const n=JSON.parse(this.dataset.next);if(n.length){this.dataset.next=JSON.stringify(n.slice(1));this.src=n[0]}else{this.closest('a').classList.add('bare');this.remove()}`;

function render() {
  const all = S.all;
  const opts = (el, first, list, v) => {
    const html = `<option value="">${first}</option>` + list.map(([k, l, n]) => `<option value="${esc(k)}">${esc(l)} (${n})</option>`).join("");
    if (el.dataset.html !== html) (el.innerHTML = html), (el.dataset.html = html);
    el.value = v;
  };
  opts($("#rp-city"), "Every city", citiesFromData(all).map((c) => [c.name, c.name, c.count]), F.city);
  opts($("#rp-cat"), "Every kind", CATS.map((c) => [c.key, c.label, all.filter((r) => r.cats.includes(c.key)).length]).filter((c) => c[2]), F.cat);

  const rows = all
    .filter((r) => !F.city || cityOf(r) === F.city)
    .filter((r) => !F.cat || r.cats.includes(F.cat))
    .filter((r) => !F.q || `${r.specific} ${r.area} ${r.state} ${r.reporter} ${atName(r.reporter)} ${r.id}`.toLowerCase().includes(F.q))
    .sort((a, b) => new Date(b.ts) - new Date(a.ts));
  const el = $("#lg-list");
  if (!rows.length) {
    el.className = "";
    el.innerHTML = `<p class="rp-empty">${S.offline ? `Reports are <b class="off-word">offline</b> right now.` : all.length ? "Nothing matches. Try another search or filter." : "No reports yet."}</p>`;
    return;
  }
  // Shortest column first, so newest stays at the top and columns end level.
  const cols = innerWidth > 1000 ? 4 : innerWidth > 640 ? 3 : 2, out = Array.from({ length: cols }, () => ({ h: 0, html: "" }));
  el.className = "wl-cols";
  rows.forEach((r, i) => {
    const tall = [1.25, 0.8, 1, 1.4, 0.75, 1.1, 0.95][i % 7], c = out.reduce((a, b) => (b.h < a.h - 0.01 ? b : a)), k = r.cats[0] || "Mixed / general";
    c.h += tall;
    c.html += `<a class="wl ${r.photos.length ? "" : "bare"}" href="#/r/${encodeURIComponent(r.id)}" style="--a:${1 / tall};--d:${Math.min(i, 12) * 25}ms">
      <span class="wl-ico">${catIcon(k)}</span>
      ${r.photos.length ? `<img src="${esc(r.photos[0])}" data-next="${esc(JSON.stringify(r.photos.slice(1)))}" alt="${esc(catMeta(k).label)} at ${esc(r.specific)}" loading="lazy" onerror="${esc(onerr)}">` : ""}
      ${r.photos.length > 1 ? `<em>${r.photos.length}</em>` : ""}
      <span class="wl-cap"><b>${esc(r.specific)}</b><small>${esc(atName(r.reporter))} · ${ago(r.ts)}</small></span></a>`;
  });
  el.innerHTML = out.map((c) => `<div>${c.html}</div>`).join("");
}
let was = innerWidth;
addEventListener("resize", debounce(() => {
  const n = (w) => (w > 1000 ? 4 : w > 640 ? 3 : 2);
  if (currentView() === "reports" && n(was) !== n(innerWidth)) render();
  was = innerWidth;
}, 150));
