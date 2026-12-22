/* ---------------------------------------------------------------- the family model (worked out from the notes, never stored) */
const fam = { children: new Map(), partnerRev: new Map(), side: new Map(), connector: new Set(), collapse: new Set(), main: null, comp: new Map(), mainComp: null };
const fatherOf = n => { const f = resolveProp(n, "father"); return f && f.type === "person" ? f : null; };
const motherOf = n => { const m = resolveProp(n, "mother"); return m && m.type === "person" ? m : null; };
const childrenOf = n => fam.children.get(n.path) || [];
const partnersOf = n => {
  const out = resolveList(n, "partners").filter(p => p.type === "person");
  for (const p of fam.partnerRev.get(n.path) || []) if (!out.includes(p)) out.push(p);
  /* the other parent of a child counts as a partner too, even if not listed */
  for (const c of childrenOf(n)) { const o = fatherOf(c) === n ? motherOf(c) : fatherOf(c); if (o && !out.includes(o)) out.push(o); }
  return out;
};
const siblingsOf = n => { const s = new Set(); for (const par of [fatherOf(n), motherOf(n)]) if (par) for (const c of childrenOf(par)) if (c !== n) s.add(c); return [...s].sort(byBirth); };
const isMatch = n => !!String(n.props.cM ?? "").trim();
const isThread = n => !!String(n.props.thread ?? "").trim();
const nameOf = n => personDisplayName({ given: n.props.givenName, patronymic: n.props.patronymic, farm: n.props.farmName }) || n.name;
const lifeOf = n => { const b = yearOf(n.props.born) || (n.props.born ? "?" : ""), d = yearOf(n.props.died) || (n.props.died ? "?" : ""); return b || d ? `${b}–${d}` : ""; };
const byBirth = (a, b) => String(yearOf(a.props.born) || "9999").localeCompare(String(yearOf(b.props.born) || "9999")) || nameOf(a).localeCompare(nameOf(b));
const mainPerson = () => fam.main && fam.main.type === "person" ? fam.main : null;

function ancestorsOf(n, max = 40) {
  const out = new Set(), walk = (p, d) => { if (!p || d > max || out.has(p)) return; out.add(p); walk(fatherOf(p), d + 1); walk(motherOf(p), d + 1); };
  walk(fatherOf(n), 1); walk(motherOf(n), 1);
  return out;
}
function descendantsOf(set) {
  const out = new Set(), stack = [...set];
  while (stack.length) { const p = stack.pop(); for (const c of childrenOf(p)) if (!out.has(c)) { out.add(c); stack.push(c); } }
  return out;
}
/* everyone on a parent-path from `from` up to the ancestor `a` (more than one path with pedigree collapse) */
function pathUp(from, a) {
  const memo = new Map(), on = x => {
    if (!x) return false; if (x === a) return true; if (memo.has(x)) return memo.get(x);
    memo.set(x, false); const r = on(fatherOf(x)) | on(motherOf(x)); memo.set(x, !!r); return !!r;
  };
  on(from);
  return [...memo].filter(([, v]) => v).map(([x]) => x).concat(a);
}
function buildFamily() {
  if (fam.version === vault.version && fam.root === vault.root) return;   /* nothing changed since last time */
  fam.version = vault.version; fam.root = vault.root;
  fam.children.clear(); fam.partnerRev.clear(); fam.side.clear(); fam.connector.clear(); fam.collapse.clear(); fam.comp.clear(); fam.mainComp = null;
  const people = notesOf("person");
  for (const p of people) {
    for (const par of [fatherOf(p), motherOf(p)]) if (par) { if (!fam.children.has(par.path)) fam.children.set(par.path, []); fam.children.get(par.path).push(p); }
    for (const q of resolveList(p, "partners")) if (q.type === "person") { if (!fam.partnerRev.has(q.path)) fam.partnerRev.set(q.path, []); fam.partnerRev.get(q.path).push(p); }
  }
  for (const l of fam.children.values()) l.sort(byBirth);
  /* groups of people connected to each other (parents, children, partners) – the main person's group is the tree, the rest are loose segments */
  let id = 0;
  for (const p of people) {
    if (fam.comp.has(p.path)) continue;
    const stack = [p]; fam.comp.set(p.path, id);
    while (stack.length) {
      const x = stack.pop();
      for (const y of [fatherOf(x), motherOf(x), ...childrenOf(x), ...partnersOf(x)]) if (y && !fam.comp.has(y.path)) { fam.comp.set(y.path, id); stack.push(y); }
    }
    id++;
  }
  const c = caseNote(); fam.main = c ? resolveProp(c, "mainPerson") : null;
  const main = mainPerson();
  if (!main) return;
  fam.mainComp = fam.comp.get(main.path);
  /* paternal / maternal: anyone on the father's or mother's side – the ancestors and everyone descending from them */
  const f = fatherOf(main), m = motherOf(main);
  const pat = f ? new Set([f, ...ancestorsOf(f)]) : new Set(), mat = m ? new Set([m, ...ancestorsOf(m)]) : new Set();
  const patAll = new Set([...pat, ...descendantsOf(pat)]), matAll = new Set([...mat, ...descendantsOf(mat)]);
  for (const p of people) {
    if (p === main) continue;
    const a = pat.has(p) && !mat.has(p) ? "paternal" : mat.has(p) && !pat.has(p) ? "maternal" : patAll.has(p) && matAll.has(p) ? "both" : patAll.has(p) ? "paternal" : matAll.has(p) ? "maternal" : "";
    if (a) fam.side.set(p.path, a);
  }
  /* connectors: the people on the line between the main person and each DNA match, through their lowest common ancestors */
  const mainUp = new Set([main, ...ancestorsOf(main)]);
  /* pedigree collapse: ancestors reached along more than one line from the main person (0.5) */
  const paths = new Map([[main, 1]]), countPaths = a => {
    if (paths.has(a)) return paths.get(a);
    paths.set(a, 0); let s = 0; for (const c of childrenOf(a)) if (mainUp.has(c)) s += countPaths(c); paths.set(a, s); return s;
  };
  for (const a of mainUp) if (a !== main && countPaths(a) > 1) fam.collapse.add(a.path);
  for (const match of people.filter(isMatch)) {
    if (match === main || fam.comp.get(match.path) !== fam.mainComp) continue;
    const up = new Set([match, ...ancestorsOf(match)]);
    const common = [...up].filter(a => mainUp.has(a));
    const lowest = common.filter(a => !childrenOf(a).some(ch => up.has(ch) && mainUp.has(ch)));
    for (const a of lowest) { for (const x of pathUp(match, a)) if (x !== match) fam.connector.add(x.path); for (const x of pathUp(main, a)) if (x !== main) fam.connector.add(x.path); }
  }
}

