// The garden. Every report earns one tree, planted by the gardener. Drawn as a living painted
// panorama (gardenscene.js): the oldest tree on the left, the newest at the growing edge on the right.
// Size grows with age. We never name the species.
import { spotWalk } from "../ui/brand.js";
import { loadP5 } from "../ui/specimen.js";
import { createGardenScene } from "./gardenscene.js";
import { $, $$, esc, pad, fmtDate, fmtN, countTo } from "../lib/util.js";
import { S, on } from "../core/state.js";
import { SPECIES, STAGES, BADGES, catMeta, atName } from "../data/derive.js";
import { ICONS } from "../ui/icons.js";
import { registerView, go , currentView } from "../ui/shell.js";

// 2D tree used in the report preview and the success screen.
export function treeSVG(t, k = 1, grow = false) {
  const sp = t || SPECIES.amaltas;
  const c = sp.leaf;
  const shapes = {
    round: `<circle cx="60" cy="50" r="30"/><circle cx="42" cy="60" r="18"/><circle cx="78" cy="60" r="18"/>`,
    umbrella: `<path d="M14 62 Q60 14 106 62 Q60 54 14 62z"/>`,
    cone: `<path d="M60 8 L84 86 L36 86z"/>`,
    column: `<rect x="44" y="16" width="32" height="72" rx="16"/>`,
    spread: `<ellipse cx="60" cy="54" rx="46" ry="26"/>`,
    layered: `<path d="M60 14 L88 46 L32 46z"/><path d="M60 32 L96 70 L24 70z"/>`,
  };
  return `<svg class="tree2d ${grow ? "grow" : ""}" viewBox="0 0 120 120" style="--k:${k}" aria-hidden="true">
    <line x1="10" y1="112" x2="110" y2="112" stroke="currentColor" stroke-opacity=".3"/>
    <g class="t2-trunk"><rect x="57" y="62" width="6" height="50" fill="#6B5A48"/></g>
    <g class="t2-crown" fill="${c}">${shapes[sp.shape] || shapes.round}</g>
  </svg>`;
}

let G = null; // the scene, once p5 has loaded
let kpPeriod = "all", kpOpen = null, kpPage = 0;
let scope = "city", sortKey = "n", sortDir = -1, list = [], sel = null, hover = null, speciesFilter = null;

