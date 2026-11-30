/* ---------------------------------------------------------------- 0.5: Home, Explore, DNA matches, card views, recent people in the menu */

/* ---- shared bits: pills for a person, a person card, the list/cards switch */
function personPills(n) {
  const side = fam.side.get(n.path), out = [];
  if (fam.main === n) out.push(`<span class="pill main">Main</span>`);
  if (side === "paternal") out.push(`<span class="pill pat">Paternal</span>`);
  if (side === "maternal") out.push(`<span class="pill mat">Maternal</span>`);
  if (side === "both") out.push(`<span class="pill both">Both sides</span>`);
  if (!side && fam.main !== n && fam.mainComp !== null && fam.comp.get(n.path) !== fam.mainComp) out.push(`<span class="pill" title="Not connected to the main person">Loose</span>`);
  if (isMatch(n)) out.push(`<span class="pill dna">🧬 ${esc(n.props.cM)} cM</span>`);
  else if (fam.connector.has(n.path)) out.push(`<span class="pill link">Connector</span>`);
  if (isThread(n)) out.push(`<span class="pill thread" title="${esc(n.props.thread)}">Loose thread</span>`);
  if (String(n.props.emigrated || "").trim()) out.push(`<span class="pill emig">✈ ${esc(n.props.emigrated)}</span>`);
  const d = dotsHtml(n); if (d) out.unshift(`<span class="gdots">${d}</span>`);
  return out.join(" ");
}
function personCard(n, extra = "") {
  return `<div class="pcard" data-open="${esc(n.path)}" title="Open ${esc(nameOf(n))} in the tree">
    <div class="nm">${esc(nameOf(n))}</div><div class="muted" style="font-size:.8rem">${esc(lifeOf(n))}${n.props.birthPlace ? " · " + esc(n.props.birthPlace) : ""}</div>
    <div class="pills" style="margin-top:5px">${personPills(n)}</div>${extra ? `<div style="margin-top:6px;font-size:.82rem">${extra}</div>` : ""}</div>`;
}
const viewOf = page => (state.views && state.views[page]) || (page === "people" || page === "ancestry" || page === "dna" ? "list" : "cards");
function viewToggle(page) {
  return `<div class="seg viewseg" style="float:right"><button data-viewset="${page}:list" aria-pressed="${viewOf(page) === "list"}" title="Show as a list">☰ List</button><button data-viewset="${page}:cards" aria-pressed="${viewOf(page) === "cards"}" title="Show as cards">▦ Cards</button></div>`;
}
/* clicks on cards, list rows and the view switch, for any page */
function wirePage(el) {
  for (const b of el.querySelectorAll("[data-viewset]")) b.addEventListener("click", () => { const [p, v] = b.dataset.viewset.split(":"); state.views[p] = v; saveSettings(); render(); });
  for (const c of el.querySelectorAll("[data-open]")) c.addEventListener("click", e => { if (e.target.closest("button, a, input")) return; openPerson(c.dataset.open, true); });
}

/* ---- recent people, in the lower part of the left-hand menu (as in Horizons) */
function renderRecentNav() {
  const list = state.recent.map(p => vault.notes.get(p)).filter(Boolean);
  $("recentNav").innerHTML = `<div class="navhd">Recent</div>` + (list.length ? list.map(n => `<button data-recentp="${esc(n.path)}" title="${esc(nameOf(n) + " " + lifeOf(n))}"><span class="rdot ${esc(fam.side.get(n.path) || (fam.main === n ? "main" : ""))}"></span><span class="rnm">${esc(nameOf(n))}</span><span class="ryr">${esc(yearOf(n.props.born))}</span></button>`).join("") : `<div class="muted" style="font-size:.8rem;padding:4px 10px">People you look at show up here.</div>`);
  for (const b of $("recentNav").querySelectorAll("[data-recentp]")) b.addEventListener("click", () => openPerson(b.dataset.recentp, true));
}