/* ---------------------------------------------------------------- filters (0.4): who to keep, then dim or hide the rest */
/* the pill filters (0.5): each pill is a category; ticking several keeps anyone in any of them */
const PILLS = [
  ["main", "Main", "main", "The main person"], ["pat", "Paternal", "pat", "On the father's side"], ["mat", "Maternal", "mat", "On the mother's side"],
  ["both", "Both sides", "both", "Related through both sides"], ["dna", "DNA match", "dna", "DNA matches – with the line to the main person"],
  ["conn", "Connector", "link", "On the line between the main person and a DNA match"], ["thread", "Loose thread", "thread", "Marked as a loose thread"],
  ["emig", "Emigrated", "emig", "Emigrated"], ["dup", "Same person", "dup", "Ancestors who appear more than once (pedigree collapse)"],
];
function pillTest(k, p) {
  const side = fam.side.get(p.path);
  return k === "main" ? fam.main === p : k === "pat" ? side === "paternal" : k === "mat" ? side === "maternal" : k === "both" ? side === "both"
    : k === "dna" ? isMatch(p) : k === "conn" ? fam.connector.has(p.path) : k === "thread" ? isThread(p) : k === "emig" ? !!String(p.props.emigrated || "").trim()
    : k === "dup" ? fam.collapse.has(p.path) : false;
}
function pillCounts() {
  return cached("pills", () => {
    const c = {}; for (const [k] of PILLS) c[k] = 0; const g = {};
    for (const p of notesOf("person")) { for (const [k] of PILLS) if (pillTest(k, p)) c[k]++; for (const x of groupsOf(p)) g[x] = (g[x] || 0) + 1; }
    return { c, g };
  });
}
/* Birth place as pills (0.9): the commonest birth places among the people the other filters keep,
   so "DNA match + Places" shows which parishes the matches' families come from. NO_PLACE is its own
   pill, so it's always clear how much of the picture is missing. */
