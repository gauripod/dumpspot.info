// Reports: every report on DumpSpot, everywhere, newest first. Not tied to the chosen city.
// Search, narrow by city or kind, and open any report. Route: #/reports
import { $, $$, esc, fmtTime, debounce, DAY, fmtN } from "../lib/util.js";
import { S, on } from "../core/state.js";
import { CATS, catMeta, sevRank, sevLabel, SEV_COLORS, citiesFromData, atName } from "../data/derive.js";
import { ICONS, catIcon } from "../ui/icons.js";
import { registerView, currentView } from "../ui/shell.js";

const F = { q: "", city: "", cat: "" };

export function initLedger() {
  $("#v-ledger").innerHTML = `
    <div class="page reports">
      <header class="rp-head">
        <div>
          <h1 class="page-h">All reports</h1>
          <p class="rp-sub" id="rp-sub"></p>
        </div>
        <label class="rp-search">${ICONS.search}<input id="ledger-q" type="search" placeholder="Search a place, @username or ID" autocomplete="off" /></label>
      </header>
      <div class="rp-filters">
        <select id="rp-city" aria-label="City"><option value="">Every city</option></select>
        <div class="rp-cats" id="rp-cats" role="group" aria-label="Kind"></div>
      </div>
      <div id="lg-list"></div>
    </div>`;
  $("#ledger-q").addEventListener("input", debounce((e) => ((F.q = e.target.value.trim().toLowerCase()), render()), 140));
  $("#rp-city").addEventListener("change", (e) => ((F.city = e.target.value), render()));
  on("data", () => currentView() === "reports" && render());
  registerView("reports", { enter: render });
}

function cityOf(r) {
  return citiesFromData([r])[0]?.name || r.area;
}

function render() {
  const all = S.all;
  // filter options come from the data itself
  const cities = citiesFromData(all);
  const sel = $("#rp-city");
  const want = `<option value="">Every city</option>${cities.map((c) => `<option value="${esc(c.name)}">${esc(c.name)} (${c.count})</option>`).join("")}`;
  if (sel.dataset.sig !== String(cities.length + all.length)) (sel.innerHTML = want), (sel.dataset.sig = String(cities.length + all.length)), (sel.value = F.city);
  const used = CATS.filter((c) => all.some((r) => r.cats.includes(c.key)));
  $("#rp-cats").innerHTML = [`<button data-c="" class="${F.cat ? "" : "on"}">All kinds</button>`, ...used.map((c) => `<button data-c="${esc(c.key)}" class="${F.cat === c.key ? "on" : ""}">${catIcon(c.key)}${esc(c.label)}</button>`)].join("");
  $$("#rp-cats button").forEach((b) => b.addEventListener("click", () => ((F.cat = F.cat === b.dataset.c ? "" : b.dataset.c), render())));

  const rows = all
    .filter((r) => !F.city || cityOf(r) === F.city)
    .filter((r) => !F.cat || r.cats.includes(F.cat))
    .filter((r) => !F.q || `${r.specific} ${r.area} ${r.state} ${r.reporter} ${atName(r.reporter)} ${r.id}`.toLowerCase().includes(F.q))
    .sort((a, b) => new Date(b.ts) - new Date(a.ts));

  const nCities = new Set(all.map(cityOf)).size;
  $("#rp-sub").textContent = S.offline
    ? "Reports are offline right now."
    : `${fmtN(all.length)} ${all.length === 1 ? "report" : "reports"} across ${nCities} ${nCities === 1 ? "city" : "cities"}${rows.length !== all.length ? `, ${fmtN(rows.length)} shown` : ""}.`;

  const el = $("#lg-list");
  if (!rows.length) {
    el.innerHTML = `<div class="rp-empty"><p>${all.length ? "Nothing matches. Try another search or filter." : S.offline ? "Reports are offline right now." : "No reports yet."}</p></div>`;
    return;
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups = [];
  for (const r of rows) {
    const t = +new Date(r.ts);
    const key = t >= today ? "Today" : t >= today - DAY ? "Yesterday" : t >= today - 6 * DAY ? "This week" : new Date(r.ts).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, recent: t >= today - 6 * DAY, items: [] }));
    g.items.push(r);
  }
  let i = 0;
  el.innerHTML = groups
    .map(
      (g) => `<section class="rp-group">
      <h2 class="rp-gh">${esc(g.key)} <small>${g.items.length}</small></h2>
      ${g.items
        .map((r) => {
          const s = sevRank(r.sev), c = r.cats[0] || "Mixed / general";
          return `<a class="rp-row" href="#/r/${encodeURIComponent(r.id)}" style="--d:${Math.min(i++, 24) * 16}ms">
            ${r.photos[0] ? `<img class="rp-img" src="${esc(r.photos[0])}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'rp-img rp-noimg'}))">` : `<span class="rp-img rp-noimg">${catIcon(c)}</span>`}
            <span class="rp-main"><b>${esc(r.specific)}</b><small>${esc(r.area)}, ${esc(r.state)}</small></span>
            <span class="rp-kind">${catIcon(c)}${esc(catMeta(c).label)}${r.cats.length > 1 ? ` <em>+${r.cats.length - 1}</em>` : ""}</span>
            <span class="rp-sev" style="--c:${SEV_COLORS[s]}">${s ? sevLabel(s) : "Not rated"}</span>
            <span class="rp-meta"><b>${esc(atName(r.reporter))}</b><small>${g.recent ? fmtTime(r.ts) : new Date(r.ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small></span>
          </a>`;
        })
        .join("")}
    </section>`,
    )
    .join("");
}
