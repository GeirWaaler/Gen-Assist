/* ---------------------------------------------------------------- relationships and centimorgans (0.4)
   How two people are related, worked out from their common ancestors, and what shared cM to expect.
   The cM figures are approximate averages and ranges from the Shared cM Project (Blaine Bettinger, v4) –
   rounded, for a first check only. Endogamy (marriages within the parish) and pedigree collapse push the
   numbers up, so a value above the range is flagged as "possible", not "wrong". */

/* key "g1,g2" with g1 <= g2 = generations from each person up to the common ancestor; [average, low, high] */
const CM_FULL = {
  "0,1": [3485, 2376, 3720], "1,1": [2613, 1613, 3488], "0,2": [1754, 984, 2462], "1,2": [1741, 1201, 2282],
  "2,2": [866, 396, 1397], "0,3": [887, 485, 1486], "1,3": [850, 330, 1467], "2,3": [433, 102, 980],
  "3,3": [229, 41, 592], "0,4": [444, 191, 885], "1,4": [420, 120, 1029], "2,4": [221, 33, 471], "3,4": [122, 14, 353],
  "4,4": [73, 0, 234], "2,5": [117, 0, 282], "3,5": [71, 0, 261], "4,5": [48, 0, 192], "5,5": [35, 0, 139],
  "4,6": [34, 0, 167], "5,6": [28, 0, 115], "6,6": [25, 0, 117],
};
const CM_HALF = {
  "1,1": [1759, 1160, 2436], "1,2": [871, 492, 1315], "2,2": [449, 156, 979], "1,3": [431, 125, 765],
  "2,3": [224, 57, 504], "3,3": [120, 10, 325], "2,4": [125, 16, 269], "3,4": [71, 0, 215], "4,4": [48, 0, 173],
  "3,5": [40, 0, 148], "4,5": [30, 0, 126], "5,5": [21, 0, 99],
};
const ORD = n => ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n] || `${n}th`;
const greats = n => n <= 0 ? "" : n === 1 ? "great-" : `${n}× great-`;
/* the name of a relationship, seen from person A (gA generations up) to person B (gB generations up) */
function relName(gA, gB, half, sexB) {
  const h = half ? "half " : "", m = sexB === "M", f = sexB === "F";
  if (gA === 0 && gB === 0) return "the same person";
  if (gB === 0) return gA === 1 ? (m ? "father" : f ? "mother" : "parent") : `${greats(gA - 2)}grand${m ? "father" : f ? "mother" : "parent"}`;
  if (gA === 0) return gB === 1 ? (m ? "son" : f ? "daughter" : "child") : `${greats(gB - 2)}grand${m ? "son" : f ? "daughter" : "child"}`;
  if (gA === 1 && gB === 1) return h + (m ? "brother" : f ? "sister" : "sibling");
  if (gB === 1) return h + greats(gA - 2) + (m ? "uncle" : f ? "aunt" : "aunt/uncle");
  if (gA === 1) return h + greats(gB - 2) + (m ? "nephew" : f ? "niece" : "niece/nephew");
  const deg = Math.min(gA, gB) - 1, rem = Math.abs(gA - gB);
  return `${h}${ORD(deg)} cousin${rem ? ` ${rem === 1 ? "once" : rem === 2 ? "twice" : rem + "×"} removed` : ""}`;
}
const cmFor = (g1, g2, half) => { const k = `${Math.min(g1, g2)},${Math.max(g1, g2)}`; return (half ? CM_HALF[k] : CM_FULL[k]) || null; };

