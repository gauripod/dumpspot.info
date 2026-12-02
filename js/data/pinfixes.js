// Reports whose saved details disagree with themselves. The database is never edited, so the right
// details are kept here and used wherever a report is shown. Find new ones with: node scripts/checkpins.mjs
//
// Where a pin was far from the place the reporter wrote, the written place wins: it's what they meant,
// while those pins were dropped on a map of the whole country. The new spot comes from looking up the
// written place in OpenStreetMap (or from coordinates the reporter gave in the note), and `near` says how
// close that is: "exact", "street", "area" or "town".
// Found and fixed in December 2026.
export const FIXES = {
  // "Yamuna River Bank Dayalbagh Agra". The pin was in Rajasthan, 513 km away. The reporter's note gives
  // the exact spot: "Coordinates of the Yamuna Bank: 27.23567120235744, 77.99921802726313".
  "DS-20260321-202044-5987": { lat: 27.235671, lng: 77.999218, near: "exact", was: "Rajasthan" },
  // "Paanch Kandil", Dhule. The pin was in the sea off Andhra Pradesh, 1,053 km away. Paanch Kandil isn't
  // in OpenStreetMap, so this is the centre of Dhule.
  "DS-20260321-194911-4BE3": { lat: 20.8980, lng: 74.7732, near: "town", was: "the sea off Andhra Pradesh" },
  // "Beside Sri Sri Sakchi Shiv Mandir, Jamshedpur". The pin was in Rajasthan, 1,302 km away.
  "DS-20260321-184438-3A60": { lat: 22.8056, lng: 86.2086, near: "area", was: "Rajasthan" },
  // "Banashankari Main Rd, Banashankari, Bengaluru 560070". The pin was in Maharashtra, 808 km away.
  "DS-20260321-183719-A050": { lat: 12.9278, lng: 77.5566, near: "area", was: "Maharashtra" },
  // The note says "It's literally beside Cloudnine Hospital Sarjapur Road". The pin was in Indiranagar,
  // 6.6 km away. This is that Cloudnine, on the Outer Ring Road by the Sarjapur Road junction.
  "DS-20260321-134242-58F4": { lat: 12.9243, lng: 77.6724, near: "street", was: "Indiranagar, 6.6 km away" },
  // The pin and the street agree (Rafi Marg, New Delhi); only the state was typed as "Germany".
  "DS-20260322-143955-EBA6": { state: "Delhi", area: "New Delhi" },
  // The place was typed as coordinates. They match the pin, in Sakchi, Jamshedpur.
  "DS-20260321-184049-A7F7": { specific: "Sakchi, Jamshedpur" },
};

const KM = { exact: 0, street: 0.3, area: 2, town: 5 };
// A report as it should be shown: the fix applied, and `fixed` saying what changed, for the detail view.
export function applyFix(r) {
  const f = FIXES[r.id];
  if (!f) return r;
  const { near, was, ...fields } = f;
  return { ...r, ...fields, fixed: { near, was, km: KM[near], saved: { lat: r.lat, lng: r.lng, state: r.state, area: r.area, specific: r.specific } } };
}