const NO_PLACE = "\u2205";          /* the "no place" pill's key – a printable character, because a NUL is rewritten inside an HTML attribute */
const PLACE_PILLS = 10;
function placeLevel() { return state.colourBy === "county" ? "county" : "parish"; }
function placeOf(n) {
  return placeLevel() === "county" ? String(n.props.birthCounty || "").trim()
    : String(n.props.birthParish || n.props.birthPlace || "").trim();
}
/* the people the pills are counted over: what the other filters keep, or everyone */
function placeBase() { return filterKeep(true) || notesOf("person"); }
function placeCounts() {
  const f = state.filters;
  const key = "places|" + placeLevel() + "|" + PILLS.map(([k]) => f[k] ? k : "").join("") + "|" + [...f.groups].sort().join(",") + "|" + f.place.trim().toLowerCase();
  return cached(key, () => {
    const c = new Map(); let none = 0, total = 0;
    for (const p of placeBase()) { total++; const k = placeOf(p); if (!k) { none++; continue; } c.set(k, (c.get(k) || 0) + 1); }
    const top = [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, PLACE_PILLS);
    return { top, none, total, places: c.size };
  });
}
function filterKeep(skipPlaces) {
  const f = state.filters, on = PILLS.map(([k]) => k).filter(k => f[k]), q = f.place.trim().toLowerCase();
  const pl = skipPlaces ? null : f.places;
  if (!on.length && !f.groups.size && !q && !(pl && pl.size)) return null;
  const keep = new Set(), main = mainPerson();
  for (const p of notesOf("person")) {
    if (on.some(k => pillTest(k, p) || (k === "dna" && fam.connector.has(p.path))) || groupsOf(p).some(g => f.groups.has(g))
      || (pl && pl.size && pl.has(placeOf(p) || NO_PLACE))
      || (q && `${p.props.birthPlace || ""} ${p.props.birthParish || ""} ${p.props.birthCounty || ""} ${p.props.birthFarm || ""}`.toLowerCase().includes(q))) keep.add(p);
  }
  if (main) keep.add(main);
  return keep;
}

/* ---------------------------------------------------------------- layouts */
const CARD_W = 236, CARD_H = 74, COL_W = 292, ROW_H = 92, GAP_X = 28, GEN_H = 156;

/* Horizontal: the root on the left, ancestors fanning out to the right */
function layoutPedigree(root, maxGen, folded, keep, hide) {
  const items = [], lines = []; let next = 0;
  const memo = new Map(), upHasKeep = p => {      /* is anyone kept in this person's ancestry (or the person)? */
    if (!p) return false; if (memo.has(p)) return memo.get(p);
    memo.set(p, false); const r = keep.has(p) || upHasKeep(fatherOf(p)) || upHasKeep(motherOf(p)); memo.set(p, r); return r;
  };
  const place = (p, gen, role, childItem) => {
    const it = { p, gen, role, x: gen * COL_W, y: 0, child: childItem };
    items.push(it);
    const par = [];
    if (p && gen < maxGen && !folded.has(p.path)) {
      for (const [q, r] of [[fatherOf(p), "father"], [motherOf(p), "mother"]]) {
        if (hide && keep && !(q && upHasKeep(q))) continue;
        par.push(place(q, gen + 1, r, it));
      }
    }
    it.arrows = p && (fatherOf(p) || motherOf(p)) && gen < maxGen ? { right: true } : null;
    if (par.length) { it.y = (par[0].y + par[par.length - 1].y) / 2; for (const q of par) lines.push({ from: it, to: q, kind: "ped" }); }
    else { it.y = next * ROW_H; next++; }
    return it;
  };
  place(root, 0, "root", null);
  return { items: items.filter(it => it.p || (it.child && it.child.p)), lines: lines.filter(l => l.to.p || l.from.p), mode: "pedigree" };
}

/* Vertical: one or more people (with partners) at the top, every descendant below – siblings, cousins and their children */
function layoutFamily(tops, maxDepth, opts = {}) {
  const { folded = new Set(), hideSibs = new Set(), keep = null, hide = false, x0 = 0 } = opts;
  const items = [], lines = []; let cursor = x0;
  const seenOnPath = new Set();
  const memo = new Map(), downHasKeep = (p, d) => {
    if (memo.has(p)) return memo.get(p);
    memo.set(p, false); const r = keep.has(p) || (d < 40 && childrenOf(p).some(c => downHasKeep(c, d + 1))); memo.set(p, r); return r;
  };
  const shift = (node, d) => { node.x += d; for (const k of node.kids) shift(k, d); };
  const place = (p, depth) => {
    let kids = (!folded.has(p.path) && depth < maxDepth && !seenOnPath.has(p)) ? childrenOf(p) : [];
    if (kids.some(k => hideSibs.has(k.path))) kids = kids.filter(k => hideSibs.has(k.path));   /* siblings folded away */
    if (hide && keep) kids = kids.filter(k => downHasKeep(k, 0));
    let partners = partnersOf(p);
    if (hide && keep) partners = partners.filter(q => keep.has(q) || kids.some(k => fatherOf(k) === q || motherOf(k) === q));
    const w = CARD_W + partners.length * (CARD_W + 10);
    const node = { p, partners, depth, w, kids: [] }, start = cursor;
    seenOnPath.add(p);
    node.kids = kids.map(c => place(c, depth + 1));
    seenOnPath.delete(p);
    if (node.kids.length) {
      const first = node.kids[0], last = node.kids[node.kids.length - 1];
      node.x = (first.x + last.x + CARD_W) / 2 - w / 2;
      if (node.x < start) { const d = start - node.x; shift(node, d); cursor += d; }
      cursor = Math.max(cursor, node.x + w + GAP_X);
    } else { node.x = cursor; cursor += w + GAP_X; }
    node.hasKids = childrenOf(p).length > 0 && depth < maxDepth;
    return node;
  };
  const partnerFor = (node, child) => { const o = fatherOf(child) === node.p ? motherOf(child) : fatherOf(child); return node.partners.indexOf(o); };
  const emit = (node, top) => {
    const y = node.depth * GEN_H;
    const sibs = node.depth > 0 && siblingsOf(node.p).length > 0;
    const it = { p: node.p, x: node.x, y, role: node.depth === 0 ? "top" : "", arrows: { up: true, side: sibs, down: node.hasKids } };
    items.push(it);
    node.partners.forEach((q, i) => { const pi = { p: q, x: node.x + (i + 1) * (CARD_W + 10), y, partner: true, arrows: { up: !!(fatherOf(q) || motherOf(q)) } }; items.push(pi); lines.push({ from: it, to: pi, kind: "partner" }); });
    for (const k of node.kids) { const ki = emit(k); lines.push({ from: it, to: ki, kind: "desc", partner: partnerFor(node, k.p) }); }
    return it;
  };
  for (const t of tops) { emit(place(t, 0)); cursor += GAP_X * 3; }
  return { items, lines, mode: "family" };
}