/* every ancestor with its distance(s); a person can be reached along more than one path (pedigree collapse) */
function ancestorDistances(p, max = 12) {
  const out = new Map(), walk = (x, d) => { if (!x || d > max) return; const s = out.get(x); if (s && s.has(d)) return; (s || out.set(x, new Set()).get(x)).add(d); walk(fatherOf(x), d + 1); walk(motherOf(x), d + 1); };
  walk(p, 0);
  return out;
}
/* the routes between two people: one per lowest common ancestor (couple), with the generations on each side */
function relationship(a, b) {
  if (!a || !b) return [];
  if (a === b) return [{ anc: [a], gA: 0, gB: 0, half: false }];
  const da = ancestorDistances(a), db = ancestorDistances(b);
  const common = [...da.keys()].filter(x => db.has(x));
  /* lowest: none of their children is a common ancestor too */
  const lowest = common.filter(x => !childrenOf(x).some(c => db.has(c) && da.has(c)) || x === a || x === b);
  const routes = [], used = new Set();
  for (const x of lowest) {
    if (used.has(x)) continue;
    const gA = Math.min(...da.get(x)), gB = Math.min(...db.get(x));
    /* full relationship when the ancestor's partner is a lowest common ancestor at the same distances */
    const partner = lowest.find(y => y !== x && !used.has(y) && Math.min(...da.get(y)) === gA && Math.min(...db.get(y)) === gB && partnersOf(x).includes(y));
    used.add(x); if (partner) used.add(partner);
    routes.push({ anc: partner ? [x, partner] : [x], gA, gB, half: !partner && gA > 0 && gB > 0 });
  }
  return routes.sort((r, s) => (r.gA + r.gB) - (s.gA + s.gB));
}
function describeRelationship(a, b) {
  const routes = relationship(a, b);
  if (!routes.length) return { routes, text: `${nameOf(b)} and ${nameOf(a)} are not connected in this tree (yet).` };
  const parts = routes.map(r => {
    const via = r.gA && r.gB ? ` through ${r.anc.map(nameOf).join(" & ")}` : "";
    return `${relName(r.gA, r.gB, r.half, String(b.props.sex || "").toUpperCase())}${via}`;
  });
  const exp = expectedCm(routes);
  return { routes, text: `${nameOf(b)} is ${nameOf(a)}'s ${parts[0]}.` + (parts.length > 1 ? ` Also related another way: ${parts.slice(1).join("; ")} (pedigree collapse).` : ""), exp };
}
/* expected shared cM along all routes (more than one route adds up) */
function expectedCm(routes) {
  let avg = 0, lo = 0, hi = 0, known = false;
  for (const r of routes) { const c = cmFor(r.gA, r.gB, r.half); if (c) { avg += c[0]; lo += c[1]; hi += c[2]; known = true; } }
  return known ? { avg, lo, hi: Math.min(hi, 3720) } : null;
}
/* the relationships a shared cM value fits, with rough likelihoods */
function cmCandidates(cm) {
  const v = parseFloat(String(cm).replace(",", "."));
  if (!(v > 0)) return [];
  const rows = [];
  const add = (table, half) => {
    for (const [k, [avg, lo, hi]] of Object.entries(table)) {
      if (v < lo || v > hi) continue;
      const [g1, g2] = k.split(",").map(Number);
      const w = v <= avg ? (v - lo + 1) / (avg - lo + 1) : (hi - v + 1) / (hi - avg + 1);
      const name = g1 === 0 ? `${relName(g2, 0, false)} / ${relName(0, g2, false)}` : relName(g1, g2, half);
      rows.push({ name, avg, lo, hi, w: Math.max(w, 0.02) });
    }
  };
  add(CM_FULL, false); add(CM_HALF, true);
  const sum = rows.reduce((s, r) => s + r.w, 0);
  for (const r of rows) r.pct = Math.round(r.w / sum * 100);
  return rows.sort((a, b) => b.w - a.w).slice(0, 6);
}
/* does a match's cM fit where they sit in the tree, seen from the main person? */
function cmFit(main, match) {
  const v = parseFloat(String(match.props.cM ?? "").replace(",", "."));
  if (!main || !(v > 0) || main === match) return null;
  const d = describeRelationship(main, match);
  if (!d.routes.length) return { kind: "none", text: "Not yet connected to the main person in the tree, so the fit can't be checked." };
  if (!d.exp) return { kind: "none", text: `${d.text} No cM range is known for a relationship this distant.` };
  const { avg, lo, hi } = d.exp;
  const range = `${lo}–${hi} cM (average ${avg})`;
  if (v >= lo && v <= hi) return { kind: "ok", text: `${d.text} Expected ${range}: ${v} cM fits.` };
  if (v > hi) return { kind: "warn", text: `${d.text} Expected ${range}: ${v} cM is higher. Endogamy, a second connection or a closer relationship could explain it.` };
  return { kind: "warn", text: `${d.text} Expected ${range}: ${v} cM is lower – check the placement, or whether it's a half relationship.` };
}
