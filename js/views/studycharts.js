// Charts for the study's results. Every person is a faint dot, the average is the big one, and the bar
// is the 95% interval. One measure per chart, one hue, the same 1 to 5 axis everywhere. Each has a table.
import { esc, fmtN } from "../lib/util.js";
import { byCondition, share } from "../data/studydata.js";

const X0 = 132, X1 = 500, x = (v) => X0 + ((v - 1) / 4) * (X1 - X0);
const jit = (i) => (((i * 0.618034) % 1) - 0.5) * 20;
const fix = (n) => n.toFixed(1);

function dots(rows, mine, lo, hi) {
  const H = 58, h = rows.length * H + 34;
  return `<svg viewBox="0 0 560 ${h}" role="img" aria-label="${rows.map((r) => `${r.label}: ${r.n ? fix(r.mean) : "no answers"}`).join(", ")}">
    ${[1, 2, 3, 4, 5].map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="4" y2="${h - 34}" class="cg"/><text x="${x(v)}" y="${h - 16}" text-anchor="middle" class="ct">${v}</text>`).join("")}
    <text x="${X0}" y="${h - 1}" class="ct">${lo}</text><text x="${X1}" y="${h - 1}" text-anchor="end" class="ct">${hi}</text>
    ${rows.map((r, i) => {
      const y = i * H + H / 2 + 2, me = mine?.find((m) => m.c === r.c)?.each[0];
      return `<g><text x="0" y="${y + 5}" class="cl">${r.label}</text>${r.each.map((v, k) => `<circle cx="${x(v)}" cy="${y + jit(k + 1)}" r="4" class="cp"/>`).join("")}
        ${r.lo != null ? `<line x1="${x(r.lo)}" x2="${x(r.hi)}" y1="${y}" y2="${y}" class="ci"/>` : ""}
        ${r.n ? `<circle cx="${x(r.mean)}" cy="${y}" r="8" class="cm"/><text x="${X1 + 28}" y="${y + 5}" class="cv">${fix(r.mean)}</text>` : ""}
        ${me ? `<circle cx="${x(me)}" cy="${y}" r="12" class="cy"/><text x="${x(me)}" y="${y - 16}" text-anchor="middle" class="ct">You</text>` : ""}
        <rect x="0" y="${y - H / 2}" width="560" height="${H}" fill="transparent" data-tip="${r.n ? `${r.label}: ${fix(r.mean)} on average, ${fmtN(r.n)} ${r.n === 1 ? "person" : "people"}${r.lo != null ? `, 95% interval ${fix(r.lo)} to ${fix(r.hi)}` : ""}` : `${r.label}: no answers yet`}" tabindex="0"/></g>`;
    }).join("")}</svg>`;
}
const table = (head, rows) => `<details class="ch-t"><summary>Table</summary><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join("")}</tr>`).join("")}</tbody></table></details>`;

export function rating(title, sessions, me, part, measure, lo, hi) {
  const rows = byCondition(sessions, part, measure), own = me ? byCondition([me], part, measure) : null;
  return `<figure class="ch"><figcaption>${title}</figcaption>${dots(rows, own, lo, hi)}${table(["", "People", "Average", "95% interval"], rows.map((r) => [r.label, r.n, r.n ? r.mean.toFixed(2) : "", r.lo != null ? `${r.lo.toFixed(2)} to ${r.hi.toFixed(2)}` : "From 5 people"]))}</figure>`;
}

export function bars(title, sessions, list, get, me) {
  const rows = share(sessions, list, get), n = sessions.length, own = me ? [].concat(get(me)) : [];
  return `<figure class="ch"><figcaption>${title}</figcaption><div class="ch-b">${rows.map((r) => `<div data-tip="${r.label}: ${fmtN(r.n)} of ${fmtN(n)} people" tabindex="0"><span>${r.label}${own.includes(r.k) ? " <em>You</em>" : ""}</span><i><b style="width:${n ? (r.n / n) * 100 : 0}%${r.n ? "" : ";min-width:0"}"></b></i><strong>${n ? Math.round((r.n / n) * 100) : 0}%</strong></div>`).join("")}</div>${table(["", "People", "Share"], rows.map((r) => [r.label, r.n, n ? Math.round((r.n / n) * 100) + "%" : ""]))}</figure>`;
}

// One tooltip for every chart: hover, tap or keyboard focus.
export function tips(root) {
  const tip = document.createElement("div");
  tip.className = "ch-tip";
  tip.setAttribute("role", "status");
  root.append(tip);
  const show = (el) => {
    tip.textContent = el?.dataset.tip || "";
    tip.classList.toggle("on", !!el);
    if (!el) return;
    const r = el.getBoundingClientRect(), b = root.getBoundingClientRect();
    const w = tip.offsetWidth;
    tip.style.transform = `translate(${Math.max(0, Math.min(b.width - w, r.left - b.left + r.width / 2 - w / 2))}px, ${r.top - b.top - tip.offsetHeight + 4}px)`;
  };
  const at = (e) => show(e.target.closest?.("[data-tip]"));
  root.addEventListener("pointerover", at);
  root.addEventListener("focusin", at);
  root.addEventListener("pointerleave", () => show(null));
  root.addEventListener("focusout", () => show(null));
}
