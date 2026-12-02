// Checks every report's pin against the place written on it, so a pin in the wrong place gets noticed.
//
//   node scripts/checkpins.mjs [site]      site defaults to the local dev server, http://localhost:8080
//
// For each report it asks OpenStreetMap (Nominatim) what state the pin is in, and where the written
// place is. A report is flagged when the pin's state isn't the written one and the written place is far
// from the pin, or the note gives coordinates more than 1 km from the pin. Notes that only name a nearby
// landmark ("beside Cloudnine Hospital") still need reading by a person. It only reads; fixes go in js/data/pinfixes.js. Nominatim allows one request a second.
import { FIXES } from "../js/data/pinfixes.js";

const site = (process.argv[2] || "http://localhost:8080").replace(/\/$/, "");
const UA = { "User-Agent": "dumpspot-pin-check/1.0", "Accept-Language": "en" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const km = (a, b) => {
  const R = 6371, d = (x) => (x * Math.PI) / 180;
  const h = Math.sin(d(b.lat - a.lat) / 2) ** 2 + Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(d(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const norm = (s) => (s || "").toLowerCase().replace(/[^a-z]/g, "").replace(/^nct(of)?/, "").replace("tamilnadu", "tamilnadu");
const STATE_ALIASES = { newdelhi: "delhi", nationalcapitalterritoryofdelhi: "delhi", bengaluru: "karnataka", bangalore: "karnataka", tamilnadu: "tamilnadu" };
const st = (s) => STATE_ALIASES[norm(s)] || norm(s);

async function nominatim(path) {
  await wait(1100);
  const r = await fetch(`https://nominatim.openstreetmap.org/${path}`, { headers: UA });
  return r.ok ? r.json() : null;
}

const res = await fetch(`${site}/sb/rest/v1/reports?select=id,lat,lng,specific,area,state,notes&order=ts.desc`);
if (!res.ok) throw new Error(`Couldn't read reports from ${site}: ${res.status}`);
const rows = await res.json();
let bad = 0;
for (const r of rows) {
  const fix = FIXES[r.id];
  const pin = fix ? { lat: fix.lat, lng: fix.lng } : { lat: r.lat, lng: r.lng };
  const rev = await nominatim(`reverse?lat=${pin.lat}&lon=${pin.lng}&format=json&zoom=10`);
  const pinState = rev?.address?.state || rev?.address?.country || "?";
  // Most specific first: the street with its area, then the first part of the street, then just the area.
  const typedCoords = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(r.specific.trim());
  const first = r.specific.split(",").slice(0, 2).join(",");
  const tries = [...new Set([typedCoords ? "" : `${first}, ${r.area}`, typedCoords ? "" : first, `${r.area}, ${r.state}`, r.area].filter((q) => q && q.replace(/[^a-z]/gi, "").length > 3))];
  let said = null, words = "";
  for (const q of tries) {
    const fwd = await nominatim(`search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=in`);
    if (fwd?.[0]) {
      said = { lat: +fwd[0].lat, lng: +fwd[0].lon };
      words = q;
      break;
    }
  }
  if (typedCoords) [said, words] = [{ lat: +r.specific.split(",")[0], lng: +r.specific.split(",")[1] }, r.specific];
  // Coordinates in the note are the reporter's own word for where it is.
  const inNote = [...(r.notes || "").matchAll(/(-?\d{1,2}\.\d{4,})\s*,\s*(-?\d{1,3}\.\d{4,})/g)].map((m) => ({ lat: +m[1], lng: +m[2] }));
  const noteOff = inNote.length ? Math.min(...inNote.map((c) => km(pin, c))) : null;
  const off = said ? km(pin, said) : null;
  const wrongState = st(pinState) !== st(r.state);
  const far = off != null && off > 30;
  const flag = (far && (wrongState || off > 100)) || (noteOff != null && noteOff > 1);
  if (flag) bad++;
  console.log(`${flag ? "CHECK" : "ok   "} ${r.id}${fix ? " (fixed)" : ""}  pin in ${pinState}; written "${words.slice(0, 60)}"${off != null ? `, ${off.toFixed(0)} km from the pin` : ", not found by name"}${wrongState ? `, written state "${r.state}"` : ""}${noteOff != null ? `, ${noteOff.toFixed(1)} km from coordinates in the note` : ""}`);
}
console.log(`\n${rows.length} reports, ${bad} to check.`);
process.exitCode = bad ? 1 : 0;