/* The link between two people, isolated: the common ancestor(s) at the top, one line down to each */
function layoutLink(a, b, route) {
  const items = [], lines = [];
  const top = route.anc, chainA = [], chainB = [];
  const down = (from, anc, g) => { /* the path from `from` up to anc, as a list from the top down */
    const out = []; let x = from;
    for (let i = 0; i < g && x; i++) { out.unshift(x); const f = fatherOf(x), m = motherOf(x); x = f && (f === anc || ancestorDistances(f, g).has(anc)) ? f : m; }
    return out;
  };
  chainA.push(...down(a, top[0], route.gA)); chainB.push(...down(b, top[0], route.gB));
  const colA = 0, colB = Math.max(1, top.length) * (CARD_W + 10) + 60;
  const topX = route.gA && route.gB ? (colA + colB) / 2 - (top.length * (CARD_W + 10) - 10) / 2 : (route.gA ? colA : colB);
  const tops = top.map((p, i) => ({ p, x: topX + i * (CARD_W + 10), y: 0, role: "top" }));
  items.push(...tops);
  if (tops[1]) lines.push({ from: tops[0], to: tops[1], kind: "partner" });
  const chain = (list, x) => { let prev = tops[0]; list.forEach((p, i) => { const it = { p, x, y: (i + 1) * GEN_H }; items.push(it); lines.push({ from: prev, to: it, kind: "desc", partner: prev === tops[0] && tops[1] ? 0 : -1 }); prev = it; }); };
  chain(chainA, route.gA && route.gB ? colA : topX); chain(chainB, route.gA && route.gB ? colB : topX);
  return { items, lines, mode: "link" };
}

