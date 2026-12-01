// Badges, drawn as die-cut stickers: one ink line, flat colour, a white border. Each picture is the
// thing you did. Not earned yet is the same sticker, faded.
const INK = "#10231a", COB = "#2448d8", SKY = "#9fd3f7", LIL = "#c9d4ff", SUN = "#ffd23f", MINT = "#9be0ad", MOSS = "#1fa34a", NAVY = "#17255f", W = "#fff";
const poly = (n, r, off = 0, inner = r) =>
  Array.from({ length: n * (inner === r ? 1 : 2) }, (_, i, a = ((i / (n * (inner === r ? 1 : 2))) * Math.PI * 2) - Math.PI / 2 + off, q = inner !== r && i % 2 ? inner : r) => `${(50 + Math.cos(a) * q).toFixed(1)},${(50 + Math.sin(a) * q).toFixed(1)}`).join(" ");
const SHAPES = {
  circle: `<circle cx="50" cy="50" r="40"/>`,
  square: `<rect x="13" y="13" width="74" height="74" rx="22"/>`,
  shield: `<path d="M50 9 84 20V50C84 72 68 85 50 92 32 85 16 72 16 50V20Z"/>`,
  hex: `<polygon points="${poly(6, 43)}"/>`,
  sun: `<polygon points="${poly(14, 44, 0, 38)}"/>`,
  tri: `<path d="M50 12 90 82H10Z"/>`,
};
const pin = (x, y, s, f) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0C-8-12-15-19-15-30a15 15 0 1 1 30 0C15-19 8-12 0 0Z" fill="${f}"/><circle cx="${x}" cy="${y - 30 * s}" r="${5 * s}" fill="${W}"/>`;

// shape, ground, drawing (inside a clip of the shape)
const ART = {
  first: ["circle", SKY, `<path d="M0 66Q50 56 100 66V100H0Z" fill="${MINT}"/>${pin(50, 72, 1.35, COB)}`],
  five: ["hex", LIL, [[30, 52, 0.62], [70, 52, 0.62], [38, 78, 0.68], [62, 78, 0.68], [50, 60, 0.8]].map(([x, y, s], i) => pin(x, y, s, i === 4 ? COB : W.replace("#fff", "#7d93f0"))).join("")],
  ten: ["shield", COB, `<text x="50" y="66" text-anchor="middle" font-family="Gloock, Georgia, serif" font-size="46" fill="${W}" stroke="none" letter-spacing="-2">10</text>`],
  shutter: ["square", SUN, `<path d="M36 36l5-8h18l5 8" fill="${NAVY}"/><rect x="23" y="36" width="54" height="36" rx="7" fill="${NAVY}"/><circle cx="50" cy="54" r="13.5" fill="${W}"/><circle cx="50" cy="54" r="8" fill="${SKY}"/><path d="M47 50a5 5 0 0 1 4-1" fill="none" stroke="${W}" stroke-width="2"/><circle cx="69" cy="43" r="2.4" fill="${SUN}" stroke="none"/>`],
  pioneer: ["shield", MINT, `<path d="M0 78 36 50 56 66 72 54 100 78V100H0Z" fill="${MOSS}"/><path d="M47 70V24" fill="none" stroke-width="4"/><path d="M48 25 74 32 48 43Z" fill="${W}"/>`],
  night: ["circle", NAVY, `<path d="M60 24a27 27 0 1 0 15 44A23 23 0 0 1 60 24Z" fill="${SUN}"/>${[[28, 34, 4], [72, 36, 3.2], [24, 62, 2.6]].map(([x, y, r]) => `<path d="M${x} ${y - r * 1.8}L${x + r * 0.5} ${y - r * 0.5} ${x + r * 1.8} ${y} ${x + r * 0.5} ${y + r * 0.5} ${x} ${y + r * 1.8} ${x - r * 0.5} ${y + r * 0.5} ${x - r * 1.8} ${y} ${x - r * 0.5} ${y - r * 0.5}Z" fill="${W}" stroke="none"/>`).join("")}`],
  dawn: ["circle", SKY, `<circle cx="50" cy="60" r="19" fill="${SUN}"/><path d="M50 32V24M29 40l-6-6M71 40l6-6M22 60h-8M78 60h8" fill="none" stroke-width="3.4"/><path d="M0 62H100V100H0Z" fill="${COB}"/><path d="M30 72h22M56 72h14M24 81h14M44 81h30" fill="none" stroke="${W}" stroke-width="3"/>`],
  carto: ["square", MINT, `<path d="M22 32 41 25 59 32 78 25V69L59 76 41 69 22 76Z" fill="${W}"/><path d="M41 25V69M59 32V76" fill="none"/><path d="M29 60Q37 46 47 54T69 42" fill="none" stroke="${COB}" stroke-width="3.2" stroke-dasharray="1 6"/><circle cx="29" cy="60" r="3.6" fill="${COB}" stroke="none"/><circle cx="50" cy="54" r="3.6" fill="${COB}" stroke="none"/><circle cx="70" cy="41" r="3.6" fill="${COB}" stroke="none"/>`],
  collector: ["sun", LIL, `<circle cx="36" cy="38" r="10" fill="${COB}"/><rect x="53" y="28" width="20" height="20" rx="4" fill="${SUN}"/><path d="M33 54 45 74H21Z" fill="${MOSS}"/><path d="M64 53 75 64 64 75 53 64Z" fill="${SKY}"/><circle cx="50" cy="53" r="6" fill="${W}"/>`],
  streak: ["hex", SUN, `${[[25, "#fff"], [43, SKY], [61, COB]].map(([x, f]) => `<path d="M${x + 9} 27 ${x - 3} 53H${x + 5}L${x + 1} 73 ${x + 16} 45H${x + 7}L${x + 12} 27Z" fill="${f}"/>`).join("")}`],
  urgent: ["tri", SUN, `<path d="M45.5 36h9l-2 24h-5Z" fill="${INK}" stroke="none"/><circle cx="50" cy="69" r="4.6" fill="${INK}" stroke="none"/>`],
  botanist: ["circle", W, `<path d="M16 50Q33 27 50 27T84 50Q67 73 50 73T16 50Z" fill="${LIL}"/><circle cx="50" cy="50" r="16" fill="${COB}"/><circle cx="50" cy="50" r="7.5" fill="${INK}" stroke="none"/><circle cx="55" cy="45" r="3.4" fill="${W}" stroke="none"/>`],
};
let uid = 0;
export function badge(k, got = true) {
  const [shape, ground, art] = ART[k], S = SHAPES[shape], id = "bd" + ++uid;
  const tag = S.replace("/>", ` fill="${ground}" stroke="${INK}" stroke-width="2.6"/>`);
  return `<svg viewBox="0 0 100 100" class="bdg ${got ? "" : "faded"}" aria-hidden="true"><defs><clipPath id="${id}">${S}</clipPath></defs><g stroke="#fff" stroke-width="13" fill="#fff" stroke-linejoin="round">${S}</g><g stroke-linejoin="round" stroke-linecap="round">${tag}<g clip-path="url(#${id})" stroke="${INK}" stroke-width="2.4">${art}</g>${S.replace("/>", ` fill="none" stroke="${INK}" stroke-width="2.6"/>`)}</g></svg>`;
}
