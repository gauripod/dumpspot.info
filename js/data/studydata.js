// The study's fixed parts: which real reports it uses, what it varies, and the statistics. No DOM here,
// so it can be checked on its own. Changing anything in this file changes the study: raise VERSION.
export const VERSION = 2;

// Real reports with a working photo, a correct location, and nobody as the subject of the photo.
export const SETS = {
  form: ["DS-20260322-115447-BEB9", "DS-20260322-013139-4769", "DS-20260321-231635-953C", "DS-20260321-200248-D7F4", "DS-20260321-184049-A7F7", "DS-20260321-040747-2E6C"],
  dist: ["DS-20260322-014458-3943", "DS-20260321-202942-CD3B", "DS-20260321-194201-5D7D"],
  crowd: ["DS-20260327-105629-DD54", "DS-20260322-145744-8866", "DS-20260321-134242-58F4"],
  crew: ["DS-20260330-131712-E8CA", "DS-20260327-105629-DD54", "DS-20260322-115447-BEB9", "DS-20260321-231635-953C", "DS-20260321-212630-9EDE", "DS-20260321-202942-CD3B"],
};
export const LEVELS = {
  form: [["photo", "Photo"], ["map", "Map"], ["words", "Words"]],
  dist: [["street", "Your street"], ["walk", "10 minutes away"], ["far", "Across the city"]],
  crowd: [["0", "Nobody"], ["3", "3 people"], ["20", "20 people"]],
  map: [["plain", "Same dots"], ["sized", "Bigger is worse"]],
};
export const WHO = [["city", "The city"], ["dropper", "Whoever dropped it"], ["locals", "People who live there"], ["shops", "Shops nearby"], ["everyone", "Everyone"]];
export const STOP = [["where", "I don't know where to report"], ["nochange", "Nothing would change"], ["time", "It takes too long"], ["notmine", "It isn't my job"], ["trouble", "I'd worry about trouble"], ["nothing", "Nothing would stop me"]];

