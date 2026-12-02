// Report detail: a drawer that slides in over any view. Route: #/r/<id>
import { $, esc, fmtTs, pad, ago } from "../lib/util.js";
import { formatDigipin } from "../lib/geo.js";
import { S } from "../core/state.js";
import { catMeta, sevRank, sevLabel, SEV_COLORS, RULES, atName } from "../data/derive.js";
import { ICONS, catIcon } from "../ui/icons.js";
import { registerView, toast, currentView, closeReport } from "../ui/shell.js";
import { flyToReport, highlight } from "./map.js";

let openId = null, unmount = null;

export function initDetail() {
  $("#scrim").addEventListener("click", close);
  registerView("detail", { enter: open, leave: hide });
}

const close = closeReport;

function hide() {
  if (!openId) return;
  openId = null;
  unmount?.();
  unmount = null;
  $("#drawer").classList.remove("on");
  $("#scrim").classList.remove("on");
  highlight(null);
}

function open(id) {
  const r = S.all.find((x) => x.id === id);
  if (!r) {
    // data still loading: this runs again when it arrives
    if (!S.all.length) return;
    toast("That report could not be found.", "err");
    hide();
    location.replace("#/map");
    return;
  }
  openId = id;
  const s = sevRank(r.sev);
  const cats = r.cats.length ? r.cats : ["Mixed / general"];
  const when = new Date(r.ts);
  const photos = r.photos.length
    ? `<div class="dr-gallery n${Math.min(r.photos.length, 4)}">${r.photos
        .slice(0, 4)
        .map((p, i) => `<a href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt="Photo ${i + 1} of the reported spot" loading="${i ? "lazy" : "eager"}" onerror="this.closest('a').remove()"></a>`)
        .join("")}${r.photos.length > 4 ? `<span class="dr-more">+${r.photos.length - 4}</span>` : ""}</div>`
    : `<div class="dr-nophoto">${ICONS.photo}<span>No photo</span></div>`;
  const osm = `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`;
  // Order: what you can see, then what and where, then the facts, then the person's own words,
  // then the exact location. Nothing decorative.
  $("#drawer").innerHTML = `
    <div class="dr-top">
      <button class="dr-x" id="dr-close" aria-label="Close (Esc)">${ICONS.close}</button>
      <div class="dr-actions">
        <button class="dr-act" id="dr-copy">${ICONS.share}<span>Share</span></button>
        <a class="dr-act" href="${osm}" target="_blank" rel="noopener">${ICONS.ext}<span>Open map</span></a>
      </div>
    </div>
    <div class="dr-scroll">
      ${photos}
      <div class="dr-body">
        <h2 class="dr-title">${esc(r.specific)}</h2>
        <p class="dr-place">${esc(r.area)}, ${esc(r.state)}</p>

        <dl class="dr-facts">
          <div><dt>Kind</dt><dd class="dr-kinds">${cats.map((c) => `<span>${catIcon(c)}${esc(catMeta(c).label)}</span>`).join("")}</dd></div>
          <div><dt>Severity</dt><dd><span class="dr-sevpill" style="--c:${SEV_COLORS[s]}"><i></i>${s ? sevLabel(s) : "Not rated"}</span>${r.sev.length > 1 ? `<small>${r.sev.map(esc).join(", ")}</small>` : ""}</dd></div>
          <div><dt>Reported</dt><dd>${Date.now() - when < 7 * 864e5 ? `${esc(ago(r.ts))}<small>` : "<span>"}${when.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${when.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}${Date.now() - when < 7 * 864e5 ? "</small>" : "</span>"}</dd></div>
          <div><dt>By</dt><dd>${esc(atName(r.reporter))}</dd></div>
          ${r.type.length ? `<div class="dr-wide"><dt>Site</dt><dd>${r.type.map(esc).join(", ")}</dd></div>` : ""}
        </dl>

        ${r.notes ? `<blockquote class="dr-note">${esc(r.notes)}</blockquote>` : ""}
        ${r.fixed?.was ? `<p class="dr-fixed">${r.fixed.km ? `Shown at the place the reporter wrote, to within about ${r.fixed.km < 1 ? "300 m" : r.fixed.km + " km"}.` : "Shown at the coordinates the reporter gave in their note."} Its pin had been saved in ${esc(r.fixed.was)}.</p>` : ""}

        <div class="dr-loc">
          <div><dt>Coordinates</dt><dd class="mono">${(+r.lat).toFixed(5)}, ${(+r.lng).toFixed(5)}</dd></div>
          ${r.digipin ? `<div><dt>DigiPin</dt><dd class="mono">${esc(formatDigipin(r.digipin))}</dd></div>` : ""}
          <div><dt>Report ID</dt><dd class="mono">${esc(r.id)}</dd></div>
        </div>
      </div>
    </div>`;
  $("#drawer").classList.add("on");
  $("#scrim").classList.add("on");
  $("#dr-close").addEventListener("click", close);
  $("#dr-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast("Link copied.");
    } catch {
      toast(location.href);
    }
  });
  if (currentView() === "map") flyToReport(r);
}