export function initGarden() {
  $("#v-garden").innerHTML = `
  <div class="garden">
    <div class="gd-stage" id="gd-stage">
      <div class="gd-canvas" id="gd-canvas" aria-label="The garden, before planting. Spot is walking the hills."></div>
      <div class="gd-hud">
        <div class="gd-sky" role="group" aria-label="Sky">
          ${["now", "dawn", "day", "dusk", "night"].map((k) => `<button data-sky="${k}" class="${k === "now" ? "on" : ""}">${k === "now" ? "Now" : k[0].toUpperCase() + k.slice(1)}</button>`).join("")}
        </div>
      </div>
      <div class="gd-label" id="gd-label"></div>
      <div class="gd-soon">
        <p class="gd-soon-k">The garden</p>
        <h1 class="gd-soon-h">Plantation starts soon</h1>
        <p class="gd-soon-p" id="gd-soon-p">Every report counts toward one tree.</p>
        <div class="gd-soon-a"><a class="sign sign-report" href="#/report"><svg class="i-plus" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Report a spot</a><a class="gd-soon-link" href="#/about">How it works</a></div>
      </div>
      <button class="kp-toggle" id="kp-open" type="button" aria-controls="gd-keepers" aria-expanded="false"><span class="kp-stack" id="kp-stack" aria-hidden="true"></span>Keepers <b id="kp-count"></b></button>
      <div class="gd-fallback" id="gd-fallback" hidden>The garden didn't load. The list below still works.</div>
    </div>
    <section class="gd-panel" id="gd-keepers" aria-label="Keepers">
      <div class="kp-title"><h2>Keepers</h2><p>The people reporting the most.</p><button class="kp-close" id="kp-close" type="button" aria-label="Close keepers"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>
      <div class="kp-head">
        <div class="seg kp-period" role="group" aria-label="Period">
          <button data-p="all" class="on">All time</button><button data-p="30">30 days</button><button data-p="7">7 days</button>
        </div>
        <label class="kp-search"><span>${ICONS.search}</span><input id="kp-q" type="search" placeholder="Find a username" autocomplete="off" /></label>
      </div>
      <div class="kp-body" id="kp-body"><ol class="kp-list" id="gd-people"></ol></div>
      <div class="kp-foot">
        <span class="kp-pager" id="kp-pager"></span>
        <a class="kp-how" href="#/ranks">How points work</a>
      </div>
    </section>
  </div>`;
  $$(".gd-toggles [data-panel]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = "gd-" + b.dataset.panel;
      const open = $("#" + id).hidden;
      $$(".gd-panel").forEach((p) => (p.hidden = true));
      $$(".gd-toggles [data-panel]").forEach((x) => x.setAttribute("aria-expanded", "false"));
      if (open) {
        $("#" + id).hidden = false;
        b.setAttribute("aria-expanded", "true");
        $("#" + id).scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }),
  );
  $("#gd-scope")?.addEventListener("click", (e) => {
    scope = scope === "city" ? "all" : "city";
    e.currentTarget.setAttribute("aria-pressed", scope === "all");
    e.currentTarget.textContent = scope === "all" ? `Only ${S.city?.name || "my city"}` : "From every city";
    refresh();
  });
  $$(".gd-table th").forEach((th) =>
    th.addEventListener("click", () => {
      const k = th.dataset.k;
      sortDir = sortKey === k ? -sortDir : k === "n" || k === "ts" ? -1 : 1;
      sortKey = k;
      renderTable();
    }),
  );
  $$(".gd-sky button").forEach((b) =>
    b.addEventListener("click", () => {
      $$(".gd-sky button").forEach((x) => x.classList.toggle("on", x === b));
      if (!G) return;
      const k = b.dataset.sky === "now" ? null : b.dataset.sky;
      const hour = new Date().getHours();
      G.setSky(k || (hour >= 5 && hour < 8 ? "dawn" : hour >= 8 && hour < 17 ? "day" : hour >= 17 && hour < 20 ? "dusk" : "night"));
      $("#gd-stage").dataset.sky = G.sky();
    }),
  );
  $$(".kp-period button").forEach((b) =>
    b.addEventListener("click", () => {
      $$(".kp-period button").forEach((x) => x.classList.toggle("on", x === b));
      kpPeriod = b.dataset.p;
      kpPage = 0;
      kpOpen = null;
      renderKeepers();
    }),
  );
  $("#kp-open").addEventListener("click", () => setKeepers(true));
  $("#kp-close").addEventListener("click", () => setKeepers(false));
  document.addEventListener("keydown", (e) => e.key === "Escape" && currentView() === "garden" && $(".garden").classList.contains("kp-on") && setKeepers(false));
  $("#kp-q").addEventListener("input", debounceK(() => ((kpPage = 0), (kpOpen = null), renderKeepers()), 120));
  addEventListener("resize", debounceK(() => currentView() === "garden" && renderKeepers(), 150));
  on("data", () => currentView() === "garden" && refresh());
  registerView("garden", {
    async enter() {
      await boot();
      refresh();
      G?.resume();
      const f = sessionStorage.getItem("ds.focusTree");
      if (f) {
        sessionStorage.removeItem("ds.focusTree");
        const t = list.find((x) => x.n === +f);
        if (t) setTimeout(() => select(t, true), 900);
      }
    },
    leave() {
      setKeepers(false);
      G?.pause();
    },
  });
}

function scoped() {
  if (scope === "all" || !S.city) return S.trees;
  const ids = new Set(S.inCity.map((r) => r.id));
  return S.trees.filter((t) => ids.has(t.id));
}