/* ---- search: the number of hits first, then the people with their pills */
function searchHits(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return notesOf("person").filter(p => { const s = `${p.name} ${p.props.birthPlace || ""}`.toLowerCase(); return words.every(w => s.includes(w)); }).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}
function showSearchDrop() {
  const drop = $("searchDrop"), q = $("search").value.trim();
  if (!q) { drop.hidden = true; return; }
  const hits = searchHits(q), rows = hits.slice(0, 12);
  drop.innerHTML = `<div class="hd" id="searchCount">${hits.length === 0 ? "No one matches" : `${hits.length.toLocaleString()} ${hits.length === 1 ? "person matches" : "people match"}`} “${esc(q)}”</div>`
    + rows.map((p, i) => `<button data-sp="${esc(p.path)}" class="${i === 0 ? "on" : ""}"><b>${esc(nameOf(p))}</b> <span class="muted">${esc(lifeOf(p))} ${esc(p.props.birthPlace || "")}</span><div class="pills" style="margin-top:3px">${personPills(p)}</div></button>`).join("")
    + (hits.length > rows.length ? `<button id="searchAll" class="more">Show all ${hits.length.toLocaleString()} on the People page →</button>` : "");
  drop.hidden = false;
  for (const b of drop.querySelectorAll("[data-sp]")) b.addEventListener("mousedown", e => { e.preventDefault(); drop.hidden = true; $("search").value = ""; openPerson(b.dataset.sp, true); });
  const all = $("searchAll"); if (all) all.addEventListener("mousedown", e => { e.preventDefault(); drop.hidden = true; state.peopleQ = q; setPage("people"); });
}