/* The fan chart (0.5): ancestors in a half circle around the person, generation by generation */
function renderFan(root, gens) {
  const R0 = 110, W = 120, G = Math.max(2, Math.min(gens, 7)), R = R0 + G * W, cx = R + 20, cy = R + 20, parts = [];
  const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const arc = (r1, r2, a1, a2) => { const [x1, y1] = pt(r1, a1), [x2, y2] = pt(r2, a1), [x3, y3] = pt(r2, a2), [x4, y4] = pt(r1, a2), big = a2 - a1 > Math.PI ? 1 : 0;
    return `M${x1},${y1} L${x2},${y2} A${r2},${r2} 0 ${big} 1 ${x3},${y3} L${x4},${y4} A${r1},${r1} 0 ${big} 0 ${x1},${y1} Z`; };
  const fill = n => state.colourBy !== "side" ? (placeColour(placeKey(n)) || "#ffffff") : ({ paternal: "#e3eef7", maternal: "#f7e6ea", both: "#eee7f6" }[fam.side.get(n.path)] || (fam.main === n ? "#fbefc4" : "#ffffff"));
  const keep = filterKeep(), count = new Map();
  const walk = (n, g, a1, a2) => {
    if (!n || g > G) return;
    count.set(n.path, (count.get(n.path) || 0) + 1);
    const dim = keep && !keep.has(n) ? ' opacity="0.3"' : "", sel = state.sel === n.path ? ' stroke="#4f6b3a" stroke-width="3"' : ' stroke="#d6cfc3"';
    if (g === 0) parts.push(`<g class="fan" data-path="${esc(n.path)}"${dim}><path d="${arc(0.01, R0 - 6, Math.PI, 2 * Math.PI)}" fill="${fill(n)}"${sel}/><text x="${cx}" y="${cy - 50}" text-anchor="middle" font-size="15" font-weight="700">🏠 ${esc(nameOf(n).slice(0, 24))}</text><text x="${cx}" y="${cy - 30}" text-anchor="middle" font-size="12" fill="#776f63">${esc(lifeOf(n))}</text></g>`);
    else {
      const r1 = R0 + (g - 1) * W, r2 = r1 + W - 4, mid = (a1 + a2) / 2, span = (a2 - a1) * (r1 + W / 2);
      const [tx, ty] = pt(r1 + W / 2, mid), deg = mid * 180 / Math.PI, radial = span < 90, rot = deg + 90;
      const nm = nameOf(n), max = radial ? 18 : Math.max(6, Math.floor(span / 7.5));
      parts.push(`<g class="fan" data-path="${esc(n.path)}"${dim}><title>${esc(nm + " " + lifeOf(n))}</title><path d="${arc(r1, r2, a1, a2)}" fill="${fill(n)}"${sel}/>
        <text transform="translate(${tx},${ty}) rotate(${radial ? (deg < 270 ? deg - 180 : deg) : rot})" text-anchor="middle" font-size="${g > 4 ? 10 : 12}"><tspan x="0" dy="-2" font-weight="600">${esc(nm.length > max ? nm.slice(0, max - 1) + "…" : nm)}</tspan><tspan x="0" dy="13" fill="#776f63">${esc(lifeOf(n))}</tspan></text></g>`);
    }
    walk(fatherOf(n), g + 1, a1, (a1 + a2) / 2); walk(motherOf(n), g + 1, (a1 + a2) / 2, a2);
  };
  walk(root, 0, Math.PI, 2 * Math.PI);
  const w = 2 * R + 40, h = R + 40;
  const st = $("stage"); st.style.width = w + "px"; st.style.height = h + "px";
  st.innerHTML = `<svg class="fanchart" width="${w}" height="${h}" font-family="Segoe UI, Roboto, Arial, sans-serif">${parts.join("")}</svg>`;
  state.bounds = { w, h }; state.layout = { items: [], lines: [], mode: "fan" }; state.fanSvg = st.innerHTML;
  applyView();
}

