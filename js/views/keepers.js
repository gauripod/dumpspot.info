// Keepers: the people who report, and what their reports earned. One idea: everything prints as a
// receipt. Pick a person for theirs, or fill in a blank one to see what a report is worth.
import { $, $$, esc, fmtN, debounce } from "../lib/util.js";
import { S, on, myPerson, rememberMe } from "../core/state.js";
import { RULES, LEVELS, BADGES, levelFor, atName, handleOf } from "../data/derive.js";
import { badge } from "../ui/badges.js";
import { registerView, currentView } from "../ui/shell.js";

const P = Object.fromEntries(RULES.map((r) => [r.k, r.pts]));
const plural = (n, w) => `${fmtN(n)} ${w}${n === 1 ? "" : "s"}`;
const CHEV = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// what's in the printer: a keeper's key, or one of the three standard receipts
let sel = "blank", page = 0, q = "";
const T = { photo: 1, cat: 1, pin: true, sev: false, type: false, notes: false, urgent: false, pioneer: false };
const COUNTS = [["photo", "Photo", 1, 6], ["cat", "Kind", 0, 3]];
const TOGGLES = [["notes", "Note, 20+ letters"], ["pin", "Exact pin"], ["sev", "How bad it is"], ["type", "Kind of place"], ["pioneer", "First in the area"], ["urgent", "Severe or blocking"]];

// Every receipt has the same shape: what it is on the left, its number on the right, then rows.
const head = (title, sub, num = "") => `<header><h2>${title}</h2>${num === "" ? "" : `<b>${num}</b>`}<p>${sub}</p></header>`;
const row = (label, num, cls = "", mid = "") => `<li class="${cls}"><span>${label}</span>${mid}<b>${num}</b></li>`;
const worth = () => P.base + T.photo * P.photo + T.cat * P.cat + TOGGLES.reduce((n, [k]) => n + (T[k] ? P[k] : 0), 0);