/* ---- People: list or cards */
function renderPeople() {
  const q = (state.peopleQ || "").trim();
  const people = q ? searchHits(q) : notesOf("person").slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const shown = people.slice(0, viewOf("people") === "cards" ? 300 : 500);
  const nm = n => n ? esc(nameOf(n)) : "";
  const body = $("peopleBody");
  body.innerHTML = `${viewToggle("people")}<h2 style="margin-top:0">People</h2>
    <p><input id="peopleQ" value="${esc(q)}" placeholder="Filter by name or place…" style="width:320px;padding:6px 9px;border:1px solid var(--border);border-radius:8px"> <span class="muted" id="peopleCount">${people.length.toLocaleString()} ${people.length === 1 ? "person" : "people"}${q ? ` match “${esc(q)}”` : ""}${people.length > shown.length ? ` – the first ${shown.length} are shown` : ""}</span></p>
    ${viewOf("people") === "cards" ? `<div class="cards">${shown.map(p => personCard(p)).join("")}</div>`
    : `<table class="list"><thead><tr><th>Name</th><th>Born</th><th>Birth place</th><th>Died</th><th>Father</th><th>Mother</th><th></th></tr></thead><tbody>
    ${shown.map(p => `<tr class="clk" data-open="${esc(p.path)}"><td>${esc(nameOf(p))}</td><td>${esc(p.props.born || "")}</td><td>${esc(p.props.birthPlace || "")}</td><td>${esc(p.props.died || "")}</td><td>${nm(fatherOf(p))}</td><td>${nm(motherOf(p))}</td><td>${personPills(p)}</td></tr>`).join("")}
    </tbody></table>`}`;
  wirePage(body);
  const inp = $("peopleQ");
  inp.addEventListener("input", () => { state.peopleQ = inp.value; clearTimeout(state.peopleT); state.peopleT = setTimeout(() => { renderPeople(); const i = $("peopleQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); });
}

/* ---- Home: what the case holds, at a glance */
function renderHome() {
  const people = notesOf("person"), main = mainPerson(), c = caseNote(), pc = pillCounts().c, matches = people.filter(isMatch);
  const placed = matches.filter(m => fam.mainComp !== null && fam.comp.get(m.path) === fam.mainComp).length;
  const threads = people.filter(p => isThread(p) && !/connected/i.test(p.props.thread)).length;
  const tile = (n, label, title, go) => `<div class="stat${go ? " go" : ""}" title="${esc(title)}"${go ? ` data-goto="${go}"` : ""}><b>${typeof n === "number" ? n.toLocaleString() : n}</b><span>${esc(label)}</span></div>`;
  const todos = openTodos(), logs = notesOf("log").sort((a, b) => String(b.props.date || "").localeCompare(String(a.props.date || "")) || b.name.localeCompare(a.name)).slice(0, 5);
  const added = people.filter(p => !p.props.gedcomId && createdOf(p)).sort((a, b) => createdOf(b).localeCompare(createdOf(a))).slice(0, 8);
  if (!people.length) {
    $("homeBody").innerHTML = `<h2 style="margin-top:0">${esc(c ? (c.props.title || c.name) : vault.root.name)}</h2><div class="box start"><h2>No people yet</h2><p>Start with a GEDCOM file exported from Ancestry or MyHeritage.</p><button class="btn primary" id="impHere">Import GEDCOM</button></div>`;
    $("impHere").addEventListener("click", () => $("gedFile").click());
    return;
  }
  $("homeBody").innerHTML = `<h2 style="margin-top:0">${esc(c ? (c.props.title || c.name) : vault.root.name)}</h2>
    ${c && c.props.question ? `<p style="font-size:1.05rem">${esc(c.props.question)}</p>` : ""}
    <p class="muted">${main ? `Main person: <button class="lnk" data-open="${esc(main.path)}">${esc(nameOf(main))} ${esc(lifeOf(main))}</button>` : `No main person yet – <button class="lnk" id="homeMain">choose one</button>.`}</p>
    <div class="stats" id="stats">
      ${tile(people.length, "people in the vault", "Every person note in this case", "people")}
      ${tile(pc.pat, "on the paternal side", "The father's side: ancestors and everyone descending from them", "")}
      ${tile(pc.mat, "on the maternal side", "The mother's side: ancestors and everyone descending from them", "")}
      ${tile(pc.both, "on both sides", "Related through both the father and the mother", "")}
      ${tile(`${placed}/${matches.length}`, "DNA matches placed in the tree", "DNA matches connected to the main person, out of all DNA matches", "dna")}
      ${tile(pc.conn, "connectors", "People on the line between the main person and a DNA match", "")}
      ${tile(looseSegments().length, "loose segments", "Groups of people not yet connected to the main person", "loose")}
      ${tile(threads, "loose threads open", "People marked as a loose thread that isn't connected yet", "")}
      ${tile(pc.emig, "emigrated", "People marked as emigrated", "")}
      ${tile(main ? depthOf(fatherOf(main)) : "–", "generations, paternal side", "How far back the father's side goes", "")}
      ${tile(main ? depthOf(motherOf(main)) : "–", "generations, maternal side", "How far back the mother's side goes", "")}
      ${tile(missingList().filter(r => r.gaps.length).length, "with missing information", "Gaps for the people who matter most", "missing")}
      ${tile(consistencyList().length, "possible date errors", "Impossible or suspicious dates (the consistency check)", "missing:check")}
      ${tile(ancestryList().length, "not yet on Ancestry", "Added or changed here, still to be entered on Ancestry", "ancestry")}
      ${tile(todos.length, "open to-dos", "Research tasks on people", "")}
      <div class="stat" title="When the vault was last backed up"><b id="homeBackup">…</b><span>last backup</span></div>
    </div>
    <div class="cols">
      <div class="box"><h3 style="margin-top:0">Open to-dos</h3>${todos.length ? `<ul class="plain">${todos.slice(0, 15).map(t => `<li>☐ ${esc(t.text)} <span class="muted">–</span> <button class="lnk" data-open="${esc(t.n.path)}">${esc(nameOf(t.n))}</button></li>`).join("")}</ul>${todos.length > 15 ? `<p class="muted">and ${todos.length - 15} more</p>` : ""}` : `<p class="muted">None. Add to-dos on a person in the tree's panel.</p>`}</div>
      <div class="box"><h3 style="margin-top:0">Latest in the log</h3>${logs.length ? `<ul class="plain">${logs.map(l => `<li><span class="muted">${esc(l.props.date || "")}</span> ${esc(l.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, ""))}${l.props.result ? ` – ${esc(l.props.result)}` : ""}</li>`).join("")}</ul>` : "<p class='muted'>Nothing logged yet.</p>"}
        ${added.length ? `<h3>Added in Gen Assist lately</h3><ul class="plain">${added.map(p => `<li><span class="muted">${esc(createdOf(p))}</span> <button class="lnk" data-open="${esc(p.path)}">${esc(nameOf(p))}</button> ${esc(lifeOf(p))}</li>`).join("")}</ul>` : ""}</div>
    </div>`;
  for (const s of document.querySelectorAll("#homeBody [data-goto]")) s.addEventListener("click", () => { const [p, sub] = s.dataset.goto.split(":"); if (sub) state.missingTab = sub; setPage(p); });
  const hm = $("homeMain"); if (hm) hm.addEventListener("click", chooseMain);
  wirePage($("homeBody"));
  lastBackupOf(vault.root.name).then(last => { const el = $("homeBackup"); if (el) el.textContent = last ? (daysSince(last) === 0 ? "today" : plural(daysSince(last), "day") + " ago") : "never"; });
}

/* ---- Explore: browse every note by kind, as cards or a list, and read any of them */
function renderExplore() {
  const all = allNotes(), kinds = new Map();
  for (const n of all) kinds.set(n.type, (kinds.get(n.type) || 0) + 1);
  const label = t => ({ person: "Persons", source: "Sources", case: "Cases", log: "Log entries" }[t] || t.charAt(0).toUpperCase() + t.slice(1));
  if (!kinds.has(state.exploreType)) state.exploreType = kinds.has("source") ? "source" : [...kinds.keys()][0];
  const q = (state.exploreQ || "").toLowerCase();
  const notes = all.filter(n => n.type === state.exploreType && (!q || (n.name + " " + n.body).toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  const shown = notes.slice(0, 300), snippet = n => esc(String(n.body || "").replace(/[#*>\-\[\]|]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140));
  const body = $("exploreBody");
  body.innerHTML = `${viewToggle("explore")}<h2 style="margin-top:0">Explore</h2>
    <div class="actions" style="margin-bottom:10px">${[...kinds].sort((a, b) => label(a[0]).localeCompare(label(b[0]))).map(([t, c]) => `<button class="btn small" data-kind="${esc(t)}" aria-pressed="${t === state.exploreType}">${esc(label(t))} <span class="muted">${c.toLocaleString()}</span></button>`).join("")}</div>
    <p><input id="exploreQ" value="${esc(state.exploreQ || "")}" placeholder="Search in names and text…" style="width:320px;padding:6px 9px;border:1px solid var(--border);border-radius:8px"> <span class="muted">${notes.length.toLocaleString()} ${notes.length === 1 ? "note" : "notes"}${notes.length > shown.length ? ` – the first ${shown.length} are shown` : ""}</span></p>
    ${!notes.length ? `<p class="muted">No notes of this kind${q ? " match" : ""}.</p>` : viewOf("explore") === "cards"
      ? `<div class="cards">${shown.map(n => `<div class="pcard" data-note="${esc(n.path)}"><div class="nm">${esc(n.name)}</div><div class="muted" style="font-size:.78rem">${esc(n.dirPath || "top of the vault")}</div><div style="font-size:.82rem;margin-top:5px">${snippet(n) || "<span class='muted'>(no text)</span>"}</div></div>`).join("")}</div>`
      : `<table class="list"><thead><tr><th>Note</th><th>Folder</th><th>Starts with</th></tr></thead><tbody>${shown.map(n => `<tr class="clk" data-note="${esc(n.path)}"><td>${esc(n.name)}</td><td class="muted">${esc(n.dirPath)}</td><td style="font-size:.82rem">${snippet(n)}</td></tr>`).join("")}</tbody></table>`}`;
  for (const b of body.querySelectorAll("[data-kind]")) b.addEventListener("click", () => { state.exploreType = b.dataset.kind; renderExplore(); });
  for (const r of body.querySelectorAll("[data-note]")) r.addEventListener("click", () => noteDialog(vault.notes.get(r.dataset.note)));
  const inp = $("exploreQ");
  inp.addEventListener("input", () => { state.exploreQ = inp.value; clearTimeout(state.exploreT); state.exploreT = setTimeout(() => { renderExplore(); const i = $("exploreQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); });
  wirePage(body);
}
/* read any note: its properties (links open the linked note) and its text */
function noteDialog(n) {
  if (!n) return;
  const dlg = $("pickDlg"), val = v => asList(v).map(x => { const t = firstLink(x); const r = t && resolve(t); return r ? `<button class="lnk" data-note="${esc(r.path)}">${esc(r.name)}</button>` : esc(x); }).join(", ");
  const props = Object.entries(n.props).filter(([k, v]) => k !== "type" && asList(v).length && String(asList(v).join("")).trim());
  $("pickBody").innerHTML = `<h2>${esc(n.name)}</h2><p class="muted" style="margin-top:-6px">${esc(n.type)} · ${esc(n.path)}</p>
    ${props.length ? `<table class="list" style="margin-bottom:10px"><tbody>${props.map(([k, v]) => `<tr><td class="muted" style="width:150px">${esc(k)}</td><td>${val(v)}</td></tr>`).join("")}</tbody></table>` : ""}
    <pre class="body" style="max-height:340px;overflow:auto;background:var(--bg);padding:10px;border-radius:8px">${esc(n.body || "(no text)")}</pre>
    <div class="row">${n.type === "person" ? `<button class="btn primary" id="ndTree">Open in the tree</button>` : ""}<button class="btn" id="ndClose">Close</button></div>`;
  $("ndClose").addEventListener("click", () => dlg.close());
  const t = $("ndTree"); if (t) t.addEventListener("click", () => { dlg.close(); openPerson(n.path, true); });
  for (const b of $("pickBody").querySelectorAll("[data-note]")) b.addEventListener("click", () => noteDialog(vault.notes.get(b.dataset.note)));
  if (!dlg.open) dlg.showModal();
}

/* ---- DNA matches (Ancestry's match list): one place for every match */
function dnaRows() {
  return cached("dna", () => {
    const main = mainPerson();
    return notesOf("person").filter(isMatch).map(n => {
      const placed = fam.mainComp !== null && fam.comp.get(n.path) === fam.mainComp;
      const routes = placed && main ? relationship(main, n) : [], fit = placed && main ? cmFit(main, n) : null;
      return { n, cm: parseFloat(String(n.props.cM).replace(",", ".")) || 0, seg: parseFloat(n.props.segments) || 0, placed, side: fam.side.get(n.path) || "",
        common: routes.map(r => r.anc.map(nameOf).join(" & ")).join("; "), rel: routes.length ? relName(routes[0].gA, routes[0].gB, routes[0].half, String(n.props.sex || "").toUpperCase()) : "", fit: fit ? fit.kind : "" };
    });
  });
}
function renderDna() {
  if (state.dnaTab === "shared") return renderShared();
  if (state.dnaTab === "clusters") return renderClusters();
  const { g } = sharedGraph();
  const s = state.dnaSort || { key: "cm", dir: -1 }, q = (state.dnaQ || "").toLowerCase(), groups = state.dnaGroups || new Set();
  let rows = dnaRows().filter(r => (!q || (r.n.name + " " + (r.n.props.dnaUsername || "") + " " + (r.n.props.cluster || "")).toLowerCase().includes(q)) && (!groups.size || groupsOf(r.n).some(g => groups.has(g))));
  const val = r => ({ name: nameOf(r.n), cm: r.cm, seg: r.seg, rel: String(r.n.props.estRelationship || ""), company: String(r.n.props.dnaCompany || ""), cluster: String(r.n.props.cluster || ""), side: r.side, placed: r.placed ? 1 : 0, common: r.common })[s.key];
  rows = rows.slice().sort((a, b) => { const x = val(a), y = val(b); return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * s.dir; });
  const counts = pillCounts().g, labels = groupLabels();
  const th = (k, l) => `<th class="sort" data-sort="${k}" title="Sort by ${esc(l.toLowerCase())}">${esc(l)}${s.key === k ? (s.dir > 0 ? " ▲" : " ▼") : ""}</th>`;
  const fitMark = r => r.fit === "ok" ? `<span title="The cM fits where the match sits in the tree">✓</span>` : r.fit === "warn" ? `<span title="The cM is outside the expected range for where the match sits">⚠</span>` : "";
  const body = $("dnaBody");
  body.innerHTML = `${viewToggle("dna")}<h2 style="margin-top:0">DNA matches</h2>${dnaTabs()}
    <p><input id="dnaQ" value="${esc(state.dnaQ || "")}" placeholder="Filter by name, username or cluster…" style="width:300px;padding:6px 9px;border:1px solid var(--border);border-radius:8px">
    ${Object.keys(GROUP_COLOURS).map(g => `<button class="gpill${groups.has(g) ? " on" : ""}" data-dg="${g}" title="${esc(groupTitle(g))}"><span class="gdot" style="background:${GROUP_COLOURS[g]}"></span>${esc(labels[g] || g)} <span class="muted">${counts[g] || 0}</span></button>`).join("")}
    <span class="muted">${rows.length} of ${dnaRows().length} matches</span></p>
    <details class="box" style="padding:8px 14px"><summary style="cursor:pointer">Name the colour groups</summary>
      <p class="muted" style="font-size:.85rem">Group your matches Leeds-style – e.g. Blue for the cluster that points to one grandparent couple. Set a person's colours in the tree's panel.</p>
      <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">${Object.keys(GROUP_COLOURS).map(g => `<label class="f" style="grid-template-columns:22px 1fr"><span class="gdot" style="background:${GROUP_COLOURS[g]};width:14px;height:14px"></span><input data-glabel="${g}" value="${esc(labels[g] || "")}" placeholder="${g}"></label>`).join("")}</div>
      <div class="actions"><button class="btn primary small" id="saveLabels">Save names</button></div></details>
    ${!rows.length ? `<p class="muted">${dnaRows().length ? "No matches with this filter." : "No DNA matches yet – enter shared cM on a person to make them a match."}</p>` : viewOf("dna") === "cards"
      ? `<div class="cards">${rows.map(r => personCard(r.n, `${esc(r.n.props.estRelationship || "")}${r.n.props.dnaCompany ? " · " + esc(r.n.props.dnaCompany) : ""}<br>${statusHtml(r.n)}${r.placed ? ` ${esc(r.rel)}${r.common ? ` through ${esc(r.common)}` : ""} ${fitMark(r)}` : ""}${g.has(r.n.path) ? `<br><span class="muted">${plural(g.get(r.n.path).size, "shared match")}</span>` : ""}`)).join("")}</div>`
      : `<table class="list"><thead><tr>${th("name", "Name")}${th("cm", "cM")}${th("seg", "Segments")}${th("rel", "Est. relationship")}${th("company", "Company")}${th("cluster", "Cluster")}<th>Groups</th>${th("side", "Side")}${th("placed", "In the tree?")}<th>Shared</th>${th("common", "Common ancestors")}<th>Fit</th></tr></thead><tbody>
        ${rows.map(r => `<tr class="clk" data-open="${esc(r.n.path)}"><td>${esc(nameOf(r.n))}${r.n.props.dnaUsername ? `<div class="muted" style="font-size:.78rem">${esc(r.n.props.dnaUsername)}</div>` : ""}</td><td>${esc(r.n.props.cM)}</td><td>${esc(r.n.props.segments || "")}</td><td>${esc(r.n.props.estRelationship || "")}</td><td>${esc(r.n.props.dnaCompany || "")}</td><td>${esc(r.n.props.cluster || "")}</td><td>${dotsHtml(r.n)}</td><td>${esc(r.side)}</td><td>${statusHtml(r.n)}</td><td>${g.has(r.n.path) ? `<button class="lnk" data-shared="${esc(r.n.path)}" title="See the shared matches">${g.get(r.n.path).size}</button>` : ""}</td><td style="font-size:.82rem">${r.placed ? `${esc(r.rel)}${r.common ? `<br><span class="muted">${esc(r.common)}</span>` : ""}` : ""}</td><td>${fitMark(r)}</td></tr>`).join("")}</tbody></table>`}`;
  wireDnaTabs(body);
  for (const b of body.querySelectorAll("[data-shared]")) b.addEventListener("click", () => { state.dnaTab = "shared"; state.sharedOf = b.dataset.shared; renderDna(); });
  for (const t of body.querySelectorAll("[data-sort]")) t.addEventListener("click", () => { const k = t.dataset.sort; state.dnaSort = { key: k, dir: s.key === k ? -s.dir : (k === "cm" || k === "seg" ? -1 : 1) }; renderDna(); });
  for (const b of body.querySelectorAll("[data-dg]")) b.addEventListener("click", () => { state.dnaGroups = new Set(groups); toggle(state.dnaGroups, b.dataset.dg); renderDna(); });
  $("saveLabels").addEventListener("click", async () => {
    const c = caseNote(); if (!c) { setStatus("Set up the case first.", "warn"); return; }
    const list = [...body.querySelectorAll("[data-glabel]")].map(i => i.value.trim() ? `${i.dataset.glabel}: ${i.value.trim()}` : "").filter(Boolean);
    try { await saveNote(c, { groupLabels: list }); setStatus("The colour group names are saved in the case note.", "ok"); render(); } catch (e) { setStatus(esc(e.message), "err"); }
  });
  const inp = $("dnaQ");
  inp.addEventListener("input", () => { state.dnaQ = inp.value; clearTimeout(state.dnaT); state.dnaT = setTimeout(() => { renderDna(); const i = $("dnaQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); });
  wirePage(body);
}

/* ---- Loose segments: cards that tell where a group came from and whether anyone is working on it */
function segmentInfo(s) {
  const fromGed = s.members.filter(p => p.props.gedcomId).length;
  const origin = fromGed === s.members.length ? "From the GEDCOM import" : fromGed === 0 ? "Added here" : "Partly from the GEDCOM, partly added here";
  const originTitle = fromGed === s.members.length ? "These people came with the imported tree but aren't linked to the main person – a lost connection, or people Ancestry/MyHeritage kept unlinked" : fromGed === 0 ? "People you put in here while investigating" : "";
  const dates = s.members.map(createdOf).filter(Boolean).sort();
  const hunches = s.members.map(p => p.props.hunch).filter(Boolean), threads = s.members.filter(isThread);
  const status = hunches.length || threads.length ? "Being investigated" : "Not looked at";
  return { origin, originTitle, added: dates.length ? (dates[0] === dates[dates.length - 1] ? dates[0] : `${dates[0]} – ${dates[dates.length - 1]}`) : "unknown", status, hunches, threads };
}
function renderLoose() {
  const main = mainPerson(), segs = looseSegments(), body = $("looseBody");
  body.innerHTML = `${main && segs.length ? viewToggle("loose") : ""}<h2 style="margin-top:0">Loose segments</h2>
    <p class="muted">Groups of people who are connected to each other but not (yet) to ${main ? `<b>${esc(nameOf(main))}</b>` : "the main person"}. Groups with DNA matches come first. <b>From the GEDCOM import</b> means the group came with the imported tree (a lost connection); <b>Added here</b> means you put them in while investigating. A group is <b>being investigated</b> when someone in it has a loose-thread status or a hunch.</p>
    ${!main ? `<p class="status warn">Choose the main person first – everything else is measured from them.</p>` : !segs.length ? `<p class="muted">None – everyone is connected to the main person.</p>`
    : viewOf("loose") === "cards" ? `<div class="cards wide">${segs.map(s => { const i = segmentInfo(s); return `<div class="pcard segcard">
        <div class="nm">${esc(s.members.slice(0, 3).map(nameOf).join(", "))}${s.members.length > 3 ? ` +${s.members.length - 3}` : ""}</div>
        <div class="pills" style="margin:5px 0">${s.matches.length ? s.matches.map(m => `<span class="pill dna" title="${esc(nameOf(m))}">🧬 ${esc(m.props.cM)} cM${dotsHtml(m) ? " " + dotsHtml(m) : ""}</span>`).join(" ") : `<span class="pill">No DNA match</span>`}
          <span class="pill ${i.status === "Being investigated" ? "thread" : ""}">${i.status}</span></div>
        <div style="font-size:.82rem"><span title="${esc(i.originTitle)}">${esc(i.origin)}</span> · added ${esc(i.added)} · ${plural(s.members.length, "person")}</div>
        ${i.hunches.length ? `<div style="font-size:.82rem;margin-top:4px">💡 ${esc(i.hunches.join("; "))}</div>` : ""}
        <div class="actions"><button class="btn small primary" data-seg="${s.id}" title="Draw this group on its own in the Family view">Show in tree</button>${s.members.slice(0, 4).map(p => `<button class="lnk" data-segp="${esc(p.path)}" style="font-size:.82rem">${esc(nameOf(p))}</button>`).join(" ")}</div></div>`; }).join("")}</div>`
    : `<table class="list"><thead><tr><th>People</th><th>Size</th><th>DNA matches</th><th>Status</th><th>Came from</th><th>Added</th><th>Hunch</th><th></th></tr></thead><tbody>${segs.map(s => { const i = segmentInfo(s); return `<tr>
        <td>${s.members.slice(0, 4).map(p => `<button class="lnk" data-segp="${esc(p.path)}">${esc(nameOf(p))}</button> <span class="muted">${esc(lifeOf(p))}</span>`).join(", ")}${s.members.length > 4 ? ` <span class="muted">and ${s.members.length - 4} more</span>` : ""}</td>
        <td>${s.members.length}</td><td>${s.matches.map(m => `<span class="pill dna">🧬 ${esc(nameOf(m))} ${esc(m.props.cM)} cM</span>`).join(" ") || "<span class='muted'>–</span>"}</td>
        <td>${esc(i.status)}</td><td style="font-size:.85rem" title="${esc(i.originTitle)}">${esc(i.origin)}</td><td style="font-size:.85rem">${esc(i.added)}</td>
        <td style="font-size:.85rem">${esc(i.hunches.join("; "))}</td><td><button class="btn small" data-seg="${s.id}" title="Draw this group on its own in the Family view">Show in tree</button></td></tr>`; }).join("")}</tbody></table>`}`;
  for (const b of body.querySelectorAll("[data-seg]")) b.addEventListener("click", () => { Object.assign(state, { segment: +b.dataset.seg, link: null, mode: "family", refit: true }); setPage("tree"); });
  for (const b of body.querySelectorAll("[data-segp]")) b.addEventListener("click", () => openPerson(b.dataset.segp, true));
  wirePage(body);
}

/* ---- Not yet on Ancestry: list or cards, with the date each person was added */
function renderAncestry() {
  const list = ancestryList(), body = $("ancestryBody");
  const detail = x => x.kind === "new" ? esc([x.n.props.born && "born " + x.n.props.born, x.n.props.birthPlace, fatherOf(x.n) && "father " + nameOf(fatherOf(x.n)), motherOf(x.n) && "mother " + nameOf(motherOf(x.n))].filter(Boolean).join(" · ")) : x.changes.map(esc).join("<br>");
  const tick = x => `<button class="btn small" data-anc="${esc(x.n.path)}" title="I've entered this on Ancestry – take it off the list">✓ Added to Ancestry</button>`;
  body.innerHTML = `<div class="box" id="ancBox">${list.length ? viewToggle("ancestry") : ""}<h3 style="margin-top:0">Not yet on Ancestry${list.length ? ` (${list.length})` : ""}</h3>
    <p class="muted" style="font-size:.85rem">Ancestry can't take a GEDCOM into an existing tree, so these have to be entered there by hand. Names, dates, places and family links are compared with the GEDCOM import; DNA data and research notes stay in Gen Assist. Tick a person once they're on Ancestry – a later change puts them back on the list.</p>
    ${!list.length ? `<p class="muted">Nothing – Ancestry is up to date with Gen Assist.</p>` : viewOf("ancestry") === "cards"
      ? `<div class="cards">${list.map(x => personCard(x.n, `<b>${x.kind === "new" ? "New in Gen Assist" : "Changed"}</b> · added ${esc(createdOf(x.n) || "date unknown")}<br>${detail(x)}<div class="actions">${tick(x)}</div>`)).join("")}</div>`
      : `<table class="list"><thead><tr><th>Person</th><th>What</th><th>Added</th><th>Details</th><th></th></tr></thead><tbody>${list.map(x => `<tr>
        <td><button class="lnk" data-ancgo="${esc(x.n.path)}">${esc(nameOf(x.n))}</button> <span class="muted">${esc(lifeOf(x.n))}</span></td>
        <td>${x.kind === "new" ? "New in Gen Assist" : "Changed"}</td><td style="font-size:.85rem;white-space:nowrap">${esc(createdOf(x.n) || "–")}</td>
        <td style="font-size:.85rem">${detail(x)}</td><td>${tick(x)}</td></tr>`).join("")}</tbody></table>`}</div>`;
  for (const b of body.querySelectorAll("[data-anc]")) b.addEventListener("click", async () => {
    const n = vault.notes.get(b.dataset.anc); if (!n) return;
    try { b.disabled = true; await markOnAncestry(n); setStatus(`<b>${esc(nameOf(n))}</b> is marked as added to Ancestry.`, "ok"); }
    catch (e) { setStatus(esc(e.message), "err"); }
    render();
  });
  for (const b of body.querySelectorAll("[data-ancgo]")) b.addEventListener("click", () => openPerson(b.dataset.ancgo, true));
  wirePage(body);
}