/* ---------------------------------------------------------------- drawing */
const PLACE_COLOURS = ["#f6d7c3", "#cfe5d4", "#d4dcf0", "#f3e1a7", "#e7cfe8", "#c9e6ea", "#f2cdd1", "#dfe8c0", "#e5d8c8", "#cbd8e0", "#f0d9ec", "#d9e7f6"];
function placeKey(n) { return state.colourBy === "county" ? String(n.props.birthCounty || "").trim() : String(n.props.birthParish || n.props.birthPlace || "").trim(); }
function placeColour(key) { if (!key) return ""; let h = 0; for (const ch of key.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PLACE_COLOURS[h % PLACE_COLOURS.length]; }
/* gender icon (0.7): a head-and-shoulders silhouette – blue for men, rust for women, grey when the sex isn't known */
const AVATAR = {
  M: { bg: "#c8dbe5", body: "#3e5677", face: "#7aa6c2", hair: "#3e5677", title: "Man" },
  F: { bg: "#f2d0bd", body: "#a8472c", face: "#d9785a", hair: "#a8472c", title: "Woman" },
  U: { bg: "#e6e2dc", body: "#9a948a", face: "#c2bcb2", hair: "", title: "Sex not known" },
};
function sexOf(n) { const s = String(n.props.sex || "").toUpperCase().slice(0, 1); return s === "M" || s === "F" ? s : "U"; }
function avatarSvg(sex, size, x, y) {
  const a = AVATAR[sex] || AVATAR.U, pos = x === undefined ? "" : ` x="${x}" y="${y}"`;
  const hair = sex === "M" ? `<path d="M14 16C13 9 17 6 22 6C27 6 30 9 29.3 14C27.5 11.6 24.5 10.6 21.5 10.8C18.5 11 16.5 12.5 15.6 17Z" fill="${a.hair}"/>`
    : sex === "F" ? `<circle cx="11.5" cy="13.5" r="4.8" fill="${a.hair}"/><path d="M14 18C12.5 9.5 17 6 22 6C27 6 30 9 29.4 14C27.5 11.4 24 10.4 21 10.8C18.5 11.2 17 13.5 16.5 19Z" fill="${a.hair}"/>` : "";
  return `<svg${pos} width="${size}" height="${size}" viewBox="0 0 40 40"><clipPath id="ga-av"><rect width="40" height="40" rx="6"/></clipPath><g clip-path="url(#ga-av)"><rect width="40" height="40" fill="${a.bg}"/><path d="M3 41C5 31 13 27.5 21 27.5C28 27.5 35 31 37 41Z" fill="${a.body}"/><path d="M17.5 20h7v9h-7z" fill="${a.face}"/><ellipse cx="21.5" cy="15.5" rx="7.5" ry="8.5" fill="${a.face}"/>${hair}</g></svg>`;
}
function avatarHtml(n) { const s = sexOf(n); return `<span class="av" title="${AVATAR[s].title}">${avatarSvg(s, 44)}</span>`; }

function cardHtml(it, keep) {
  if (!it.p) {
    const role = it.role === "father" ? "father" : "mother";
    return `<div class="card empty" style="left:${it.x}px;top:${it.y}px" data-add="${role}" data-child="${esc(it.child.p.path)}" title="Add the ${role} of ${esc(nameOf(it.child.p))} – a new person or one already in the vault">＋ Add ${role}</div>`;
  }
  const n = it.p, side = fam.side.get(n.path) || "", main = fam.main === n, places = state.colourBy !== "side";
  const dim = keep && !keep.has(n) ? " dim" : "";
  const arrows = [];
  if (it.arrows && it.arrows.right) arrows.push(`<button class="arr arr-r" data-foldup="${esc(n.path)}" title="${state.foldedUp.has(n.path) ? "Show" : "Hide"} the ancestors">${state.foldedUp.has(n.path) ? "▸" : "◂"}</button>`);
  if (it.arrows && it.arrows.up) arrows.push(`<button class="arr arr-u" data-up="${esc(n.path)}" title="${it.role === "top" || it.partner ? "Show the ancestors (start the view from the parents)" : "Hide the ancestors (start the view from this person)"}">${it.role === "top" || it.partner ? "▴" : "▾"}</button>`);
  if (it.arrows && it.arrows.side) arrows.push(`<button class="arr arr-s" data-sibs="${esc(n.path)}" title="${state.hideSibs.has(n.path) ? "Show" : "Hide"} the siblings">${state.hideSibs.has(n.path) ? "⋯" : "⇤"}</button>`);
  if (it.arrows && it.arrows.down) arrows.push(`<button class="arr arr-d" data-fold="${esc(n.path)}" title="${state.folded.has(n.path) ? "Show" : "Hide"} the descendants">${state.folded.has(n.path) ? "▾" : "▴"}</button>`);
  if (places) {
    const key = placeKey(n), bg = placeColour(key);
    return `<div class="card place${dim}${state.sel === n.path ? " sel" : ""}${main ? " is-main" : ""}" style="left:${it.x}px;top:${it.y}px;${bg ? `background:${bg}` : ""}" data-path="${esc(n.path)}" title="${esc(nameOf(n))} – born ${esc(n.props.birthPlace || "?")}">${avatarHtml(n)}
      <div class="nm">${main ? `<span class="home-ic" title="The main person">🏠</span>` : ""}${esc(nameOf(n))}</div><div class="yrs">${esc(lifeOf(n))}</div><div class="plc">${esc(key || "place unknown")}</div>${it.dup ? `<span class="pill dup dupc" title="Pedigree collapse – drawn ${it.dup} times">↺ ×${it.dup}</span>` : ""}${arrows.join("")}</div>`;
  }
  const pills = [];
  if (main) pills.push(`<span class="pill main" title="The main person of this case">Main</span>`);
  if (side === "paternal") pills.push(`<span class="pill pat" title="On the main person's father's side">Paternal</span>`);
  if (side === "maternal") pills.push(`<span class="pill mat" title="On the main person's mother's side">Maternal</span>`);
  if (side === "both") pills.push(`<span class="pill both" title="Related through both the father's and the mother's side">Both sides</span>`);
  if (isMatch(n)) pills.push(`<span class="pill dna" title="DNA match – shared cM and estimated relationship">🧬 ${esc(n.props.cM)} cM${n.props.estRelationship ? " · " + esc(n.props.estRelationship) : ""}</span>`);
  else if (fam.connector.has(n.path)) pills.push(`<span class="pill link" title="Connector – on the line between the main person and a DNA match">Connector</span>`);
  if (isThread(n)) pills.push(`<span class="pill thread" title="Loose thread: ${esc(n.props.thread)}">Loose thread</span>`);
  if (String(n.props.emigrated || "").trim()) pills.push(`<span class="pill emig" title="Emigrated: ${esc(n.props.emigrated)}">✈ ${esc(n.props.emigrated)}</span>`);
  if (it.dup) pills.push(`<span class="pill dup" title="Pedigree collapse – this person appears ${it.dup} times in this tree">↺ ×${it.dup}</span>`);
  const dots = dotsHtml(n); if (dots) pills.unshift(`<span class="gdots">${dots}</span>`);
  const place = n.props.birthParish || n.props.birthPlace || "";
  return `<div class="card sex-${esc(String(n.props.sex || "").toLowerCase())} ${side}${main ? " is-main" : ""}${it.partner ? " partner" : ""}${state.sel === n.path ? " sel" : ""}${dim}" style="left:${it.x}px;top:${it.y}px" data-path="${esc(n.path)}" title="${esc(nameOf(n))} – click to see and edit, right-click for more">${avatarHtml(n)}
    <div class="nm">${main ? `<span class="home-ic" title="The main person">🏠</span>` : ""}${esc(nameOf(n))}</div><div class="yrs">${esc(lifeOf(n))}${place ? " · " + esc(place) : ""}</div><div class="pills">${pills.join("")}</div>${arrows.join("")}</div>`;
}
function linePath(l) {
  const a = l.from, b = l.to;
  if (l.kind === "ped") { const x1 = a.x + CARD_W, y1 = a.y + CARD_H / 2, x2 = b.x, y2 = b.y + CARD_H / 2, mx = (x1 + x2) / 2; return `M${x1},${y1} H${mx} V${y2} H${x2}`; }
  if (l.kind === "partner") { const y = a.y + CARD_H / 2; return `M${a.x + CARD_W},${y} H${b.x}`; }
  const sx = l.partner >= 0 ? a.x + CARD_W + 5 + l.partner * (CARD_W + 10) : a.x + CARD_W / 2, sy = l.partner >= 0 ? a.y + CARD_H / 2 : a.y + CARD_H;
  const x2 = b.x + CARD_W / 2, y2 = b.y, my = b.y - (GEN_H - CARD_H) / 2;
  return `M${sx},${sy} V${my} H${x2} V${y2}`;
}
function renderTree(layout, keep) {
  /* pedigree collapse: the same person drawn more than once */
  const count = new Map(); for (const it of layout.items) if (it.p) count.set(it.p.path, (count.get(it.p.path) || 0) + 1);
  for (const it of layout.items) if (it.p && count.get(it.p.path) > 1) it.dup = count.get(it.p.path);
  const minX = Math.min(0, ...layout.items.map(i => i.x));
  if (minX < 0) for (const it of layout.items) it.x -= minX;
  const maxX = Math.max(0, ...layout.items.map(i => i.x)) + CARD_W + 40, maxY = Math.max(0, ...layout.items.map(i => i.y)) + CARD_H + 40;
  const st = $("stage");
  st.style.width = maxX + "px"; st.style.height = maxY + "px";
  st.innerHTML = `<svg class="lines" width="${maxX}" height="${maxY}">${layout.lines.map(l => `<path class="${l.kind}${l.to.p ? "" : " dashed"}${keep && (!keep.has(l.to.p) || !keep.has(l.from.p)) ? " dim" : ""}" d="${linePath(l)}"/>`).join("")}</svg>` + layout.items.map(it => cardHtml(it, keep)).join("");
  state.bounds = { w: maxX, h: maxY }; state.layout = layout;
  applyView();
}

/* ---------------------------------------------------------------- the tree as a picture (0.4): an SVG that opens anywhere and prints sharp */
function treeSvg() {
  const L = state.layout; if (!L) return "";
  if (L.mode === "fan") return state.fanSvg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/<svg([^>]*) width="(\d+)" height="(\d+)"/, (m, a, w, h) => `<svg${a} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="background:#fff"`);
  const b = state.bounds, keep = filterKeep(), x = s => esc(s);
  const fill = n => {
    if (state.colourBy !== "side") return placeColour(placeKey(n)) || "#ffffff";
    const s = fam.main === n ? "main" : fam.side.get(n.path);
    return { main: "#fbefc4", paternal: "#e3eef7", maternal: "#f7e6ea", both: "#eee7f6" }[s] || "#ffffff";
  };
  const stroke = n => { const s = fam.main === n ? "main" : fam.side.get(n.path); return { main: "#b8860b", paternal: "#2f6690", maternal: "#a1445a", both: "#7b5aa6" }[s] || "#c9c2b6"; };
  const cards = L.items.filter(it => it.p).map(it => {
    const n = it.p, op = keep && !keep.has(n) && state.filterMode === "dim" ? ' opacity="0.3"' : "";
    const sub = state.colourBy !== "side" ? placeKey(n) : [lifeOf(n), n.props.birthParish || n.props.birthPlace].filter(Boolean).join(" · ");
    const extra = [isMatch(n) ? `${n.props.cM} cM${n.props.estRelationship ? " · " + n.props.estRelationship : ""}` : "", n.props.emigrated ? "✈ " + n.props.emigrated : ""].filter(Boolean).join("  ");
    return `<g${op}><rect x="${it.x}" y="${it.y}" width="${CARD_W}" height="${CARD_H}" rx="8" fill="${fill(n)}" stroke="#d6cfc3"/><rect x="${it.x}" y="${it.y}" width="5" height="${CARD_H}" rx="2" fill="${stroke(n)}"/>
      ${avatarSvg(sexOf(n), 44, it.x + 10, it.y + 15)}
      <text x="${it.x + 62}" y="${it.y + 22}" font-size="13" font-weight="600">${fam.main === n ? "🏠 " : ""}${x(nameOf(n).slice(0, 24))}</text><text x="${it.x + 62}" y="${it.y + 40}" font-size="11" fill="#776f63">${x(String(sub).slice(0, 28))}</text>
      ${extra ? `<text x="${it.x + 62}" y="${it.y + 58}" font-size="11" fill="#1f7a5c">${x(extra.slice(0, 28))}</text>` : ""}</g>`;
  }).join("");
  const lines = L.lines.filter(l => l.to.p && l.from.p).map(l => `<path d="${linePath(l)}" fill="none" stroke="#a59d90" stroke-width="1.5"${l.kind === "partner" ? ' stroke-dasharray="4 3"' : ""}/>`).join("");
  const c = caseNote(), title = c ? (c.props.title || c.name) : "Genesis";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -40 ${b.w} ${b.h + 40}" width="${b.w}" height="${b.h + 40}" font-family="Segoe UI, Roboto, Arial, sans-serif"><rect x="0" y="-40" width="${b.w}" height="${b.h + 40}" fill="#fff"/><text x="10" y="-14" font-size="16" font-weight="700">${x(title)}</text><text x="${b.w - 10}" y="-14" font-size="11" text-anchor="end" fill="#776f63">Genesis · ${todayISO()}</text>${lines}${cards}</svg>`;
}

