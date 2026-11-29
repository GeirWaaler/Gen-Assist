/* ---------------------------------------------------------------- the family model (worked out from the notes, never stored) */
const fam = { children: new Map(), side: new Map(), connector: new Set(), main: null };
const fatherOf = n => { const f = resolveProp(n, "father"); return f && f.type === "person" ? f : null; };
const motherOf = n => { const m = resolveProp(n, "mother"); return m && m.type === "person" ? m : null; };
const partnersOf = n => {
  const out = resolveList(n, "partners").filter(p => p.type === "person");
  /* the other parent of a child counts as a partner too, even if not listed */
  for (const c of childrenOf(n)) { const o = fatherOf(c) === n ? motherOf(c) : fatherOf(c); if (o && !out.includes(o)) out.push(o); }
  for (const p of notesOf("person")) if (p !== n && resolveList(p, "partners").includes(n) && !out.includes(p)) out.push(p);
  return out;
};
const childrenOf = n => fam.children.get(n.path) || [];
const isMatch = n => !!String(n.props.cM ?? "").trim();
const nameOf = n => personDisplayName({ given: n.props.givenName, patronymic: n.props.patronymic, farm: n.props.farmName }) || n.name;
const lifeOf = n => { const b = yearOf(n.props.born) || (n.props.born ? "?" : ""), d = yearOf(n.props.died) || (n.props.died ? "?" : ""); return b || d ? `${b}–${d}` : ""; };
const byBirth = (a, b) => String(yearOf(a.props.born) || "9999").localeCompare(String(yearOf(b.props.born) || "9999")) || nameOf(a).localeCompare(nameOf(b));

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
function buildFamily() {
  fam.children.clear(); fam.side.clear(); fam.connector.clear();
  const people = notesOf("person");
  for (const p of people) for (const par of [fatherOf(p), motherOf(p)]) if (par) { if (!fam.children.has(par.path)) fam.children.set(par.path, []); fam.children.get(par.path).push(p); }
  for (const l of fam.children.values()) l.sort(byBirth);
  const c = caseNote(); fam.main = c ? resolveProp(c, "mainPerson") : null;
  const main = fam.main && fam.main.type === "person" ? fam.main : null;
  if (!main) return;
  /* paternal / maternal: anyone on the father's or mother's side – the ancestors and everyone descending from them */
  const f = fatherOf(main), m = motherOf(main);
  const pat = f ? new Set([f, ...ancestorsOf(f)]) : new Set(), mat = m ? new Set([m, ...ancestorsOf(m)]) : new Set();
  const patAll = new Set([...pat, ...descendantsOf(pat)]), matAll = new Set([...mat, ...descendantsOf(mat)]);
  for (const p of people) {
    if (p === main) continue;
    const a = patAll.has(p) && !pat.has(p) && matAll.has(p) ? "both" : pat.has(p) ? "paternal" : mat.has(p) ? "maternal" : patAll.has(p) && matAll.has(p) ? "both" : patAll.has(p) ? "paternal" : matAll.has(p) ? "maternal" : "";
    if (a) fam.side.set(p.path, a);
  }
  /* connectors: the people on the line between the main person and each DNA match, through their common ancestors */
  const mainUp = new Set([main, ...ancestorsOf(main)]);
  for (const match of people.filter(isMatch)) {
    const up = new Set([match, ...ancestorsOf(match)]);
    const common = [...up].filter(a => mainUp.has(a));
    for (const a of common) {
      const below = descendantsOf(new Set([a]));
      for (const x of up) if (x !== match && (x === a || below.has(x))) fam.connector.add(x.path);
      for (const x of mainUp) if (x !== main && (x === a || below.has(x)) && ancestorsOf(main).has(x)) fam.connector.add(x.path);
    }
  }
}

/* ---------------------------------------------------------------- layouts */
const CARD_W = 210, CARD_H = 74, COL_W = 270, ROW_H = 88, GAP_X = 24, GEN_H = 150;

/* Horizontal: the root on the left, ancestors fanning out to the right */
function layoutPedigree(root, maxGen, folded) {
  const items = [], lines = []; let next = 0;
  const place = (p, gen, role, childItem) => {
    const it = { p, gen, role, x: gen * COL_W, y: 0 };
    items.push(it);
    const showParents = p && gen < maxGen && !folded.has(p.path);
    const par = [];
    if (showParents) {
      const f = fatherOf(p), m = motherOf(p);
      if (f || m || gen < maxGen) { par.push(place(f, gen + 1, "father", it)); par.push(place(m, gen + 1, "mother", it)); }
    }
    it.canFold = p && (fatherOf(p) || motherOf(p)) && gen < maxGen;
    if (par.length) { it.y = (par[0].y + par[par.length - 1].y) / 2; for (const q of par) lines.push({ from: it, to: q, kind: "ped" }); }
    else { it.y = next * ROW_H; next++; }
    it.child = childItem;
    return it;
  };
  place(root, 0, "root", null);
  /* empty slots only one step beyond a known person */
  return { items: items.filter(it => it.p || (it.child && it.child.p)), lines: lines.filter(l => l.to.p || l.from.p), mode: "pedigree" };
}

