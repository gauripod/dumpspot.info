// Toasts, hash router, tab underline, keyboard shortcuts.
import { $, $$, esc } from "../lib/util.js";
import { BRAND } from "./brand.js";

export function toast(msg, kind = "info", ms) {
  const host = $("#toasts");
  const el = document.createElement("div");
  el.className = `toast toast-${kind}`;
  el.innerHTML = `<span class="toast-dot">${kind === "err" ? "" : BRAND}</span><span>${esc(msg)}</span>`;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add("in"));
  setTimeout(() => {
    el.classList.remove("in");
    setTimeout(() => el.remove(), 400);
  }, ms || (kind === "err" ? 4600 : 3200));
}

// Routes: #/home  #/map (named Reports; #/map/photos shows photos)  #/garden  #/keepers  #/report  #/r/<id>
const views = {};
let current = null;
export const registerView = (name, hooks) => (views[name] = hooks);

export function go(path) {
  if (location.hash !== "#/" + path) location.hash = "/" + path;
  else route();
}

// How many pages this visit has seen. "Back" only goes back inside DumpSpot: someone who opened a
// shared report link shouldn't be sent back to the app they came from when they close it.
let moved = false; // set on the first in-app page change (not on reloads or repeat renders)
export const canGoBack = () => moved;
export function closeReport() {
  if (!location.hash.startsWith("#/r/")) return;
  canGoBack() ? history.back() : (location.hash = "/map");
}

export function route() {
  const h = location.hash.replace(/^#\/?/, "") || "home";
  let [name, arg] = h.split("/");
  // old links: the photo wall was #/ledger, #/reports and #/gallery; it now lives inside Reports
  if (["ledger", "gallery", "photos"].includes(name)) return location.replace("#/map/photos");
  if (name === "reports") return location.replace("#/map");
  if (name === "about") return location.replace("#/home");
  if (name === "study") return location.replace("#/research");
  if (name === "ranks" || (name === "garden" && arg === "keepers")) return location.replace("#/keepers");
  if (name === "r" && arg) {
    if (!current) show("map");
    views.detail?.enter(decodeURIComponent(arg));
    return;
  }
  views.detail?.leave?.();
  show(views[name] ? name : "home");
}

function show(name) {
  if (current === name) return;
  const prev = current;
  current = name;
  const swap = () => {
    if (current !== name) return; // another page was opened meanwhile
    $$(".view").forEach((v) => v.classList.toggle("on", v.dataset.view === name));
    $$(".tab").forEach((t) => t.classList.toggle("on", t.dataset.go === name || t.dataset.also === name));
    document.body.dataset.view = name;
    moveInk();
    window.__lenis ? window.__lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0);
    // only now is the page on screen, so it can measure itself
    views[name]?.enter?.();
    reveal(document.querySelector(`.view[data-view="${name}"]`));
  };
  if (prev) views[prev]?.leave?.();
  // Pages cross-fade with the browser's View Transitions where supported; elsewhere they just swap.
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prev && document.startViewTransition && !reduced && !document.hidden) {
    const vt = document.startViewTransition(swap);
    vt.ready.catch(() => {});
    vt.finished.catch(() => {});
  }
  else swap();
}

// Sections rise into place once, as they scroll into view. Skipped on the full-bleed map and garden
// (they have their own choreography) and when motion is reduced.
let revealIO = null;
export function reveal(root) {
  if (!root || ["map", "garden", "keepers", "research"].includes(root.dataset.view) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  revealIO?.disconnect();
  revealIO = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        revealIO.unobserve(e.target);
      }),
    { rootMargin: "0px 0px -8% 0px" },
  );
  const els = root.querySelectorAll(".page > *, .chapters > li, .roles > *, .spec-grid > *, .sys-sec > .sys-row, .about-end");
  const seen = new Map();
  els.forEach((el) => {
    if (el.classList.contains("in") || !el.getClientRects().length) return;
    const p = el.parentElement, i = seen.get(p) || 0;
    seen.set(p, i + 1);
    el.classList.add("rv");
    el.style.setProperty("--i", Math.min(i, 6));
    revealIO.observe(el);
  });
}
export const currentView = () => current;

export function moveInk() {
  const on = $(".tab.on");
  const ink = $(".tab-ink");
  if (!ink) return;
  if (!on) {
    ink.style.opacity = 0;
    return;
  }
  const p = on.parentElement.getBoundingClientRect();
  const r = on.getBoundingClientRect();
  ink.style.opacity = 1;
  ink.style.transform = `translateX(${r.left - p.left}px)`;
  ink.style.width = r.width + "px";
}

export function initShell({ onCity }) {
  window.addEventListener("hashchange", () => ((moved = true), route()));
  window.addEventListener("resize", moveInk);
  $$("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  const more = $("#more-btn"), menu = $("#more-menu");
  const setMenu = (open) => {
    menu.classList.toggle("open", open);
    more.setAttribute("aria-expanded", open);
  };
  more.addEventListener("click", (e) => (e.stopPropagation(), setMenu(!menu.classList.contains("open"))));
  document.addEventListener("click", (e) => !e.target.closest(".menu") && setMenu(false));
  menu.addEventListener("click", (e) => e.target.closest("a") && setMenu(false));
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t?.matches?.("input, textarea, select, [contenteditable]")) {
      if (e.key === "Escape") t.blur();
      return;
    }
    const k = e.key.toLowerCase();
    const map = { h: "home", e: "map", m: "map", g: "garden", k: "keepers", r: "report" };
    if (map[k]) go(map[k]);
    else if (k === "l") go("map/photos");
    else if (k === "c") onCity();
    else if (k === "/") {
      e.preventDefault();
      go("map/photos");
      setTimeout(() => $("#ledger-q")?.focus(), 60);
    } else if (k === "escape") {
      closeReport();
    }
  });
}
