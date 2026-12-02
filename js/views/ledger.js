// Photos: the reports on the map, as a wall of photos instead. Lives inside Reports (#/map/photos) and
// follows the same city, kinds and dates as the map. Search adds a place, @username or report ID.
import { $, esc, debounce, ago } from "../lib/util.js";
import { S } from "../core/state.js";
import { catMeta, atName } from "../data/derive.js";
import { ICONS, catIcon } from "../ui/icons.js";

let host = null, q = "", cols = 0;

export function mountPhotos(el) {
  host = el;
  el.innerHTML = `<label class="rp-search ph-search">${ICONS.search}<input id="ledger-q" type="search" placeholder="Place, @username or ID" autocomplete="off" aria-label="Search reports" /></label>
    <div id="lg-list" aria-live="polite"></div>`;
  $("#ledger-q").addEventListener("input", debounce((e) => ((q = e.target.value.trim().toLowerCase()), renderPhotos()), 140));
  new ResizeObserver(() => host.offsetWidth && count() !== cols && renderPhotos()).observe(el);
}

const count = () => (host.offsetWidth > 900 ? 4 : host.offsetWidth > 560 ? 3 : 2);
// A photo that fails to load gives way to the report's next one, then to a plain tile.
const onerr = `const n=JSON.parse(this.dataset.next);if(n.length){this.dataset.next=JSON.stringify(n.slice(1));this.src=n[0]}else{this.closest('a').classList.add('bare');this.remove()}`;

export function renderPhotos() {
  if (!host?.offsetWidth) return;
  const rows = S.filtered
    .filter((r) => !q || `${r.specific} ${r.area} ${r.state} ${r.reporter} ${atName(r.reporter)} ${r.id}`.toLowerCase().includes(q))
    .sort((a, b) => new Date(b.ts) - new Date(a.ts));
  const el = $("#lg-list");
  if (!rows.length) {
    el.className = "";
    el.innerHTML = `<p class="rp-empty">${S.offline ? `Reports are <b class="off-word">offline</b> right now.` : S.filtered.length ? "Nothing matches. Try another search." : "No reports here with these filters."}</p>`;
    return;
  }
  // Shortest column first, so newest stays at the top and columns end level.
  cols = count();
  const out = Array.from({ length: cols }, () => ({ h: 0, html: "" }));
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