/* Vertical: a person (and partners) at the top, every descendant below – siblings, cousins and their children */
function layoutFamily(top, maxDepth, folded) {
  const items = [], lines = []; let cursor = 0;
  const seenOnPath = new Set();
  const shift = (node, d) => { node.x += d; for (const k of node.kids) shift(k, d); };
  const place = (p, depth) => {
    const partners = partnersOf(p), w = CARD_W + partners.length * (CARD_W + 8);
    const node = { p, partners, depth, w, kids: [] }, start = cursor;
    const kidsOf = (!folded.has(p.path) && depth < maxDepth && !seenOnPath.has(p)) ? childrenOf(p) : [];
    seenOnPath.add(p);
    node.kids = kidsOf.map(c => place(c, depth + 1));
    seenOnPath.delete(p);
    if (node.kids.length) {
      const first = node.kids[0], last = node.kids[node.kids.length - 1];
      const centre = (first.x + CARD_W / 2 + last.x + CARD_W / 2) / 2;
      node.x = centre - w / 2;
      if (node.x < start) { const d = start - node.x; shift(node, d); cursor += d; }
      cursor = Math.max(cursor, node.x + w + GAP_X);
    } else { node.x = cursor; cursor += w + GAP_X; }
    node.canFold = childrenOf(p).length > 0 && depth < maxDepth;
    return node;
  };
  const rootNode = place(top, 0);
  const emit = node => {
    const y = node.depth * GEN_H;
    const it = { p: node.p, x: node.x, y, canFold: node.canFold, role: node.depth === 0 ? "top" : "" };
    items.push(it);
    node.partners.forEach((q, i) => { const pi = { p: q, x: node.x + (i + 1) * (CARD_W + 8), y, partner: true }; items.push(pi); lines.push({ from: it, to: pi, kind: "partner" }); });
    for (const k of node.kids) { const ki = emit(k); lines.push({ from: it, to: ki, kind: "desc", partner: partnerFor(node, k.p, it) }); }
    return it;
  };
  const partnerFor = (node, child, it) => { const o = fatherOf(child) === node.p ? motherOf(child) : fatherOf(child); const i = node.partners.indexOf(o); return i >= 0 ? i : -1; };
  emit(rootNode);
  return { items, lines, mode: "family" };
}