/* ---------------------------------------------------------------- zoom and pan, like an Obsidian canvas */
function applyView() { const v = state.view; $("stage").style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`; $("zoomPct").textContent = Math.round(v.k * 100) + "%"; }
function fitView() {
  const vp = $("viewport").getBoundingClientRect(), b = state.bounds || { w: 1, h: 1 };
  if (vp.width < 50 || vp.height < 50) { state.refit = true; return; }   /* the tree isn't on screen yet – fit when it is */
  const k = Math.min(1.6, Math.max(0.12, Math.min((vp.width - 40) / b.w, (vp.height - 40) / b.h)));
  state.view = { k, x: (vp.width - b.w * k) / 2, y: Math.max(20, (vp.height - b.h * k) / 2) }; applyView();
}
function zoomAt(f, cx, cy) {
  const v = state.view, k = Math.min(2.5, Math.max(0.1, v.k * f));
  v.x = cx - (cx - v.x) * (k / v.k); v.y = cy - (cy - v.y) * (k / v.k); v.k = k; applyView();
}
function panBy(dx, dy) { state.view.x += dx; state.view.y += dy; applyView(); }
function centreOn(path) {
  const el = document.querySelector(`#stage .card[data-path="${CSS.escape(path)}"]`); if (!el) return;
  const vp = $("viewport").getBoundingClientRect(), v = state.view;
  v.x = vp.width / 2 - (parseFloat(el.style.left) + CARD_W / 2) * v.k; v.y = vp.height / 2 - (parseFloat(el.style.top) + CARD_H / 2) * v.k; applyView();
}
let spaceDown = false;
function wirePanZoom() {
  const vp = $("viewport");
  /* the wheel pans (Shift: sideways); Ctrl + wheel or a pinch zooms – as in Obsidian */
  vp.addEventListener("wheel", e => {
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) { zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top); return; }
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
    panBy(-dx, -dy);
  }, { passive: false });
  let drag = null;
  vp.addEventListener("pointerdown", e => {
    if (e.button !== 0 && e.button !== 1) return;
    if (e.target.closest(".card, g.fan") && !spaceDown && e.button === 0) return;
    if (e.button === 1) e.preventDefault();
    drag = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y, moved: false }; vp.setPointerCapture(e.pointerId); vp.classList.add("grabbing");
  });
  vp.addEventListener("pointermove", e => { if (!drag) return; state.view.x = drag.vx + e.clientX - drag.x; state.view.y = drag.vy + e.clientY - drag.y; drag.moved = true; applyView(); });
  const end = () => { drag = null; vp.classList.remove("grabbing"); };
  vp.addEventListener("pointerup", end); vp.addEventListener("pointercancel", end);
  window.addEventListener("keydown", e => { if (e.code === "Space" && !typing(e)) { if (!spaceDown) { spaceDown = true; vp.classList.add("space"); } if (state.page === "tree") e.preventDefault(); } });
  window.addEventListener("keyup", e => { if (e.code === "Space") { spaceDown = false; vp.classList.remove("space"); } });
}
const typing = e => { const t = e.target; return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable); };