function refresh() {
  // Nothing is planted yet. Keepers count every report, everywhere.
  scope = "all";
  list = scoped();
  const n = S.all.length;
  $("#gd-soon-p").innerHTML = S.offline
    ? `Reports are <b class="off-word">offline</b> right now.`
    : n
      ? `Every report counts toward one tree. <b>${fmtN(n)}</b> ${n === 1 ? "report" : "reports"} so far, so <b>${fmtN(n)}</b> ${n === 1 ? "tree" : "trees"} to plant.`
      : "Every report counts toward one tree.";
  renderKeepers();
  if (G) G.setTrees([]);
}

// Keepers: the leaderboard. Period filter, search, and every row opens to show the person's
// numbers, badges, latest reports, and lights up their trees in the garden above.
function debounceK(fn, ms) {
  let t;
  return (...a) => (clearTimeout(t), (t = setTimeout(() => fn(...a), ms)));
}
const hue = (name) => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ["#2448D8", "#1FA34A", "#7A5AF8", "#0E9F9A", "#C2357A", "#3B82F6", "#5B6B12", "#9333EA"][h % 8];
};
const initials = (name) => name.replace(/\s#\d+$/, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const CHEV = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// The garden is the page. The keepers board stays closed until asked for.
function setKeepers(on) {
  const g = $(".garden");
  if (!g || g.classList.contains("kp-on") === on) return;
  g.classList.toggle("kp-on", on);
  $("#kp-open").setAttribute("aria-expanded", on);
  if (on) {
    kpOpen = null;
    renderKeepers();
    $("#kp-close").focus({ preventScroll: true });
  } else $("#kp-open").focus({ preventScroll: true });
}

function renderToggle(rows) {
  $("#kp-count").textContent = rows.length || "";
  $("#kp-stack").innerHTML = rows.slice(0, 3).map(({ p }) => `<i style="--h:${hue(p.name)}">${esc(initials(p.name))}</i>`).join("");
}

function keeperRows() {
  const ids = new Set(list.map((t) => t.id));
  const since = kpPeriod === "all" ? 0 : Date.now() - +kpPeriod * 864e5;
  const rows = [...S.people.values()]
    .map((p) => {
      const rs = p.reports.filter((r) => ids.has(r.id) && +new Date(r.ts) >= since);
      const pts = rs.reduce((n, r) => n + (S.reportPts.get(r.id)?.total || 0), 0);
      return { p, rs, pts };
    })
    .filter((x) => x.rs.length)
    .sort((a, z) => z.pts - a.pts || z.rs.length - a.rs.length);
  rows.forEach((x, i) => (x.rank = i + 1));
  return rows;
}

// No scrolling: the board shows as many keepers as fit, and pages through the rest.
// Opening a keeper swaps the list for their card, in the same space.
function renderKeepers() {
  const box = $("#gd-people"), body = $("#kp-body"), pager = $("#kp-pager");
  if (!box) return;
  const q = ($("#kp-q")?.value || "").trim().toLowerCase().replace(/^@/, "");
  const rows = keeperRows();
  renderToggle(rows);
  if (!$(".garden").classList.contains("kp-on")) return;
  const found = q ? rows.filter((x) => `${x.p.name.toLowerCase()} ${atName(x.p.name)}`.includes(q)) : rows;
  const meKey = S.me?.name ? S.me.name.trim().toLowerCase().replace(/\s+/g, " ") : "";
  const top = rows[0]?.pts || 1;

  const open = kpOpen && rows.find((x) => x.p.key === kpOpen);
  body.classList.toggle("detail", !!open);
  if (open) {
    const { p, rs, pts, rank } = open;
    const cats = [...rs.reduce((m, r) => (r.cats.forEach((c) => m.set(c, (m.get(c) || 0) + 1)), m), new Map())].sort((a, z) => z[1] - a[1]);
    const latest = rs.slice().sort((a, z) => new Date(z.ts) - new Date(a.ts)).slice(0, 3);
    const badges = BADGES.filter((b) => p.badges?.has?.(b.k));
    box.innerHTML = `<li class="kp-card">
      <button class="kp-back" type="button"><span aria-hidden="true">←</span>All keepers</button>
      <div class="kp-card-head">
        <span class="kp-av kp-av-lg" style="--h:${hue(p.name)}">${esc(initials(p.name))}</span>
        <div><b>${esc(atName(p.name))}${p.key === meKey ? ' <i class="kp-you">You</i>' : ""}</b><small>No. ${rank} · ${esc(p.level.name)}</small></div>
      </div>
      <div class="kp-stats">
        <div><small>Points</small><b>${pts}</b></div>
        <div><small>Reports</small><b>${rs.length}</b></div>
        <div><small>Since</small><b>${fmtDate(rs[rs.length - 1]?.ts || p.reports[0].ts, { month: "short", year: "numeric" })}</b></div>
      </div>
      ${cats.length || badges.length ? `<div class="kp-cats">${cats.slice(0, 3).map(([c, n]) => `<span>${esc(catMeta(c).label)} <em>${n}</em></span>`).join("")}${badges.slice(0, 2).map((b) => `<span class="kp-badge" title="${esc(b.desc)}">${esc(b.name)}</span>`).join("")}</div>` : ""}
      <div class="kp-latest">${latest.map((r) => `<a href="#/r/${encodeURIComponent(r.id)}"><b>${esc(r.specific)}</b><small>${esc(r.area)} · ${fmtDate(r.ts, { day: "numeric", month: "short" })}</small></a>`).join("")}</div>
    </li>`;
    $(".kp-back", box).addEventListener("click", () => ((kpOpen = null), renderKeepers()));
    pager.innerHTML = "";
    return;
  }

  if (!found.length) {
    box.innerHTML = `<li class="kp-empty">${q ? "No one by that username." : "No one yet."}</li>`;
    pager.innerHTML = "";
    return;
  }
  // rows are a fixed height, so the page size is just how many fit
  const ROW = 50;
  const per = Math.max(3, Math.floor((body.clientHeight + 4) / ROW));
  const pages = Math.ceil(found.length / per);
  kpPage = Math.min(kpPage, pages - 1);
  const shown = found.slice(kpPage * per, kpPage * per + per);
  box.innerHTML = shown
    .map(({ p, rs, pts, rank }, i) => `<li class="kp-row ${p.key === meKey ? "me" : ""} ${rank <= 3 ? "top top-" + rank : ""}" data-k="${esc(p.key)}" style="--i:${i}">
        <button class="kp-main" type="button">
          <span class="kp-rank">${rank}</span>
          <span class="kp-av" style="--h:${hue(p.name)}">${esc(initials(p.name))}</span>
          <span class="kp-who"><b>${esc(atName(p.name))}${p.key === meKey ? ' <i class="kp-you">You</i>' : ""}</b><small>${esc(p.level.name)} · ${rs.length} ${rs.length === 1 ? "report" : "reports"}</small></span>
          <span class="kp-bar"><i style="width:${Math.max(6, (pts / top) * 100)}%"></i></span>
          <span class="kp-pts"><b>${pts}</b><small>pts</small></span>
        </button></li>`)
    .join("");
  $$("#gd-people .kp-main").forEach((b) => b.addEventListener("click", () => ((kpOpen = b.parentElement.dataset.k), renderKeepers())));
  const from = kpPage * per + 1, to = Math.min(found.length, from + per - 1);
  const mine = meKey && rows.find((x) => x.p.key === meKey);
  pager.innerHTML = pages > 1
    ? `<button type="button" data-d="-1" aria-label="Previous" ${kpPage ? "" : "disabled"}>${CHEV}</button><span>${from}–${to} of ${found.length}</span><button type="button" data-d="1" aria-label="Next" ${kpPage < pages - 1 ? "" : "disabled"}>${CHEV}</button>`
    : `<span>${found.length} ${found.length === 1 ? "keeper" : "keepers"}</span>`;
  if (mine && !shown.includes(mine) && !q) pager.innerHTML += `<button type="button" class="kp-jump">You're no. ${mine.rank}</button>`;
  $$("#kp-pager [data-d]").forEach((b) => b.addEventListener("click", () => ((kpPage += +b.dataset.d), renderKeepers())));
  $("#kp-pager .kp-jump")?.addEventListener("click", () => ((kpPage = Math.floor((mine.rank - 1) / per)), renderKeepers()));
}

function chips() {}

function renderTable() {
  const val = (t) => ({ n: t.n, for: t.report.specific.toLowerCase(), stage: STAGES.indexOf(t.stage), ts: +new Date(t.report.ts), by: t.report.reporter.toLowerCase(), co2: t.stage.co2 })[sortKey];
  const rows = [...list].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sortDir);
  $$(".gd-table th").forEach((th) => th.classList.toggle("sorted", th.dataset.k === sortKey) || th.setAttribute("data-dir", sortDir > 0 ? "↑" : "↓"));
  $("#gd-rows").innerHTML = rows.length
    ? rows
        .map(
          (t) => `<tr data-n="${t.n}" class="${sel?.n === t.n ? "on" : ""}">
        <td>${pad(t.n)}</td>
        <td><b>${esc(t.report.specific)}</b><small>${esc(t.report.area)}</small></td>
        <td><span class="stage s-${t.stage.key}">${esc(t.stage.name)}</span></td>
        <td class="mono">${fmtDate(t.report.ts, { day: "2-digit", month: "short", year: "2-digit" })}</td>
        <td>${esc(t.report.reporter)}</td>
        <td class="mono num">${t.stage.co2}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="6" class="muted pad">No trees yet.</td></tr>`;
  $$("#gd-rows tr[data-n]").forEach((tr) => {
    const t = list.find((x) => x.n === +tr.dataset.n);
    tr.addEventListener("mouseenter", () => setHover(t));
    tr.addEventListener("mouseleave", () => setHover(null));
    tr.addEventListener("click", () => (sel?.n === t.n ? go("r/" + encodeURIComponent(t.id)) : select(t, true)));
  });
}

// ── The scene ─────────────────────────────────────────────────────────
async function boot() {
  if (G !== null) return;
  try {
    const P5 = await loadP5();
    G = createGardenScene($("#gd-canvas"), P5, {
      spotSVG: spotWalk({ sniff: false }).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="78" height="60" '),
      onHover: (t, at, sticky) => showLabel(t, at, sticky),
      onPick: (t) => select(t, false),
    });
    $("#gd-stage").dataset.sky = G.sky();
    new ResizeObserver(() => G.resize()).observe($("#gd-canvas"));
  } catch (e) {
    G = false;
    $("#gd-fallback").hidden = false;
  }
}

function buildScene() {
  if (G) G.setTrees([...list].sort((a, b) => a.n - b.n));
}

function showLabel(t, at, sticky) {
  const lab = $("#gd-label");
  if (!t || !at) {
    if (!sel) lab.classList.remove("on");
    return;
  }
  if (lab.dataset.n !== String(t.n)) {
    const r = t.report;
    lab.dataset.n = t.n;
    lab.innerHTML = `<span class="gd-l-stage">${esc(t.stage.name)}</span><b>Tree no. ${pad(t.n)}</b>
      <span>Earned by ${esc(atName(r.reporter))}, ${fmtDate(r.ts, { day: "numeric", month: "short", year: "numeric" })}</span>
      <a href="#/r/${encodeURIComponent(t.id)}">For ${esc(r.specific)} ${ICONS.arrow}</a>`;
  }
  lab.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, calc(-100% - 10px))`;
  lab.classList.add("on");
}

function setHover(t) {
  hover = t;
  $$("#gd-rows tr").forEach((tr) => tr.classList.toggle("hov", t && +tr.dataset.n === t.n));
}

function select(t, fly) {
  sel = t;
  $$("#gd-rows tr").forEach((tr) => tr.classList.toggle("on", +tr.dataset.n === t.n));
  $(`#gd-rows tr[data-n="${t.n}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  if (G && fly) {
    G.focus(t.n);
    $("#gd-stage").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}