/* ---------------------------------------------------------------- drawing */
function cardHtml(it) {
  if (!it.p) {
    const role = it.role === "father" ? "father" : "mother";
    return `<div class="card empty" style="left:${it.x}px;top:${it.y}px" data-add="${role}" data-child="${esc(it.child.p.path)}" title="Add the ${role} of ${esc(nameOf(it.child.p))} – a new person or one already in the vault">＋ Add ${role}</div>`;
  }
  const n = it.p, side = fam.side.get(n.path) || "", main = fam.main === n;
  const pills = [];
  if (main) pills.push(`<span class="pill main" title="The main person of this case">Main</span>`);
  if (side === "paternal") pills.push(`<span class="pill pat" title="On the main person's father's side">Paternal</span>`);
  if (side === "maternal") pills.push(`<span class="pill mat" title="On the main person's mother's side">Maternal</span>`);
  if (side === "both") pills.push(`<span class="pill both" title="Related through both the father's and the mother's side">Both sides</span>`);
  if (isMatch(n)) pills.push(`<span class="pill dna" title="DNA match – shared cM and estimated relationship">🧬 ${esc(n.props.cM)} cM${n.props.estRelationship ? " · " + esc(n.props.estRelationship) : ""}</span>`);
  else if (fam.connector.has(n.path)) pills.push(`<span class="pill link" title="Connector – on the line between the main person and a DNA match">Connector</span>`);
  if (String(n.props.thread || "").trim()) pills.push(`<span class="pill thread" title="Loose thread: ${esc(n.props.thread)}">Loose thread</span>`);
  if (String(n.props.emigrated || "").trim()) pills.push(`<span class="pill emig" title="Emigrated: ${esc(n.props.emigrated)}">✈ ${esc(n.props.emigrated)}</span>`);
  if (it.dup) pills.push(`<span class="pill dup" title="Pedigree collapse – this person appears ${it.dup} times in this tree">↺ ×${it.dup}</span>`);
  const place = n.props.birthParish || n.props.birthPlace || "";
  const fold = it.canFold ? `<button class="fold" data-fold="${esc(n.path)}" title="${it.folded ? "Show" : "Hide"} this branch">${it.folded ? "+" : "−"}</button>` : "";
  return `<div class="card sex-${esc(String(n.props.sex || "").toLowerCase())} ${side} ${main ? "is-main" : ""} ${it.partner ? "partner" : ""} ${state.sel === n.path ? "sel" : ""}" style="left:${it.x}px;top:${it.y}px" data-path="${esc(n.path)}" title="${esc(nameOf(n))} – click to see and edit">
    <div class="nm">${esc(nameOf(n))}</div><div class="yrs">${esc(lifeOf(n))}${place ? " · " + esc(place) : ""}</div><div class="pills">${pills.join("")}</div>${fold}</div>`;
}
function linePath(l, mode) {
  const a = l.from, b = l.to;
  if (l.kind === "ped") { const x1 = a.x + CARD_W, y1 = a.y + CARD_H / 2, x2 = b.x, y2 = b.y + CARD_H / 2, mx = (x1 + x2) / 2; return `M${x1},${y1} H${mx} V${y2} H${x2}`; }
  if (l.kind === "partner") { const y = a.y + CARD_H / 2; return `M${a.x + CARD_W},${y} H${b.x}`; }
  const sx = l.partner >= 0 ? a.x + CARD_W + 4 + l.partner * (CARD_W + 8) : a.x + CARD_W / 2, sy = l.partner >= 0 ? a.y + CARD_H / 2 : a.y + CARD_H;
  const x2 = b.x + CARD_W / 2, y2 = b.y, my = a.y + CARD_H + (GEN_H - CARD_H) / 2;
  return `M${sx},${sy} V${my} H${x2} V${y2}`;
}
function renderTree(layout) {
  /* pedigree collapse: the same person drawn more than once */
  const count = new Map(); for (const it of layout.items) if (it.p) count.set(it.p.path, (count.get(it.p.path) || 0) + 1);
  for (const it of layout.items) { if (it.p && count.get(it.p.path) > 1) it.dup = count.get(it.p.path); if (it.p) it.folded = state.folded.has(it.p.path); }
  const maxX = Math.max(0, ...layout.items.map(i => i.x)) + CARD_W + 40, maxY = Math.max(0, ...layout.items.map(i => i.y)) + CARD_H + 40;
  const st = $("stage");
  st.style.width = maxX + "px"; st.style.height = maxY + "px";
  st.innerHTML = `<svg class="lines" width="${maxX}" height="${maxY}">${layout.lines.map(l => `<path class="${l.kind}${l.to.p ? "" : " dashed"}" d="${linePath(l, layout.mode)}"/>`).join("")}</svg>` + layout.items.map(cardHtml).join("");
  state.bounds = { w: maxX, h: maxY };
  applyView();
}

/* ---------------------------------------------------------------- zoom and pan, like an Obsidian canvas */
function applyView() { const v = state.view; $("stage").style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`; $("zoomPct").textContent = Math.round(v.k * 100) + "%"; }
function fitView() {
  const vp = $("viewport").getBoundingClientRect(), b = state.bounds || { w: 1, h: 1 };
  if (vp.width < 50 || vp.height < 50) { state.refit = true; return; }   /* the tree isn't on screen yet – fit when it is */
  const k = Math.min(1.2, Math.max(0.15, Math.min((vp.width - 40) / b.w, (vp.height - 40) / b.h)));
  state.view = { k, x: (vp.width - b.w * k) / 2, y: Math.max(20, (vp.height - b.h * k) / 2) }; applyView();
}
function zoomAt(f, cx, cy) {
  const v = state.view, k = Math.min(2.5, Math.max(0.1, v.k * f));
  v.x = cx - (cx - v.x) * (k / v.k); v.y = cy - (cy - v.y) * (k / v.k); v.k = k; applyView();
}
function centreOn(path) {
  const el = document.querySelector(`#stage .card[data-path="${CSS.escape(path)}"]`); if (!el) return;
  const vp = $("viewport").getBoundingClientRect(), v = state.view;
  v.x = vp.width / 2 - (parseFloat(el.style.left) + CARD_W / 2) * v.k; v.y = vp.height / 2 - (parseFloat(el.style.top) + CARD_H / 2) * v.k; applyView();
}
function wirePanZoom() {
  const vp = $("viewport");
  vp.addEventListener("wheel", e => { e.preventDefault(); const r = vp.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  let drag = null;
  vp.addEventListener("pointerdown", e => { if (e.target.closest(".card")) return; drag = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y }; vp.setPointerCapture(e.pointerId); vp.classList.add("grabbing"); });
  vp.addEventListener("pointermove", e => { if (!drag) return; state.view.x = drag.vx + e.clientX - drag.x; state.view.y = drag.vy + e.clientY - drag.y; applyView(); });
  const end = () => { drag = null; vp.classList.remove("grabbing"); };
  vp.addEventListener("pointerup", end); vp.addEventListener("pointercancel", end);
}