function blank() {
  const step = (k, l, lo, hi) => `<span class="kr-step" data-k="${k}"><button type="button" data-d="-1" aria-label="Fewer ${l}s" ${T[k] <= lo ? "disabled" : ""}>−</button><em>${T[k]}</em><button type="button" data-d="1" aria-label="More ${l}s" ${T[k] >= hi ? "disabled" : ""}>+</button></span>`;
  const toggle = ([k, l]) => `<li class="${T[k] ? "" : "off"}"><button type="button" data-t="${k}" aria-pressed="${T[k]}"><span>${l}</span><i class="kr-sw" aria-hidden="true"></i><b>${P[k]}</b></button></li>`;
  const most = P.base + COUNTS.reduce((n, [k, , , hi]) => n + hi * P[k], 0) + TOGGLES.reduce((n, [k]) => n + P[k], 0);
  return `${head("A report earns", `Up to ${most}. Add what you'd send.`, worth())}
    <div class="kr-level" style="--p:${(worth() / most) * 100}%"></div>
    <ul>${row("Sending it", P.base)}
    ${COUNTS.map(([k, l, lo, hi]) => row(`${l}s`, T[k] * P[k], "", step(k, l.toLowerCase(), lo, hi))).join("")}</ul>
    <ul>${TOGGLES.slice(0, 4).map(toggle).join("")}</ul>
    <ul>${TOGGLES.slice(4).map(toggle).join("")}</ul>`;
}
function levels() {
  const me = myPerson();
  return `${head("Levels", me ? `Points ${esc(atName(me.name))} has` : "Points you need for each", me ? fmtN(me.pts) : "")}
    <ul>${LEVELS.map((l, i) => row(l.name, fmtN(l.at), me ? (i === me.level.i ? "now" : me.pts >= l.at ? "" : "off") : "")).join("")}</ul>`;
}
// A sheet of stickers. Yours are in colour; the rest are faded until you earn them. Before we know
// who you are, the whole set is shown.
let pickB = null;
const holders = (k) => [...S.people.values()].filter((p) => p.badges.has(k)).length;
function badges() {
  const me = myPerson(), b = BADGES.find((x) => x.k === pickB);
  const n = b && holders(b.k);
  return `${head("Badges", me ? `${esc(atName(me.name))} has ${me.badges.size} of ${BADGES.length}` : "Tap one to see how to get it")}
    <div class="kr-sheet">${BADGES.map((x, i) => `<button type="button" data-b="${x.k}" aria-pressed="${pickB === x.k}" style="--r:${[-4, 3, -2, 5, 3, -5, 4, -3, -3, 4, -2, 3][i]}deg">${badge(x.k, !me || me.badges.has(x.k))}<span>${esc(x.name)}</span></button>`).join("")}</div>
    <p class="kr-how">${b ? `<b>${esc(b.desc)}</b><span>${n ? `${plural(n, "keeper")} ${n === 1 ? "has" : "have"} it` : "Nobody has it yet"}</span>` : ""}</p>`;
}
function person(p) {
  const rs = p.reports.slice().sort((a, b) => new Date(b.ts) - new Date(a.ts)), top = rs.slice(0, 6), rest = rs.slice(6);
  const val = (r) => S.reportPts.get(r.id)?.total || 0, L = levelFor(p.pts), mine = myPerson()?.key === p.key;
  return `${head(esc(atName(p.name)), `${esc(L.name)}${L.next ? `, ${fmtN(L.next.at - p.pts)} to ${esc(L.next.name)}` : ""}`, fmtN(p.pts))}
    <div class="kr-level" style="--p:${L.prog * 100}%"></div>
    <ul>${top.map((r) => `<li><a href="#/r/${encodeURIComponent(r.id)}"><span>${esc(r.specific)}</span><b>${val(r)}</b></a></li>`).join("")}
    ${rest.length ? row(`${rest.length} earlier`, fmtN(rest.reduce((n, r) => n + val(r), 0))) : ""}</ul>
    ${p.badges.size ? `<div class="kr-stuck">${BADGES.filter((b) => p.badges.has(b.k)).map((b) => `<button type="button" data-go-b="${b.k}" aria-label="${esc(b.name)}: ${esc(b.desc)}" title="${esc(b.name)}">${badge(b.k)}</button>`).join("")}</div>` : ""}
    <button type="button" class="kr-me" id="kr-me" data-name="${esc(mine ? "" : p.name)}">${mine ? "This isn't me" : "This is me"}</button>`;
}

export function initKeepers() {
  $("#v-keepers").innerHTML = `<div class="kr">
    <div class="kr-left">
      <h1>Keepers</h1>
      <label class="kr-find"><input id="kr-q" type="search" placeholder="Find a username" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Find a username"></label>
      <ol class="kr-list" id="kr-list"></ol>
      <div class="kr-pager" id="kr-pager"></div>
    </div>
    <div class="kr-right">
      <div class="kr-std" role="group" aria-label="Receipts"><button type="button" data-s="blank">What a report earns</button><button type="button" data-s="levels">Levels</button><button type="button" data-s="badges">Badges</button></div>
      <div class="kr-slot"><button type="button" class="kr-back" id="kr-back">All keepers</button><article class="kr-paper" id="kr-paper" aria-live="polite"></article></div>
    </div>
  </div>`;
  const v = $("#v-keepers");
  $("#kr-q").addEventListener("input", debounce((e) => ((q = e.target.value.trim().toLowerCase().replace(/^@/, "")), (page = 0), list()), 120));
  $$(".kr-std button", v).forEach((b) => b.addEventListener("click", () => pick(b.dataset.s)));
  $("#kr-back").addEventListener("click", () => v.firstElementChild.classList.remove("open"));
  addEventListener("resize", debounce(() => currentView() === "keepers" && list(), 150));
  on("data", () => currentView() === "keepers" && render());
  registerView("keepers", {
    enter() {
      const me = myPerson();
      if (me && sel === "blank") sel = me.key;
      render();
    },
  });
}

const ranked = () => [...S.people.values()].sort((a, b) => b.pts - a.pts || b.reports.length - a.reports.length);
function list() {
  const all = ranked().map((p, i) => ({ p, i: i + 1 })), el = $("#kr-list"), me = myPerson()?.key;
  const found = q ? all.filter(({ p }) => `${p.name.toLowerCase()} ${handleOf(p.name)}`.includes(q)) : all;
  const per = Math.max(4, Math.floor(el.clientHeight / 46)), pages = Math.max(1, Math.ceil(found.length / per));
  page = Math.max(0, Math.min(page, pages - 1));
  const from = page * per, shown = found.slice(from, from + per);
  el.innerHTML = shown.length
    ? shown.map(({ p, i }) => `<li><button type="button" data-k="${esc(p.key)}" aria-pressed="${sel === p.key}" class="${sel === p.key ? "on" : ""}"><i>${i}</i><span>${esc(atName(p.name))}${p.key === me ? "<em>You</em>" : ""}</span><b>${fmtN(p.pts)}</b></button></li>`).join("")
    : `<li class="kr-none">${S.offline ? `Reports are <b class="off-word">offline</b> right now.` : q ? "No one by that username." : "No one yet."}</li>`;
  $$("button", el).forEach((b) => b.addEventListener("click", () => pick(b.dataset.k)));
  $("#kr-pager").innerHTML = pages > 1 ? `<button type="button" data-d="-1" aria-label="Previous" ${page ? "" : "disabled"}>${CHEV}</button><span>${from + 1} to ${from + shown.length} of ${found.length}</span><button type="button" data-d="1" aria-label="Next" ${page < pages - 1 ? "" : "disabled"}>${CHEV}</button>` : "";
  $$("#kr-pager button").forEach((b) => b.addEventListener("click", () => ((page += +b.dataset.d), list())));
}
function pick(k) {
  sel = k;
  $("#v-keepers .kr").classList.add("open");
  list();
  print(true);
}
function print(fresh) {
  const el = $("#kr-paper"), p = S.people.get(sel);
  if (!p && !["blank", "levels", "badges"].includes(sel)) sel = "blank";
  el.innerHTML = p ? person(p) : { blank, levels, badges }[sel]();
  $$("#v-keepers .kr-std button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === sel));
  el.classList.toggle("sheet", sel === "badges");
  if (fresh) {
    el.classList.remove("print");
    void el.offsetWidth;
    el.classList.add("print");
  }
  const again = (sel) => (print(), $(`#kr-paper ${sel}`)?.focus({ preventScroll: true }));
  $$("[data-b]", el).forEach((b) => b.addEventListener("click", () => ((pickB = pickB === b.dataset.b ? null : b.dataset.b), again(`[data-b="${b.dataset.b}"]`))));
  $$("[data-go-b]", el).forEach((b) => b.addEventListener("click", () => ((pickB = b.dataset.goB), pick("badges"))));
  $$(".kr-step button", el).forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.parentElement.dataset.k;
      T[k] += +b.dataset.d;
      again(`.kr-step[data-k="${k}"] [data-d="${b.dataset.d}"]:not(:disabled), .kr-step[data-k="${k}"] button:not(:disabled)`);
    }),
  );
  $$("[data-t]", el).forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.t;
      T[k] = !T[k];
      // severe is a severity: it brings "how bad" with it, and can't stay without it
      if (k === "urgent" && T.urgent) T.sev = true;
      if (k === "sev" && !T.sev) T.urgent = false;
      again(`[data-t="${k}"]`);
    }),
  );
  $("#kr-me")?.addEventListener("click", (e) => (rememberMe(e.target.dataset.name), list(), print()));
}
function render() {
  list();
  print();
}