const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const shuffle = (a, r = rnd) => {
  const o = a.slice();
  for (let i = o.length - 1; i > 0; i--) {
    const j = r(i + 1);
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
};

// Which report is seen under which condition. Each group sees every report once and every condition
// equally often; across the three groups every report is seen under every condition. People are put in
// a group at random, and so is the order, so nothing depends on the device they use.
export function assign(r = rnd) {
  const g = { form: r(3), dist: r(3), crowd: r(3), map: LEVELS.map[r(2)][0] };
  const block = (k) => shuffle(SETS[k].map((id, i) => ({ p: k, r: id, c: LEVELS[k][(i + g[k]) % 3][0] })), r);
  const later = shuffle(["dist", "crowd"], r);
  return { g, trials: [...block("form"), ...block(later[0]), ...block(later[1])] };
}

// ── Checking and counting ────────────────────────────────────────────
const NUM = (n) => typeof n === "number" && Number.isFinite(n);
const MS = (n) => Number.isInteger(n) && n > 0;
const R5 = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
const keys = (l) => l.map((x) => x[0]);
// Anyone can send a row, so only complete, well-formed sessions are counted.
export function valid(d) {
  if (!d || d.v !== VERSION || !Array.isArray(d.trials) || d.trials.length !== 12 || !d.g || !keys(LEVELS.map).includes(d.g.map)) return false;
  if (typeof d.again !== "boolean" || typeof d.seen !== "boolean" || !["phone", "wide"].includes(d.screen) || !MS(d.ms)) return false;
  const seen = new Set();
  for (const t of d.trials) {
    if (!t || !["form", "dist", "crowd"].includes(t.p)) return false;
    const i = SETS[t.p].indexOf(t.r);
    if (i < 0 || seen.has(t.p + t.r) || !Number.isInteger(d.g[t.p]) || d.g[t.p] < 0 || d.g[t.p] > 2 || LEVELS[t.p][(i + d.g[t.p]) % 3][0] !== t.c) return false;
    if (!R5(t.act) || (t.p === "form" && !R5(t.bad)) || !MS(t.ms) || typeof t.ok !== "boolean") return false;
    seen.add(t.p + t.r);
  }
  const c = d.crew;
  if (!c || !NUM(c.lat) || !NUM(c.lng) || !MS(c.ms) || Math.abs(c.lat - 28.6) > 1 || Math.abs(c.lng - 77.2) > 1) return false;
  return keys(WHO).includes(d.who) && Array.isArray(d.stop) && d.stop.length > 0 && d.stop.every((s) => keys(STOP).includes(s)) && new Set(d.stop).size === d.stop.length && typeof d.prior === "boolean";
}
// Only the fields the study records, so nothing extra in a row is ever republished.
export const clean = (d) => ({
  v: d.v, again: d.again, seen: d.seen, screen: d.screen, ms: d.ms,
  g: { form: d.g.form, dist: d.g.dist, crowd: d.g.crowd, map: d.g.map },
  trials: d.trials.map((t) => ({ p: t.p, r: t.r, c: t.c, ...(t.p === "form" ? { bad: t.bad } : {}), act: t.act, ms: t.ms, ok: t.ok })),
  crew: { lat: d.crew.lat, lng: d.crew.lng, ms: d.crew.ms }, prior: d.prior, who: d.who, stop: d.stop,
});
// Counted in the charts: first time, hadn't looked at the results, and not clicked through in a blur.
export const counted = (d) => valid(d) && !d.again && !d.seen && median(d.trials.map((t) => t.ms)) >= 800;
export function median(a) {
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN;
}
const T = [0, 12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05, 2.05, 2.04];
// Mean with a 95% interval (t), shown from 5 people up: below that an interval says little.
export function summary(a) {
  const n = a.length, mean = n ? a.reduce((x, y) => x + y, 0) / n : NaN;
  if (n < 5) return { n, mean, lo: null, hi: null };
  const sd = Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)), h = ((T[n - 1] || 1.96) * sd) / Math.sqrt(n);
  return { n, mean, lo: Math.max(1, mean - h), hi: Math.min(5, mean + h) };
}
// One number per person and condition (their average), so people count equally. Answers given before
// the photo or map had loaded are left out.
export function byCondition(sessions, part, measure) {
  return LEVELS[part].map(([c, label]) => {
    const each = sessions.map((d) => d.trials.filter((t) => t.p === part && t.c === c && t.ok).map((t) => t[measure])).filter((x) => x.length).map((x) => x.reduce((a, b) => a + b, 0) / x.length);
    return { c, label, each, ...summary(each) };
  });
}
export const share = (sessions, list, get) => list.map(([k, label]) => ({ k, label, n: sessions.filter((d) => [].concat(get(d)).includes(k)).length }));
const km = (a, b) => Math.hypot((a.lat - b.lat) * 110.57, (a.lng - b.lng) * 111.32 * Math.cos((28.6 * Math.PI) / 180));
// The point closest to all the reports together (geometric median), for comparison with people's picks.
export function centre(pts) {
  let p = { lat: pts.reduce((s, q) => s + q.lat, 0) / pts.length, lng: pts.reduce((s, q) => s + q.lng, 0) / pts.length };
  for (let i = 0; i < 200; i++) {
    const w = pts.map((q) => 1 / Math.max(0.001, km(p, q))), W = w.reduce((a, b) => a + b, 0);
    p = { lat: pts.reduce((s, q, k) => s + q.lat * w[k], 0) / W, lng: pts.reduce((s, q, k) => s + q.lng * w[k], 0) / W };
  }
  return p;
}
export const meanKm = (p, pts) => pts.reduce((s, q) => s + km(p, q), 0) / pts.length;

// ── Open data ────────────────────────────────────────────────────────
const esc = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const CSV_HEAD = ["session", "version", "counted", "repeat", "saw_results", "screen", "total_seconds", "part", "position", "report", "condition", "how_bad", "would_report", "answer", "lat", "lng", "ms", "loaded"];
export function toCSV(rows) {
  const out = [CSV_HEAD];
  for (const { id, data: d } of rows) {
    if (!valid(d)) continue;
    const pre = [id, d.v, counted(d), !!d.again, !!d.seen, d.screen, Math.round(d.ms / 1000)];
    d.trials.forEach((t, i) => out.push([...pre, t.p, i + 1, t.r, t.c, t.bad ?? "", t.act, "", "", "", t.ms, t.ok]));
    out.push([...pre, "crew", 13, "", d.g.map, "", "", "", d.crew.lat, d.crew.lng, d.crew.ms, ""]);
    out.push([...pre, "prior", 14, "", "", "", "", d.prior ? "yes" : "no", "", "", "", ""]);
    out.push([...pre, "who", 15, "", "", "", "", d.who, "", "", "", ""]);
    out.push([...pre, "stop", 16, "", "", "", "", d.stop.join(" "), "", "", "", ""]);
  }
  return out.map((r) => r.map(esc).join(",")).join("\n") + "\n";
}
