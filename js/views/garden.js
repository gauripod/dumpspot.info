// The garden: every report is a sapling waiting to be planted, and Spot lives here. The scene is
// gardenscene.js. People and points are on Keepers.
import { $, $$, esc, fmtDate, fmtN } from "../lib/util.js";
import { S, on } from "../core/state.js";
import { atName } from "../data/derive.js";
import { registerView, go, currentView } from "../ui/shell.js";
import { createGardenScene } from "./gardenscene.js";

let G = null; // the scene, made on the first visit

export function initGarden() {
  $("#v-garden").innerHTML = `
  <div class="garden">
    <div class="gd-stage" id="gd-stage">
      <canvas class="gd-canvas" id="gd-canvas" role="img" aria-label="Saplings waiting to be planted, one for every report. Spot is out for a walk."></canvas>
      <div class="gd-soon"><h1>Plantation starts soon</h1><p id="gd-soon-p"></p></div>
      <div class="gd-sky" role="group" aria-label="Sky">${["now", "dawn", "day", "dusk", "night"].map((k) => `<button type="button" data-sky="${k}" class="${k === "now" ? "on" : ""}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>
      <div class="gd-label" id="gd-label"></div>
    </div>
  </div>`;
  $$(".gd-sky button").forEach((b) =>
    b.addEventListener("click", () => {
      $$(".gd-sky button").forEach((x) => x.classList.toggle("on", x === b));
      G.setSky(b.dataset.sky === "now" ? null : b.dataset.sky);
      $("#gd-stage").dataset.sky = G.sky();
    }),
  );
  on("data", () => currentView() === "garden" && refresh());
  registerView("garden", { enter: refresh });
}

function refresh() {
  if (!G) {
    G = createGardenScene($("#gd-canvas"), { onHover: showLabel, onPick: (r) => go("r/" + encodeURIComponent(r.id)) });
    $("#gd-stage").dataset.sky = G.sky();
  }
  const n = S.all.length;
  $("#gd-soon-p").innerHTML = S.offline
    ? `Reports are <b class="off-word">offline</b> right now.`
    : n ? `${fmtN(n)} ${n === 1 ? "sapling is" : "saplings are"} waiting. Pick one to see its report.` : "";
  G.setReports(S.all, (r) => S.reportPts.get(r.id)?.total || 0);
}

// Whose sapling is this?
function showLabel(r, at) {
  const el = $("#gd-label");
  el.classList.toggle("on", !!r);
  if (!r) return;
  el.innerHTML = `<b>${esc(r.specific)}</b><span>${esc(atName(r.reporter))} · ${fmtDate(r.ts, { day: "numeric", month: "short", year: "numeric" })}</span>`;
  el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, calc(-100% - 8px))`;
}
