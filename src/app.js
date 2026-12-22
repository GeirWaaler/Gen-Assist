/* ---------------------------------------------------------------- app state and start-up */
const SETTINGS_KEY = "ga-settings";
const saved = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); } catch { return {}; } })();
const state = {
  page: "home", mode: "pedigree", gens: saved.gens || 5, depth: saved.depth || 4, top: "", root: "", sel: "",
  folded: new Set(), foldedUp: new Set(), hideSibs: new Set(), view: { x: 20, y: 20, k: 1 }, dirty: false, bounds: null, layout: null,
  filters: { main: false, pat: false, mat: false, both: false, dna: false, conn: false, thread: false, emig: false, dup: false, groups: new Set(), places: new Set(), place: "" },
  filterMode: saved.filterMode || "dim", colourBy: saved.colourBy || "side", showPlaces: !!saved.showPlaces, views: saved.views || {},
  link: null, segment: null, recent: [],
};
const RESCAN_MS = 5 * 60 * 1000;     /* the vault is read again every 5 minutes (changes made in Obsidian) */
let busy = false;
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ gens: state.gens, depth: state.depth, filterMode: state.filterMode, colourBy: state.colourBy, showPlaces: state.showPlaces, views: state.views })); } catch {} }

function show(id, on) { $(id).hidden = !on; }
const PAGES = ["home", "tree", "people", "dna", "explore", "case", "loose", "missing", "ancestry", "about", "settings"];
function setPage(p) {
  state.page = p; closeMenus();
  for (const b of document.querySelectorAll("#menu [data-page]")) b.setAttribute("aria-current", b.dataset.page === p ? "page" : "false");
  for (const x of PAGES) show(x + "View", x === p);
  if (p !== "tree") $("panel").hidden = true;
  if (p === "tree") state.refit = true;           /* every tree you open fills the space (0.5) */
  render();
}

/* ---------------------------------------------------------------- opening a vault */
async function openVault(h, ask) {
  if (vault.opening) return false;                         /* one opening at a time (0.4.1) */
  if (!(await permitted(h, ask))) { showReconnect(h); return false; }
  vault.opening = true;
  try { return await openVaultNow(h); } finally { vault.opening = false; }
}
/* the start page while a vault is read: "Read x of N notes" (0.4.1) */
function showLoading(name) {
  show("startView", true); show("startMain", false); show("reconBox", false); show("loadBox", true);
  for (const id of ["menu", "searchBox", "importBtn", "aiBtn", "reconnectBtn"]) show(id, false);
  for (const v of PAGES) show(v + "View", false);
  $("panel").hidden = true; $("readWarn").hidden = true;
  $("loadName").textContent = name; $("loadBar").style.width = "0"; $("loadText").textContent = "Looking for notes…";
  $("vaultChip").innerHTML = `📁 <b>${esc(name)}</b> · opening…`;
}
function loadProgress(done, total, finding) {
  $("loadText").textContent = finding ? `Found ${total.toLocaleString()} notes so far…` : `Read ${done.toLocaleString()} of ${total.toLocaleString()} notes`;
  $("loadBar").style.width = total ? Math.round(done / total * 100) + "%" : "0";
}
/* the browser wants a click before it gives the folder back: one big button, and any first click does it (0.4.1) */
function showReconnect(h) {
  vault.pending = h;
  show("startView", true); show("startMain", false); show("loadBox", false); show("reconBox", true); show("reconnectBtn", true);
  $("reconName").textContent = h.name; $("reconName2").textContent = h.name;
  $("vaultChip").innerHTML = `📁 <b>${esc(h.name)}</b> – click to reconnect`;
  if (!vault.armed) {
    vault.armed = true;
    const go = e => {
      if (!vault.pending || vault.root === vault.pending || vault.opening) return;
      if (e.target.closest && e.target.closest("#otherVault, #openBtn, #openBtn2, dialog")) return;
      document.removeEventListener("pointerdown", go, true); document.removeEventListener("keydown", go, true); vault.armed = false;
      openVault(vault.pending, true);
    };
    document.addEventListener("pointerdown", go, true); document.addEventListener("keydown", go, true);
  }
}
async function openVaultNow(h) {
  showLoading(h.name);
  vault.root = h; vault.sync = null; vault.notes.clear(); vault.version = (vault.version || 0) + 1;
  Object.assign(state, { sel: "", root: "", top: "", link: null, segment: null });
  state.folded.clear(); state.foldedUp.clear(); state.hideSibs.clear();
  show("reconnectBtn", false);
  await rememberVault(h);
  setStatus("");
  await refresh(true);
  show("loadBox", false); show("startMain", true);
  state.recent = loadRecent();
  let note = "";
  try {
    const wasSetUp = !!caseNote(), added = await ensureFolders();
    await ensureSync();
    if (added.length && wasSetUp) { note = `The vault was missing ${plural(added.length, "folder")} – put back: ${added.map(f => `<b>${esc(f)}</b>`).join(", ")}. Nothing else was changed.`; setStatus(note, "ok"); }
  } catch (e) { setStatus("Couldn't check the vault's folders: " + esc(e.message), "err"); }
  show("startView", false); show("menu", true); show("searchBox", true); show("importBtn", true); show("aiBtn", true); $("panel").hidden = true;
  state.refit = true; setPage(mainPerson() || !notesOf("person").length ? "home" : "tree");
  if (!caseNote()) { $("setupFolder").textContent = h.name; $("sTitle").value = ""; $("sQuestion").value = ""; $("sFor").value = ""; $("setupDlg").showModal(); }
  else await remindBackup(note);
  return true;
}
async function refresh(first, manual) {
  if (first) while (busy || vault.writing) await new Promise(r => setTimeout(r, 50));   /* never skip the first read of a vault */
  if (!vault.root || busy || vault.writing) return;
  busy = true;
  try {
    const changed = await scanVault(first ? loadProgress : null);
    if (!first) { const s = await readSync(); if (s && JSON.stringify(s) !== JSON.stringify(vault.sync)) { vault.sync = s; vault.syncVersion = (vault.syncVersion || 0) + 1; } }
    showReadWarn();
    const bad = [...vault.notes.values()].filter(n => n.error);
    if (first) setStatus(bad.length ? `${plural(bad.length, "note")} couldn't be read: ${bad.slice(0, 5).map(n => `<b>${esc(n.name)}</b> (${esc(n.error)})`).join(", ")}` : "", bad.length ? "warn" : "");
    if ((changed && !state.dirty) || first) render();
    if (manual) setStatus(changed ? `${plural(changed, "note")} changed.` : "No changes.", "ok");
  } catch (e) { setStatus("Couldn't read the vault: " + esc(e.message), "err"); }
  finally { busy = false; }
}
setInterval(() => { if (vault.root && document.visibilityState === "visible") refresh(false); }, RESCAN_MS);

/* Notes that couldn't be read, and a vault with far fewer notes than last time – a warning that stays
   on screen until the next full read, with Try again (0.7.1) */
function showReadWarn() {
  const box = $("readWarn"); if (!box || !vault.root) return;
  const sk = vault.skipped || [], name = vault.root.name, before = lastCount(name), now = vault.found || 0;
  if (!sk.length && now) lastCount(name, now);
  const fewer = before >= 50 && now < before * 0.9;
  if (!sk.length && !fewer) { box.hidden = true; box.innerHTML = ""; return; }
  const parts = [];
  if (sk.length) {
    const notes = sk.filter(s => !s.folder), folders = sk.filter(s => s.folder);
    parts.push(`<b>${[notes.length ? plural(notes.length, "note") : "", folders.length ? plural(folders.length, "folder") : ""].filter(Boolean).join(" and ")} couldn't be read</b> – the counts and lists may be incomplete.
      <span class="muted">${sk.slice(0, 5).map(s => `${esc(s.path)} (${esc(s.why)})`).join(" · ")}${sk.length > 5 ? ` · and ${sk.length - 5} more` : ""}</span>
      <br><span class="muted">Often the files are online-only in OneDrive or Dropbox (right-click the vault folder › <i>Always keep on this device</i>), or another program is using them.</span>`);
  }
  if (fewer) parts.push(`<b>Far fewer notes than last time:</b> ${before.toLocaleString()} then, ${now.toLocaleString()} now. If nothing was deleted, some of the vault may not be reachable – try again.`);
  box.innerHTML = `<div>${parts.join("<br>")}</div><button type="button" id="readAgain" title="Read the whole vault again"><kbd>↻</kbd> Try again</button>`;
  box.hidden = false;
  $("readAgain").onclick = async () => { $("readAgain").disabled = true; $("readAgain").textContent = "Reading…"; await refresh(false, true); render(); };
}

async function renderRecentVaults() {
  const list = await recentVaults();
  $("recentBox").innerHTML = list.length ? `<h3>Recent vaults</h3><div class="picklist">${list.map((v, i) => `<button type="button" data-recent="${i}" title="Open ${esc(v.name)} again">📁 <b>${esc(v.name)}</b> <span class="muted">– opened ${new Date(v.opened).toLocaleDateString()}</span></button>`).join("")}</div>` : "";
  for (const b of document.querySelectorAll("[data-recent]")) b.addEventListener("click", async () => { const v = (await recentVaults())[+b.dataset.recent]; if (v) await openVault(v.handle, true); });
}
async function pickFolder() {
  if (!window.showDirectoryPicker) { setStatus("This browser can't open folders. Use <b>Edge</b> or <b>Chrome</b> on a PC and open this file directly.", "err"); return; }
  try { await openVault(await window.showDirectoryPicker({ id: "gen-assist-vault", mode: "readwrite" }), true); }
  catch (e) { if (e.name !== "AbortError") setStatus("Couldn't open the folder: " + esc(e.message), "err"); }
}

/* ---------------------------------------------------------------- rendering */
function render() {
  if (!vault.root) return;
  buildFamily();
  $("vaultChip").innerHTML = `📁 <b>${esc(vault.root.name)}</b> · ${plural(notesOf("person").length, "person")}`;
  $("vaultChip").title = `The open vault: ${vault.root.name}`;
  const cnt = (id, n) => { $(id).hidden = !n; $(id).textContent = n; };
  cnt("cntAnc", ancestryList().length); cnt("cntLoose", looseSegments().length); cnt("cntMissing", missingList().filter(r => r.gaps.length).length); cnt("cntDna", notesOf("person").filter(isMatch).length);
  renderRecentNav();
  ({ home: renderHome, tree: renderTreeView, people: renderPeople, dna: renderDna, explore: renderExplore, case: renderCase, loose: renderLoose, missing: renderMissing, ancestry: renderAncestry, about: renderAbout, settings: renderSettings })[state.page]();
  if (state.page === "tree" && state.sel && !state.dirty) renderPanel();
}
function renderTreeView() {
  const people = notesOf("person"), empty = $("treeEmpty"), c = caseNote(), main = mainPerson();
  const banner = $("treeBanner"); banner.hidden = true;
  show("gensBox", state.mode === "pedigree" && !state.link); show("topBox", state.mode === "family" && !state.link && !state.segment); show("depthBox", state.mode === "family" && !state.link);
  for (const b of document.querySelectorAll("#modeSeg button")) b.setAttribute("aria-pressed", String(!state.link && b.dataset.mode === state.mode));
  $("modeSeg").querySelector("[data-mode=fan]").setAttribute("aria-pressed", String(!state.link && state.mode === "fan"));
  $("colourBy").value = state.colourBy;
  renderPillBar();
  const keepAll = filterKeep();
  if (!people.length || (!main && !state.segment)) {
    $("stage").innerHTML = ""; state.layout = null; empty.hidden = false;
    empty.innerHTML = !people.length
      ? `<div class="box start"><h2>No people yet</h2><p>Start with a GEDCOM file exported from Ancestry or MyHeritage.</p><button class="btn primary" id="impHere">Import GEDCOM</button></div>`
      : `<div class="box start"><h2>Choose the main person</h2><p>The tree is drawn from the main person's point of view: usually the person whose unknown parent you're looking for, or the one who took the DNA test.</p><button class="btn primary" id="mainHere">Choose the main person</button></div>`;
    const ih = $("impHere"); if (ih) ih.addEventListener("click", () => $("gedFile").click());
    const mh = $("mainHere"); if (mh) mh.addEventListener("click", chooseMain);
    if (!c) empty.innerHTML += `<p class="muted start">No case note yet – <button class="lnk" id="setupHere">set up the case</button>.</p>`;
    const sh = $("setupHere"); if (sh) sh.addEventListener("click", () => { $("setupFolder").textContent = vault.root.name; $("setupDlg").showModal(); });
    return;
  }
  empty.hidden = true;
  let layout, keep = keepAll;
  if (state.link) {
    const a = vault.notes.get(state.link.a), b = vault.notes.get(state.link.b), routes = a && b ? relationship(a, b) : [], r = routes[state.link.r || 0];
    if (!r) { state.link = null; return renderTreeView(); }
    layout = layoutLink(a, b, r); keep = null;
    const exp = expectedCm([r]), d = describeRelationship(a, b);
    banner.hidden = false;
    banner.innerHTML = `<b>The link:</b> ${esc(d.text)} ${exp ? `Expected ${exp.lo}–${exp.hi} cM (average ${exp.avg}).` : ""} ${isMatch(b) ? `<b>${esc(nameOf(b))}</b> shares ${esc(b.props.cM)} cM.` : isMatch(a) ? `<b>${esc(nameOf(a))}</b> shares ${esc(a.props.cM)} cM.` : ""}
      ${routes.length > 1 ? routes.map((x, i) => `<button class="btn small" data-route="${i}" aria-pressed="${i === (state.link.r || 0)}">Route ${i + 1}</button>`).join("") : ""}
      <button class="btn small" id="linkBack" title="Back to the whole tree  [Esc]">Back to the tree</button>`;
    $("linkBack").addEventListener("click", () => { state.link = null; state.refit = true; render(); });
    for (const x of banner.querySelectorAll("[data-route]")) x.addEventListener("click", () => { state.link.r = +x.dataset.route; state.refit = true; render(); });
  } else if (state.segment !== null && state.segment !== undefined) {
    const seg = looseSegments().find(s => s.id === state.segment);
    if (!seg) { state.segment = null; return renderTreeView(); }
    layout = layoutFamily(seg.roots, Math.max(state.depth, 6), { folded: state.folded, hideSibs: state.hideSibs, keep, hide: state.filterMode === "hide" });
    banner.hidden = false;
    banner.innerHTML = `<b>Loose segment:</b> ${plural(seg.members.length, "person")}, not connected to the main person${seg.matches.length ? ` – ${plural(seg.matches.length, "DNA match")}` : ""}. <button class="btn small" id="segBack" title="Back to the whole tree  [Esc]">Back to the tree</button>`;
    $("segBack").addEventListener("click", () => { state.segment = null; state.refit = true; render(); });
  } else if (state.mode === "fan") {
    const root = (state.root && vault.notes.get(state.root)) || main;
    renderFan(root, state.gens - 1);
    if (state.refit || !state.bounds) { state.refit = false; fitView(); }
    return;
  } else if (state.mode === "pedigree") {
    const root = (state.root && vault.notes.get(state.root)) || main;
    layout = layoutPedigree(root, state.gens - 1, state.foldedUp, keep || new Set(), state.filterMode === "hide" && !!keep);
  } else {
    fillTopSelect(main);
    const top = vault.notes.get(state.top) || main;
    layout = layoutFamily([top], state.depth, { folded: state.folded, hideSibs: state.hideSibs, keep, hide: state.filterMode === "hide" });
  }
  renderTree(layout, keep && state.filterMode === "dim" ? keep : null);
  if (state.refit || !state.bounds) { state.refit = false; fitView(); }
}
/* the pill filters with their counts, on top of the tree (0.5) */
function renderPillBar() {
  const { c, g } = pillCounts(), f = state.filters, labels = groupLabels();
  $("pillBar").innerHTML = (state.colourBy !== "side" ? `<span class="muted" style="font-size:.8rem">Colours: same colour = born in the same ${state.colourBy === "county" ? "county" : "parish"} ·</span> ` : "")
    + PILLS.map(([k, label, cls, title]) => `<button class="fpill ${cls}${f[k] ? " on" : ""}" data-pf="${k}" title="${esc(title)} – click to show only these${["pat", "mat", "dna", "conn", "thread"].includes(k) ? `  [${["pat", "mat", "dna", "conn", "thread"].indexOf(k) + 1}]` : ""}" aria-pressed="${!!f[k]}">${k === "dna" ? "🧬 " : k === "emig" ? "✈ " : k === "dup" ? "↺ " : ""}${label} <b>${(c[k] || 0).toLocaleString()}</b></button>`).join("")
    + Object.keys(g).sort().map(x => `<button class="fpill grp${f.groups.has(x) ? " on" : ""}" data-pg="${x}" title="Colour group ${esc(groupTitle(x))}" aria-pressed="${f.groups.has(x)}"><span class="gdot" style="background:${GROUP_COLOURS[x]}"></span>${esc(labels[x] || x)} <b>${g[x]}</b></button>`).join("")
    + `<button class="fpill plc${state.showPlaces ? " on" : ""}" id="placesToggle" aria-pressed="${state.showPlaces}" title="Show a pill for each of the commonest birth places among the people these filters keep – click one to filter on it">📍 Places</button>`
    + (state.showPlaces ? placePillsHtml() : "")
    + `<span class="bar-sep"></span><div class="seg" id="filterMode"><button data-fm="dim" aria-pressed="${state.filterMode === "dim"}" title="Others are faded out">Dim the rest</button><button data-fm="hide" aria-pressed="${state.filterMode === "hide"}" title="Others are left out of the tree  [H]">Hide the rest</button></div>
      <input id="filterPlace" value="${esc(f.place)}" placeholder="Born in…" title="Show only people born in a place, parish or county" style="width:120px">
      ${filterKeep() ? `<button class="lnk" id="filterClear">Clear</button>` : ""}`;
}

/* the birth-place pills (0.9) */
function placePillsHtml() {
  const { top, none, total, places } = placeCounts(), f = state.filters;
  if (!total) return "";
  const lvl = placeLevel();
  const pill = (key, label, n, title) => `<button class="fpill plc${f.places.has(key) ? " on" : ""}" data-pp="${esc(key)}" aria-pressed="${f.places.has(key)}" title="${esc(title)}"><span class="gdot" style="background:${key === NO_PLACE ? "#c9c2b6" : placeColour(key)}"></span>${esc(label)} <b>${n.toLocaleString()}</b></button>`;
  return `<span class="bar-sep"></span><span class="muted" style="font-size:.8rem">Born in (${lvl}):</span>`
    + top.map(([k, n]) => pill(k, k, n, `${n} of these ${total} people were born in ${k} – click to show only them`)).join("")
    + (none ? pill(NO_PLACE, "No place", none, `${none} of these ${total} people have no birth ${lvl} written down – the pills can't say anything about them`) : "")
    + (places > top.length ? `<span class="muted" style="font-size:.8rem" title="Only the ${PLACE_PILLS} commonest are shown – use the Born in… box for the rest">+${places - top.length} more – use Born in…</span>` : "");
}

/* the "From" list in the family view: the main person's ancestors, nearest first */
function fillTopSelect(main) {
  const opts = [], seen = new Set(), walk = (p, d) => {
    if (!p || seen.has(p) || d > 8) return; seen.add(p);
    opts.push({ p, d }); walk(fatherOf(p), d + 1); walk(motherOf(p), d + 1);
  };
  walk(main, 0);
  const gen = d => d === 0 ? "Main person" : d === 1 ? "Parents" : d === 2 ? "Grandparents" : d === 3 ? "Great-grandparents" : `${d - 2}× great-grandparents`;
  if (!state.top || !vault.notes.get(state.top)) { const gp = opts.find(o => o.d === 2) || opts.find(o => o.d === 1) || opts[0]; state.top = gp.p.path; }
  const cur = vault.notes.get(state.top);
  if (cur && !opts.some(o => o.p === cur)) opts.push({ p: cur, d: 99 });
  const groups = new Map(); for (const o of opts) { const g = o.d === 99 ? "Chosen" : gen(o.d); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(o); }
  $("topSel").innerHTML = [...groups].map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(o => `<option value="${esc(o.p.path)}" ${o.p.path === state.top ? "selected" : ""}>${esc(nameOf(o.p) + " " + lifeOf(o.p))}</option>`).join("")}</optgroup>`).join("");
}
/* "View in tree": the tree drawn around this person, in the view you're in */
function viewAround(n) {
  if (!n) return;
  state.link = null; state.segment = fam.comp.get(n.path) !== fam.mainComp && fam.mainComp !== null ? fam.comp.get(n.path) : null;
  if (state.segment === null) {
    if (state.mode === "family") { const par = fatherOf(n) || motherOf(n); state.top = (par || n).path; }
    else state.root = n.path;
  }
  state.sel = n.path; pushRecent(n.path); state.refit = true;
  if (state.page !== "tree") setPage("tree"); else render();
  centreOn(n.path);
}
/* ⌂ – back to the main person, whatever view you're in (0.5) */
function goHome() {
  const main = mainPerson(); if (!main) return;
  Object.assign(state, { root: "", top: "", link: null, segment: null, sel: main.path, refit: true });
  if (state.page !== "tree") setPage("tree"); else render();
}

/* ---------------------------------------------------------------- the other pages */
/* how far back a side goes, counting the parent as generation 1 */
function depthOf(p) { let best = 0; const walk = (x, d) => { if (!x || d > 40) return; best = Math.max(best, d); walk(fatherOf(x), d + 1); walk(motherOf(x), d + 1); }; walk(p, 1); return best; }
function renderCase() {
  const c = caseNote();
  if (!c) { $("caseBody").innerHTML = `<div class="box start"><h2>No case note</h2><p>This vault has no case note yet.</p><button class="btn primary" id="setupCase">Set up the case</button></div>`; $("setupCase").addEventListener("click", () => { $("setupFolder").textContent = vault.root.name; $("setupDlg").showModal(); }); return; }
  const main = resolveProp(c, "mainPerson"), logs = notesOf("log").sort((a, b) => String(b.props.date || "").localeCompare(String(a.props.date || "")) || b.name.localeCompare(a.name));
  const opt = v => ["open", "waiting", "solved", "paused"].map(s => `<option ${s === v ? "selected" : ""}>${s}</option>`).join("");
  $("caseBody").innerHTML = `<div class="box"><h2 style="margin-top:0">${esc(c.props.title || c.name)}</h2>
      <div class="f"><label for="cQ">Research question</label><input id="cQ" value="${esc(c.props.question || "")}"></div>
      <div class="f"><label for="cFor">For</label><input id="cFor" value="${esc(c.props.for || "")}"></div>
      <div class="f"><label for="cSt">Status</label><select id="cSt">${opt(c.props.status || "open")}</select></div>
      <div class="f"><label>Main person</label><div>${main ? `<button class="lnk" id="cMain">${esc(nameOf(main))} ${esc(lifeOf(main))}</button>` : "<span class='muted'>not chosen</span>"} <button class="btn small" id="cPick">Choose…</button></div></div>
      <div class="actions"><button class="btn primary" id="cSave">Save</button></div></div>
    <div class="box"><h3 style="margin-top:0">The case note</h3><p class="muted">Where we left off, next steps and the candidate list – edit them in Obsidian for now.</p><pre class="body">${esc(c.body)}</pre></div>
    <div class="box"><h3 style="margin-top:0">Log</h3>${logs.length ? `<table class="list"><thead><tr><th>Date</th><th>Entry</th><th>Result</th></tr></thead><tbody>${logs.map(l => `<tr><td>${esc(l.props.date || "")}</td><td>${esc(l.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, ""))}<div class="muted" style="font-size:.82rem;white-space:pre-wrap">${esc(l.body)}</div></td><td>${esc(l.props.result || "")}</td></tr>`).join("")}</tbody></table>` : "<p class='muted'>Nothing logged yet.</p>"}</div>`;
  $("cSave").addEventListener("click", async () => {
    try { await saveNote(c, { question: $("cQ").value.trim(), for: $("cFor").value.trim(), status: $("cSt").value }); setStatus("Case saved.", "ok"); render(); }
    catch (e) { setStatus(esc(e.message), "err"); render(); }
  });
  $("cPick").addEventListener("click", chooseMain);
  for (const s of document.querySelectorAll("[data-goto]")) if (s.dataset.goto) s.addEventListener("click", () => setPage(s.dataset.goto));
  const cm = $("cMain"); if (cm) cm.addEventListener("click", () => openPerson(main.path, true));
}

/* Loose segments (0.4): groups of people connected to each other but not to the main person */
function looseSegments() { return fam.mainComp === null ? [] : cached("loose", looseSegmentsNow); }
function looseSegmentsNow() {
  const groups = new Map();
  for (const p of notesOf("person")) { const id = fam.comp.get(p.path); if (id === fam.mainComp || id === undefined) continue; if (!groups.has(id)) groups.set(id, []); groups.get(id).push(p); }
  return [...groups].map(([id, members]) => {
    members.sort(byBirth);
    const roots = members.filter(p => !fatherOf(p) && !motherOf(p) && !partnersOf(p).some(q => fatherOf(q) || motherOf(q)) ).filter((p, i, a) => !partnersOf(p).some(q => a.indexOf(q) > -1 && a.indexOf(q) < i));
    return { id, members, roots: roots.length ? roots : [members[0]], matches: members.filter(isMatch) };
  }).sort((a, b) => (b.matches.length > 0) - (a.matches.length > 0) || b.members.length - a.members.length);
}

/* Missing information (0.4): only the people who matter – three generations back, the DNA matches and the connectors */
function missingList() { return cached("missing", missingListNow); }
function missingListNow() {
  const main = mainPerson(); if (!main) return [];
  const rows = [], seen = new Set();
  const add = (p, rel, order, parentsMatter) => {
    if (!p || seen.has(p)) return; seen.add(p);
    const gaps = [];
    if (!String(p.props.born || p.props.baptised || "").trim()) gaps.push("birth date");
    if (!String(p.props.birthPlace || "").trim()) gaps.push("birth place");
    if (parentsMatter && !fatherOf(p)) gaps.push("father");
    if (parentsMatter && !motherOf(p)) gaps.push("mother");
    rows.push({ p, rel, order, gaps });
  };
  const walk = (p, g, side) => {
    if (!p || g > 3) return;
    const sex = String(p.props.sex || "").toUpperCase();
    add(p, g === 0 ? "Main person" : `${relName(g, 0, false, sex).replace(/^./, c => c.toUpperCase())}${side ? ` (${side})` : ""}`, g, g < 3);
    walk(fatherOf(p), g + 1, g === 0 ? "paternal" : side); walk(motherOf(p), g + 1, g === 0 ? "maternal" : side);
  };
  walk(main, 0, "");
  for (const p of notesOf("person")) if (fam.connector.has(p.path)) add(p, "Connector", 10, false);
  for (const p of notesOf("person").filter(isMatch)) add(p, `DNA match · ${p.props.cM} cM`, 20, fam.comp.get(p.path) !== fam.mainComp);
  return rows.sort((a, b) => a.order - b.order || byBirth(a.p, b.p));
}
function renderMissing() {
  const tab = state.missingTab === "check" ? "check" : "missing", rows = missingList(), gaps = rows.filter(r => r.gaps.length), issues = consistencyList();
  const tabs = `<div class="seg" style="margin-bottom:12px"><button data-mtab="missing" aria-pressed="${tab === "missing"}">Missing information <span class="muted">${gaps.length}</span></button><button data-mtab="check" aria-pressed="${tab === "check"}">Consistency check <span class="muted">${issues.length}</span></button></div>`;
  $("missingBody").innerHTML = `<h2 style="margin-top:0">Missing information</h2>${tabs}` + (tab === "missing"
    ? `<p class="muted">A light helper, not a to-do list: gaps only for the main person and three generations back, the DNA matches and the connectors between them. Everyone else in the tree is left out.</p>
    ${!mainPerson() ? `<p class="status warn">Choose the main person first.</p>` : !gaps.length ? `<p class="muted">Nothing missing for these ${plural(rows.length, "person")}.</p>`
    : `<table class="list"><thead><tr><th>Person</th><th>Who</th><th>Missing</th></tr></thead><tbody>${gaps.map(r => `<tr class="clk" data-open="${esc(r.p.path)}"><td>${esc(nameOf(r.p))} <span class="muted">${esc(lifeOf(r.p))}</span></td><td>${esc(r.rel)}</td><td>${r.gaps.map(g => `<span class="pill gap">${esc(g)}</span>`).join(" ")}</td></tr>`).join("")}</tbody></table>`}`
    : `<p class="muted">Impossible or suspicious dates across the whole vault, like MyHeritage's consistency checker: died before born, a child born when the mother was under 13 or over 55, born after a parent died, and so on. They often come with big imports – worth a look, not necessarily wrong.</p>
    ${!issues.length ? `<p class="muted">No problems found among ${plural(notesOf("person").length, "person")}.</p>`
    : `<table class="list"><thead><tr><th>Person</th><th>What looks wrong</th></tr></thead><tbody>${issues.slice(0, 500).map(r => `<tr class="clk" data-open="${esc(r.n.path)}"><td>${esc(nameOf(r.n))} <span class="muted">${esc(lifeOf(r.n))}</span></td><td>${r.issues.map(x => `<span class="pill gap">${esc(x)}</span>`).join(" ")}</td></tr>`).join("")}</tbody></table>${issues.length > 500 ? `<p class="muted">The first 500 of ${issues.length} are shown.</p>` : ""}`}`);
  for (const b of document.querySelectorAll("[data-mtab]")) b.addEventListener("click", () => { state.missingTab = b.dataset.mtab; renderMissing(); });
  wirePage($("missingBody"));
}

/* Not yet on Ancestry (0.3; its own page since 0.4) */

/* Settings (0.4): backups and the keyboard shortcuts – kept in this browser, not in the vault */
async function renderSettings() {
  const body = $("settingsBody");
  const h = await backupSetting(), last = vault.root ? await lastBackupOf(vault.root.name) : null;
  if (state.page !== "settings") return;
  body.innerHTML = `<h2 style="margin-top:0">Settings</h2>
    <div class="box" id="backupBox"><h3 style="margin-top:0">Backups</h3>
      <p>A backup is a zip of the whole vault. One is made before every GEDCOM import, and the app suggests a new one when the last is more than ${BACKUP_DAYS} days old.</p>
      <div class="f"><label>Backups go to</label><div id="bkWhere">${h ? `the folder <b>${esc(h.name)}</b>` : `the <b>${BACKUP_FOLDER}</b> folder inside the vault`}</div></div>
      <div class="f"><label>Last backup</label><div id="bkLast">${last ? `${esc(last.replace("T", " ").slice(0, 16))} <span class="muted">(${daysSince(last) === 0 ? "today" : plural(daysSince(last), "day") + " ago"})</span>` : "never"}</div></div>
      <div class="actions"><button class="btn primary" id="bkNow2">Back up now</button><button class="btn" id="bkChoose" title="For example a USB stick or another synced drive – safer if the vault folder itself is lost">Choose another folder…</button>${h ? `<button class="btn" id="bkReset">Use the vault's ${BACKUP_FOLDER} folder</button>` : ""}</div>
      <p class="muted" style="font-size:.85rem">Settings are kept in this browser. On another PC, choose the backup folder again.</p>
    </div>
    <div class="box" id="guideBox"><h3 style="margin-top:0">Guide</h3>
      <p>The <b>?</b> button in the top right tells you what the page you're on is for. The tour walks through the whole app, page by page – it only looks at things, and changes nothing.</p>
      <div class="actions"><button class="btn primary" id="tourStart">Take the tour</button></div>
    </div>
    ${testBoxHtml(state.testVer)}
    <div class="box"><h3 style="margin-top:0">Keyboard shortcuts</h3><table class="list"><tbody>${KEYS.map(([k, d]) => `<tr><td style="width:170px">${k.split(" ").map(x => `<kbd>${esc(x)}</kbd>`).join(" ")}</td><td>${esc(d)}</td></tr>`).join("")}</tbody></table></div>`;
  $("tourStart").addEventListener("click", () => startTour());
  wireTestBox();
  $("bkNow2").addEventListener("click", async () => { await doBackup(); renderSettings(); });
  $("bkChoose").addEventListener("click", async () => {
    try { const d = await window.showDirectoryPicker({ id: "gen-assist-backups", mode: "readwrite" }); await setBackupSetting(d); setStatus(`Backups will go to <b>${esc(d.name)}</b>.`, "ok"); renderSettings(); }
    catch (e) { if (e.name !== "AbortError") setStatus("Couldn't use that folder: " + esc(e.message), "err"); }
  });
  const r = $("bkReset"); if (r) r.addEventListener("click", async () => { await setBackupSetting(null); setStatus(`Backups will go to the vault's <b>${BACKUP_FOLDER}</b> folder.`, "ok"); renderSettings(); });
}
async function doBackup() {
  setStatus("Backing up the vault…");
  try {
    const r = await backUpVault((i, t) => setStatus(`Backing up the vault… ${Math.round(i / t * 100)}%`));
    setStatus(`Backup saved: <b>${esc(r.fileName)}</b> in ${r.where} (${plural(r.count, "file")}, ${Math.max(1, Math.round(r.size / 1024))} KB).`, "ok");
    return true;
  } catch (e) { setStatus("The backup failed: " + esc(e.message), "err"); return false; }
}
async function remindBackup(note = "") {
  if (!vault.root || !notesOf("person").length) return;
  const last = await lastBackupOf(vault.root.name), days = daysSince(last);
  if (days <= BACKUP_DAYS) return;
  setStatus(`${note ? note + "<br>" : ""}${last ? `The last backup of this vault was ${plural(days, "day")} ago.` : "This vault has never been backed up."} <button class="btn small" id="bkNow">Back up now</button> <button class="lnk" id="bkLater">Later</button>`, "warn");
  $("bkNow").addEventListener("click", doBackup);
  $("bkLater").addEventListener("click", () => setStatus(""));
}

/* ---------------------------------------------------------------- recently viewed (0.4) – kept in this browser, per vault */
const recentKey = () => "ga-recent:" + (vault.root ? vault.root.name : "");
function loadRecent() { try { return JSON.parse(localStorage.getItem(recentKey()) || "[]"); } catch { return []; } }
function pushRecent(path) {
  state.recent = [path, ...state.recent.filter(p => p !== path)].slice(0, 12);
  try { localStorage.setItem(recentKey(), JSON.stringify(state.recent)); } catch {}
  if (vault.root) renderRecentNav();
}

/* ---------------------------------------------------------------- the person panel */
const FIELDS = [
  ["Name", [["givenName", "Given name(s)"], ["patronymic", "Patronymic"], ["farmName", "Farm / surname"], ["sex", "Sex", ["", "M", "F", "U"]]]],
  ["Life", [["born", "Born"], ["birthPlace", "Birth place"], ["birthFarm", "Birth farm"], ["birthParish", "Birth parish"], ["birthCounty", "Birth county"], ["baptised", "Baptised"], ["died", "Died"], ["deathPlace", "Death place"], ["emigrated", "Emigrated (year, country)"]]],
  ["DNA", [["cM", "Shared cM"], ["segments", "Segments"], ["estRelationship", "Est. relationship"], ["dnaCompany", "Company"], ["dnaUsername", "Username"], ["cluster", "Cluster"]]],
  ["Research", [["thread", "Loose thread status"], ["hunch", "Hunch"]]],
];
function openPerson(path, centre) {
  const n = vault.notes.get(path); if (!n) return;
  state.sel = path; state.dirty = false; pushRecent(path);
  if (centre) {
    if (state.page !== "tree") { state.page = "tree"; setPage("tree"); } else render();
    if (!document.querySelector(`#stage .card[data-path="${CSS.escape(path)}"]`)) viewAround(n);
    centreOn(path);
  } else render();
  renderPanel();
}
/* the cM checker (0.4): what a shared cM value fits, and whether the match's place in the tree fits it */
function cmCheckHtml(n, cm) {
  const cands = cmCandidates(cm);
  if (!cands.length) return cm ? `<div class="cmbox warn">No relationship in the Shared cM table fits ${esc(cm)} cM.</div>` : "";
  const fit = cmFit(mainPerson(), Object.assign({}, n, { props: Object.assign({}, n.props, { cM: cm }) }));
  return `<div class="cmbox${fit && fit.kind === "warn" ? " warn" : ""}" id="cmCheck"><b>${esc(cm)} cM fits</b> <span class="muted">(rough, Shared cM Project ranges)</span>
    <table>${cands.map(c => `<tr><td>${esc(c.name)}</td><td class="muted">${c.lo}–${c.hi}</td><td style="text-align:right">${c.pct}%</td></tr>`).join("")}</table>
    ${fit ? `<div style="margin-top:6px">${fit.kind === "ok" ? "✓ " : fit.kind === "warn" ? "⚠ " : ""}${esc(fit.text)}</div>` : ""}</div>`;
}
function renderPanel() {
  const n = vault.notes.get(state.sel), P = $("panel");
  if (!n || state.page !== "tree") { P.hidden = true; return; }
  P.hidden = false;
  const link = x => x ? `<button class="lnk" data-go="${esc(x.path)}">${esc(nameOf(x))}</button> <span class="muted">${esc(lifeOf(x))}</span>` : "";
  const f = fatherOf(n), m = motherOf(n), kids = childrenOf(n), parts = partnersOf(n), sibs = siblingsOf(n), main = mainPerson();
  const links = asList(n.props.treeLinks).map(String).filter(Boolean);
  const host = u => { try { const h = new URL(u).hostname.replace(/^www\./, ""); return /ancestry/.test(h) ? "Ancestry" : /myheritage/.test(h) ? "MyHeritage" : /familysearch/.test(h) ? "FamilySearch" : /geni/.test(h) ? "Geni" : h; } catch { return "Link"; } };
  const back = allNotes().filter(x => x !== n && x.type !== "person" && linkTargets(x.text).some(t => resolve(t) === n));
  const rel = main && main !== n ? describeRelationship(main, n) : null, issues = issuesOf(n);
  P.innerHTML = `<div class="panel-head"><h2>${esc(nameOf(n))}</h2><button class="btn small" id="pClose" title="Close the panel  [Esc]">✕</button></div>
    <div class="muted" style="font-size:.85rem">${esc(n.name)}.md · ${esc(fam.main === n ? "main person" : fam.side.get(n.path) || (fam.comp.get(n.path) !== fam.mainComp ? "in a loose segment" : "not on either side"))}</div>
    ${rel && rel.routes.length ? `<div class="rel" style="margin-top:6px">${esc(rel.text)}</div>` : ""}
    <div class="actions">
      ${fam.main !== n ? `<button class="btn small" id="pMain" title="Draw the tree from this person's point of view  [M]">Set as main person</button>` : ""}
      ${main && main !== n ? `<button class="btn small" id="pRel" title="How this person is related to the main person, with the link on its own  [R]">Find relationship</button>` : ""}
      <button class="btn small" id="pRoot" title="Show this person's ancestors">Ancestors from here</button>
      <button class="btn small" id="pTop" title="Show everyone descending from this person">Family from here</button>
    </div>
    ${links.length ? `<div class="actions">${links.map(u => `<a class="btn small" href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))} ↗</a>`).join("")}</div>` : ""}
    <fieldset><legend>Family</legend>
      <div class="rel">Father: ${f ? link(f) : `<button class="lnk" data-addrel="father">＋ add</button>`}</div>
      <div class="rel">Mother: ${m ? link(m) : `<button class="lnk" data-addrel="mother">＋ add</button>`}</div>
      ${parts.length ? `<div class="rel">Partner${parts.length > 1 ? "s" : ""}: ${parts.map(link).join(", ")}</div>` : ""}
      ${kids.length ? `<div class="rel">Children: ${kids.map(link).join(", ")}</div>` : ""}
      ${sibs.length ? `<div class="rel">Siblings: ${sibs.map(link).join(", ")}</div>` : ""}
    </fieldset>
    ${issues.length ? `<div class="cmbox warn" id="pIssues">⚠ ${issues.map(esc).join("<br>⚠ ")}</div>` : ""}
    <fieldset><legend>Life story</legend><ol class="life" id="pLife">${lifeEvents(n).map(e => `<li class="ev-${e.kind}"><span class="yr">${e.y ?? ""}</span>${e.p ? `${esc(e.pre)}<button class="lnk" data-go="${esc(e.p.path)}">${esc(nameOf(e.p))}</button>${esc(e.post)}` : esc(e.text)}</li>`).join("") || "<li class='muted'>No dates yet</li>"}</ol></fieldset>
    <fieldset><legend>Colour groups</legend><div id="pGroups">${Object.keys(GROUP_COLOURS).map(g => `<button class="gpill${groupsOf(n).includes(g) ? " on" : ""}" data-pgroup="${g}" title="${esc(groupTitle(g))} – click to ${groupsOf(n).includes(g) ? "remove" : "add"}"><span class="gdot" style="background:${GROUP_COLOURS[g]}"></span>${esc(groupLabels()[g] || g)}</button>`).join("")}</div></fieldset>
    <fieldset><legend>To-dos</legend><div id="pTodos">${todosOf(n).map(t => `<label class="todo${t.done ? " done" : ""}"><input type="checkbox" data-todo="${t.i}" ${t.done ? "checked" : ""}> ${esc(t.text)}</label>`).join("")}</div>
      <div style="display:flex;gap:6px;margin-top:4px"><input id="pTodoNew" placeholder="Add a to-do, e.g. check the 1910 census" style="flex:1;padding:5px 7px;border:1px solid var(--border);border-radius:6px"><button class="btn small" id="pTodoAdd">Add</button></div></fieldset>
    <form id="pForm">${FIELDS.map(([g, fs]) => `<fieldset><legend>${g}</legend>${fs.map(([k, label, opts]) => `<div class="f"><label for="p_${k}">${esc(label)}</label>${opts
      ? `<select id="p_${k}" name="${k}">${opts.map(o => `<option ${String(n.props[k] || "") === o ? "selected" : ""}>${o}</option>`).join("")}</select>`
      : `<input id="p_${k}" name="${k}" value="${esc(asText(n.props[k]))}">`}</div>${k === "cM" ? `<div id="cmSlot">${cmCheckHtml(n, String(n.props.cM || "").trim())}</div>` : ""}`).join("")}</fieldset>`).join("")}
      <fieldset><legend>Shared matches</legend><textarea class="wide" name="sharedMatches" id="p_sharedMatches" style="min-height:60px" placeholder="One per line: [[a person in the vault]] or a name with cM, e.g. Kari Nilsen (52 cM)">${esc(asList(n.props.sharedMatches).join("\n"))}</textarea>
        <div class="actions" style="margin-top:4px"><button class="btn small" type="button" id="pSharedAdd" title="Pick someone already in the vault">＋ Add someone from the vault</button></div></fieldset>
      <fieldset><legend>Family trees online</legend><textarea class="wide" name="treeLinks" id="p_treeLinks" style="min-height:50px" placeholder="One web address per line">${esc(links.join("\n"))}</textarea></fieldset>
      <fieldset><legend>Notes</legend><textarea class="wide" name="body" id="p_body">${esc(n.body)}</textarea></fieldset>
      <div class="actions"><button class="btn primary" type="submit" id="pSave">Save</button><span class="muted" id="pHint" style="font-size:.82rem"></span></div>
    </form>
    ${back.length ? `<fieldset><legend>Linked from</legend>${back.map(b => `<div class="rel">${esc(b.name)} <span class="muted">(${esc(b.type)})</span></div>`).join("")}</fieldset>` : ""}`;
  $("pClose").addEventListener("click", closePanel);
  const pm = $("pMain"); if (pm) pm.addEventListener("click", () => setMain(n));
  const pr = $("pRel"); if (pr) pr.addEventListener("click", () => showRelationship(main, n));
  $("pRoot").addEventListener("click", () => { Object.assign(state, { root: n.path, mode: "pedigree", link: null, segment: null, refit: true }); render(); });
  $("pTop").addEventListener("click", () => { Object.assign(state, { top: n.path, mode: "family", link: null, segment: null, refit: true }); render(); });
  for (const b of P.querySelectorAll("[data-go]")) b.addEventListener("click", () => openPerson(b.dataset.go, true));
  for (const b of P.querySelectorAll("[data-addrel]")) b.addEventListener("click", () => addParent(n, b.dataset.addrel));
  for (const b of P.querySelectorAll("[data-pgroup]")) b.addEventListener("click", () => {
    if (state.dirty) { setStatus("Save your changes to this person first.", "warn"); return; }
    const gs = new Set(groupsOf(n)); toggle(gs, b.dataset.pgroup);
    quickSave(n, { groups: Object.keys(GROUP_COLOURS).filter(g => gs.has(g)) });
  });
  for (const c of P.querySelectorAll("[data-todo]")) c.addEventListener("change", () => {
    if (state.dirty) { setStatus("Save your changes to this person first.", "warn"); c.checked = !c.checked; return; }
    quickSave(n, {}, bodyToggleTodo(n.body, +c.dataset.todo));
  });
  const addTodo = () => { const t = $("pTodoNew").value.trim(); if (!t) return; if (state.dirty) { setStatus("Save your changes to this person first.", "warn"); return; } quickSave(n, {}, bodyWithTodo(n.body, t)); };
  $("pTodoAdd").addEventListener("click", addTodo);
  $("pSharedAdd").addEventListener("click", () => pickPerson(`A shared match of ${nameOf(n)}`, "Pick the person – usually another DNA match.", p => {
    const ta = $("p_sharedMatches"); ta.value = (ta.value.trim() ? ta.value.trim() + "\n" : "") + `[[${p.name}]]`; state.dirty = true; $("pHint").textContent = "Not saved yet";
  }, { exclude: [n] }));
  $("pTodoNew").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addTodo(); } });
  $("pForm").addEventListener("input", e => { state.dirty = true; $("pHint").textContent = "Not saved yet"; if (e.target.id === "p_cM") $("cmSlot").innerHTML = cmCheckHtml(n, e.target.value.trim()); });
  $("pForm").addEventListener("submit", e => { e.preventDefault(); savePerson(n); });
}
/* a small change straight from the panel (colour group, to-do) – same safe save as everything else */
async function quickSave(n, changes, body) {
  try { const s = await saveNote(vault.notes.get(n.path) || n, changes, body); state.sel = s.path; render(); }
  catch (e) { setStatus(esc(e.message), "err"); render(); }
}
function closePanel() { state.sel = ""; state.dirty = false; $("panel").hidden = true; render(); }
async function savePerson(n) {
  const fd = new FormData($("pForm")), changes = {};
  for (const [, fs] of FIELDS) for (const [k] of fs) changes[k] = String(fd.get(k) ?? "").trim();
  changes.treeLinks = String(fd.get("treeLinks") || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  changes.sharedMatches = String(fd.get("sharedMatches") || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  try {
    let saved = await saveNote(n, changes, String(fd.get("body") || ""));
    /* the file name follows the name and birth year; links follow the file name */
    const year = yearOf(saved.props.born);
    const want = safeFileName(personDisplayName({ given: saved.props.givenName, patronymic: saved.props.patronymic, farm: saved.props.farmName }) + (year ? " " + year : ""));
    const curBase = saved.name.replace(/ \(\d+\)$/, "");
    let msg = "Saved.";
    if (want !== curBase) {
      let target = want; for (let i = 2; vault.byName.get(target.toLowerCase()) && vault.byName.get(target.toLowerCase()) !== saved; i++) target = `${want} (${i})`;
      const r = await renameNote(saved, target); saved = r.note;
      msg = `Saved and renamed to <b>${esc(saved.name)}</b> – ${plural(r.updated, "link")} updated${r.failed.length ? `; couldn't update ${esc(r.failed.join(", "))}` : ""}.`;
      state.recent = state.recent.map(p => p === n.path ? saved.path : p);
    }
    state.sel = saved.path; state.dirty = false; setStatus(msg, "ok"); render();
  } catch (e) { state.dirty = false; setStatus(esc(e.message), "err"); render(); }
}
async function setMain(n) {
  const c = caseNote();
  if (!c) { setStatus("Set up the case first (Case page).", "warn"); return; }
  try { await saveNote(c, { mainPerson: toLink(n.name) }); Object.assign(state, { root: "", top: "", refit: true, mode: "pedigree", link: null, segment: null }); setStatus(`<b>${esc(nameOf(n))}</b> is now the main person.`, "ok"); if (state.page === "home" || state.page === "tree") setPage("tree"); else render(); }
  catch (e) { setStatus(esc(e.message), "err"); }
}

/* ---------------------------------------------------------------- Find relationship (0.4) */
function showRelationship(a, b) {
  const d = describeRelationship(a, b), dlg = $("pickDlg"), match = isMatch(b) ? b : isMatch(a) ? a : null;
  const fit = match && match === b && fam.main === a ? cmFit(a, b) : null;
  $("pickBody").innerHTML = `<h2>${esc(nameOf(a))} and ${esc(nameOf(b))}</h2>
    <p id="relText">${esc(d.text)}</p>
    ${d.exp ? `<p class="muted">Expected shared DNA: <b>${d.exp.lo}–${d.exp.hi} cM</b>, average ${d.exp.avg} (Shared cM Project, approximate).</p>` : ""}
    ${match ? `<p><b>${esc(nameOf(match))}</b> shares <b>${esc(match.props.cM)} cM</b>${fit ? ` – ${fit.kind === "ok" ? "✓ fits" : "⚠ outside the expected range"}` : ""}.</p>` : ""}
    <div class="row">${d.routes.length ? d.routes.map((r, i) => `<button class="btn${i === 0 ? " primary" : ""}" data-showlink="${i}" title="Only these two and the line between them">Show the link${d.routes.length > 1 ? ` (route ${i + 1})` : ""}</button>`).join("") : ""}<button class="btn" id="relClose">Close</button></div>`;
  $("relClose").addEventListener("click", () => dlg.close());
  for (const x of $("pickBody").querySelectorAll("[data-showlink]")) x.addEventListener("click", () => {
    dlg.close(); Object.assign(state, { link: { a: a.path, b: b.path, r: +x.dataset.showlink }, segment: null, refit: true });
    if (state.page !== "tree") setPage("tree"); else render();
  });
  if (!dlg.open) dlg.showModal();
}
function findRelationship(a) {
  const main = mainPerson();
  pickPerson(`How is ${nameOf(a)} related to…`, `Pick the other person${main && main !== a ? ` – or <button class="lnk" id="relMain">the main person, ${esc(nameOf(main))}</button>` : ""}.`, b => showRelationship(a, b), { exclude: [a], keepOpen: true });
  const rm = $("relMain"); if (rm) rm.addEventListener("click", () => showRelationship(main, a));
}

/* ---------------------------------------------------------------- picking a person (main person, a parent, a relative) */
function pickPerson(title, intro, onPick, opts = {}) {
  const dlg = $("pickDlg");
  $("pickBody").innerHTML = `<h2>${esc(title)}</h2><p class="muted">${intro}</p>
    <input id="pickQ" placeholder="Type a name, a year or a place…" style="width:100%;padding:7px 9px;border:1px solid var(--border);border-radius:8px" autocomplete="off">
    <div class="picklist" id="pickList"></div>
    ${opts.create ? `<fieldset><legend>Or add a new person</legend>
      <div class="f"><label for="nGiven">Given name(s)</label><input id="nGiven"></div>
      <div class="f"><label for="nPatr">Patronymic</label><input id="nPatr"></div>
      <div class="f"><label for="nFarm">Farm / surname</label><input id="nFarm"></div>
      <div class="f"><label for="nBorn">Born</label><input id="nBorn" placeholder="e.g. 1890 or 1890-05-17"></div>
      <div class="actions"><button class="btn primary" id="nCreate">Add new person</button></div></fieldset>` : ""}
    <div class="row"><button class="btn" id="pickCancel">Cancel</button></div>`;
  const list = () => {
    const words = $("pickQ").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const all = notesOf("person").filter(p => !opts.exclude || !opts.exclude.includes(p));
    const hits = all.filter(p => { const s = `${p.name} ${p.props.birthPlace || ""}`.toLowerCase(); return words.every(w => s.includes(w)); }).sort((a, b) => nameOf(a).localeCompare(nameOf(b))).slice(0, 60);
    $("pickList").innerHTML = hits.length ? hits.map(p => `<button type="button" data-pick="${esc(p.path)}"><b>${esc(nameOf(p))}</b> <span class="muted">${esc(lifeOf(p))} ${esc(p.props.birthPlace || "")}</span></button>`).join("") : `<div class="muted" style="padding:8px">${all.length ? "No match." : "No people in the vault yet."}</div>`;
    for (const b of $("pickList").querySelectorAll("[data-pick]")) b.addEventListener("click", () => { if (!opts.keepOpen) dlg.close(); onPick(vault.notes.get(b.dataset.pick)); });
  };
  $("pickQ").addEventListener("input", list);
  if (opts.create) {
    const sync = () => { $("pickQ").value = [$("nGiven").value, $("nPatr").value, $("nFarm").value].join(" ").trim(); list(); };   /* the duplicate check as you type */
    for (const id of ["nGiven", "nPatr", "nFarm"]) $(id).addEventListener("input", sync);
    $("nCreate").addEventListener("click", async () => {
      const given = $("nGiven").value.trim(), patronymic = $("nPatr").value.trim(), farm = $("nFarm").value.trim(), born = $("nBorn").value.trim();
      if (!given && !farm) { $("nGiven").focus(); return; }
      dlg.close(); await opts.create({ given, patronymic, farm, born });
    });
  }
  $("pickCancel").addEventListener("click", () => dlg.close());
  list(); if (!dlg.open) dlg.showModal(); $("pickQ").focus();
}
function chooseMain() {
  pickPerson("Choose the main person", "Whose tree is this? Usually the person whose unknown parent you're looking for, or the DNA tester.", setMain);
}
function addParent(child, role) {
  const link = async p => {
    try { await saveNote(vault.notes.get(child.path), { [role]: toLink(p.name) }); setStatus(`<b>${esc(nameOf(p))}</b> added as ${role} of <b>${esc(nameOf(child))}</b>.`, "ok"); }
    catch (e) { setStatus(esc(e.message), "err"); }
    render();
  };
  pickPerson(`Add the ${role} of ${nameOf(child)}`, "Pick someone already in the vault – check here first, so nobody is added twice – or add a new person below.", link, {
    exclude: [child],
    create: async ({ given, patronymic, farm, born }) => {
      const year = yearOf(born), base = personDisplayName({ given, patronymic, farm }) + (year ? " " + year : "");
      const props = { type: "person", givenName: given, patronymic, farmName: farm, sex: role === "father" ? "M" : "F", born, birthPlace: "", birthFarm: "", birthParish: "", birthCounty: "", baptised: "", died: "", deathPlace: "", father: "", mother: "", partners: [], emigrated: "", treeLinks: [], cM: "", segments: "", estRelationship: "", dnaCompany: "", dnaUsername: "", cluster: "", groups: [], sharedMatches: [], thread: "", hunch: "", gedcomId: "", gaId: newGaId(), created: todayISO(), aliases: [] };
      try { const p = await createNote("person", base, props, PERSON_KEYS, ""); await link(p); } catch (e) { setStatus(esc(e.message), "err"); }
    },
  });
}

/* ---------------------------------------------------------------- the right-click menu (0.4) */
function closeMenus() { $("ctxMenu").hidden = true; $("picturePop").hidden = true; $("searchDrop").hidden = true; }
function openCtx(n, x, y) {
  const M = $("ctxMenu"), main = mainPerson(), fm = state.mode === "family" && !state.link;
  const items = [
    ["view", "View in tree", "Enter", "Draw the tree around this person"],
    ["open", "Open details", "", "See and edit this person"],
    main && main !== n ? ["rel", "Find relationship to the main person", "R", "How they're related, and the link on its own"] : null,
    ["relto", "Find relationship to…", "", "Pick another person"],
    fam.main !== n ? ["main", "Set as main person", "M", "Draw the tree from this person's point of view"] : null,
    ["anc", "Ancestors from here", "", "The Ancestors view, starting from this person"],
    ["desc", "Family from here", "", "Everyone descending from this person"],
    fm && siblingsOf(n).length ? ["sibs", state.hideSibs.has(n.path) ? "Show siblings" : "Hide siblings", "", ""] : null,
    fm && childrenOf(n).length ? ["kids", state.folded.has(n.path) ? "Show descendants" : "Hide descendants", "", ""] : null,
  ].filter(Boolean);
  M.innerHTML = `<div class="hd">${esc(nameOf(n))} <span class="muted">${esc(lifeOf(n))}</span></div>` + items.map(([id, label, key, t]) => `<button data-ctx="${id}" title="${esc(t)}">${esc(label)}${key ? `<kbd>${key}</kbd>` : ""}</button>`).join("");
  M.hidden = false;
  const r = M.getBoundingClientRect();
  M.style.left = Math.min(x, innerWidth - r.width - 8) + "px"; M.style.top = Math.min(y, innerHeight - r.height - 8) + "px";
  for (const b of M.querySelectorAll("[data-ctx]")) b.addEventListener("click", () => { M.hidden = true; ctxDo(b.dataset.ctx, n); });
}
function ctxDo(id, n) {
  const main = mainPerson();
  if (id === "view") viewAround(n);
  if (id === "open") openPerson(n.path, false);
  if (id === "rel") showRelationship(main, n);
  if (id === "relto") findRelationship(n);
  if (id === "main") setMain(n);
  if (id === "anc") { Object.assign(state, { root: n.path, mode: "pedigree", link: null, segment: null, refit: true }); render(); }
  if (id === "desc") { Object.assign(state, { top: n.path, mode: "family", link: null, segment: null, refit: true }); render(); }
  if (id === "sibs") { toggle(state.hideSibs, n.path); render(); }
  if (id === "kids") { toggle(state.folded, n.path); render(); }
}
const toggle = (set, v) => set.has(v) ? set.delete(v) : set.add(v);

/* the ▴ arrow: on the top person (or a partner) it shows the ancestors, lower down it starts the view from that person */
function upArrow(path, el) {
  const n = vault.notes.get(path); if (!n) return;
  const atTop = el.closest(".card").classList.contains("partner") || state.top === path || (state.segment !== null && !fatherOf(n) && !motherOf(n));
  if (atTop) {
    const par = fatherOf(n) || motherOf(n);
    if (!par) { setStatus(`No parents known for <b>${esc(nameOf(n))}</b> – add them in the person panel.`, "warn"); return; }
    Object.assign(state, { top: par.path, segment: null });
  } else state.top = path;
  render(); centreOn(path);
}

/* ---------------------------------------------------------------- GEDCOM import (a backup is made first) */
async function startImport(file) {
  const dlg = $("importDlg"), body = $("importBody");
  let g, dec;
  try { dec = decodeGedcom(await file.arrayBuffer()); g = parseGedcom(dec.text); }
  catch (e) { setStatus("Couldn't read that file: " + esc(e.message), "err"); return; }
  if (!g.persons.size) { setStatus(`<b>${esc(file.name)}</b> has no people in it – is it a GEDCOM file?`, "err"); return; }
  const plan = planImport(g), sample = [...g.persons.values()].slice(0, 8);
  const withParents = [...g.persons.values()].filter(p => p.father || p.mother).length;
  const hasData = allNotes().length > 1;
  body.innerHTML = `<h2>Import ${esc(file.name)}</h2>
    <table class="list"><tbody>
      <tr><td>From</td><td>${esc(g.source || "unknown program")} · ${esc(dec.enc || "")}</td></tr>
      <tr><td>People</td><td><b>${g.persons.size}</b> (${withParents} with at least one parent)</td></tr>
      <tr><td>Families</td><td>${g.families.size}</td></tr>
      <tr><td>Already in the vault</td><td>${plan.existing.size} (same name and birth year – left as they are)</td></tr>
      <tr><td>New notes</td><td><b>${g.persons.size - plan.existing.size}</b>, in the folder Persons</td></tr>
    </tbody></table>
    ${dec.odd ? `<p class="status warn">The file's text encoding wasn't clear. Check that æ, ø and å look right below.</p>` : ""}
    ${g.warnings.length ? `<p class="status warn">${plural(g.warnings.length, "warning")}: ${g.warnings.slice(0, 3).map(esc).join(" ")}</p>` : ""}
    ${hasData ? `<p class="muted">A backup of the vault is made first.</p>` : ""}
    <p class="muted" style="margin-bottom:4px">The first few people:</p>
    <div class="picklist">${sample.map(p => `<div style="padding:5px 10px;border-bottom:1px solid var(--border)"><b>${esc(plan.names.get(p.id))}</b> <span class="muted">${esc((p.birth || p.bapt || {}).place || "")}</span></div>`).join("")}</div>
    <p id="impMsg"></p>
    <div class="progress" id="impProg" hidden><div></div></div>
    <div class="row"><button class="btn" id="impCancel">Cancel</button><button class="btn primary" id="impGo">Import ${g.persons.size - plan.existing.size} people</button></div>`;
  let skipBackup = !hasData;
  $("impCancel").addEventListener("click", () => dlg.close());
  $("impGo").addEventListener("click", async () => {
    $("impGo").disabled = true; $("impCancel").disabled = true;
    if (!skipBackup) {
      $("impMsg").textContent = "Backing up the vault first…";
      if (!(await doBackup())) {
        $("impMsg").innerHTML = `<span class="status err" style="display:block">The backup failed, so nothing was imported. You can import without a backup, or cancel.</span>`;
        $("impGo").textContent = "Import without a backup"; $("impGo").disabled = false; $("impCancel").disabled = false; skipBackup = true; return;
      }
    }
    $("impMsg").textContent = ""; $("impProg").hidden = false;
    try {
      const r = await importGedcom(g, file.name, (i, t) => { $("impProg").firstElementChild.style.width = Math.round(i / t * 100) + "%"; });
      dlg.close();
      setStatus(`Imported <b>${plural(r.made, "person")}</b> from ${esc(file.name)}${r.skipped ? ` – ${r.skipped} were already in the vault` : ""}. It's logged in the case.`, "ok");
      state.refit = true; render();
      if (!fam.main) chooseMain();
    } catch (e) { dlg.close(); setStatus("The import stopped: " + esc(e.message) + ". The notes written so far are in the vault.", "err"); await refresh(false); }
  });
  dlg.showModal();
}

/* ---------------------------------------------------------------- picture and print (0.4) */
function saveSvg() {
  const svg = treeSvg(); if (!svg) return;
  const c = caseNote(), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  a.download = `${safeFileName(c ? (c.props.title || c.name) : "Genesis")} tree ${todayISO()}.svg`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  setStatus("The tree is saved as a picture (SVG) in your Downloads folder – it opens in any browser and prints sharp.", "ok");
}
function printTree() {
  const svg = treeSvg(); if (!svg) return;
  const w = window.open("", "_blank");
  if (!w) { setStatus("The browser blocked the print window – allow pop-ups for this file, or use Save as picture.", "warn"); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Genesis tree</title><style>@page { size: landscape; margin: 10mm } body { margin: 0 } svg { width: 100%; height: auto }</style></head><body>${svg}</body></html>`);
  w.document.close();
  setTimeout(() => { w.focus(); w.print(); }, 300);
}

/* ---------------------------------------------------------------- full screen (0.4) */
function setFull(on) {
  document.body.classList.toggle("full", on);
  $("fullBtn").setAttribute("aria-pressed", String(on));
  try { if (on && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {}
  setTimeout(fitView, 120);
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && document.body.classList.contains("full")) setFull(false); });

/* ---------------------------------------------------------------- keyboard shortcuts (0.4) */
const KEYS = [
  ["← → ↑ ↓", "Move to the nearest person in that direction (or pan when nobody is selected)"], ["Shift+arrows", "Pan the tree"],
  ["Enter", "View in tree – draw the tree around the selected person"], ["M", "Set the selected person as main person"],
  ["R", "Find the relationship between the selected person and the main person"], ["A", "Ancestors view"], ["F", "Family view"],
  ["1", "Filter: paternal side"], ["2", "Filter: maternal side"], ["3", "Filter: DNA matches and the line to them"], ["4", "Filter: connectors"], ["5", "Filter: loose threads"],
  ["H", "Filters: switch between dimming and hiding the rest"], ["P", "Colour by side → birth parish → birth county"],
  ["+", "Zoom in"], ["−", "Zoom out"], ["0", "Fit the tree on screen"], ["Shift+F", "Full screen"], ["Home", "Back to the main person"], ["Space+drag", "Pan, even over the cards"],
  ["?", "What this page is for"], ["/", "Find a person"], ["Esc", "Close a menu or the panel, leave full screen or the link view"],
];
function moveSel(dx, dy) {
  const L = state.layout; if (!L) return false;
  const cur = L.items.find(it => it.p && it.p.path === state.sel); if (!cur) return false;
  let best = null, bestD = Infinity;
  /* follow the family lines first: Ancestors view → parent, ← child; Family view ↑ parent, ↓ first child */
  const along = L.mode === "pedigree" ? (dx > 0 ? "up" : dx < 0 ? "down" : "") : (dy < 0 ? "up" : dy > 0 ? "down" : "");
  if (along === "up") { const l = L.lines.find(l => l.kind !== "partner" && (L.mode === "pedigree" ? l.from === cur : l.to === cur) && (L.mode === "pedigree" ? l.to.p : l.from.p)); if (l) best = L.mode === "pedigree" ? l.to : l.from; }
  if (along === "down") { const l = L.lines.find(l => l.kind !== "partner" && (L.mode === "pedigree" ? l.to === cur : l.from === cur)); if (l) best = L.mode === "pedigree" ? l.from : l.to; }
  /* otherwise along the same generation (column or row), else the nearest card that way */
  if (!best) for (const it of L.items) {
    if (!it.p || it === cur) continue;
    const same = L.mode === "pedigree" ? it.x === cur.x : it.y === cur.y, d = L.mode === "pedigree" ? (it.y - cur.y) * dy : (it.x - cur.x) * dx;
    if (same && d > 0 && d < bestD) { bestD = d; best = it; }
  }
  if (!best) for (const it of L.items) {
    if (!it.p || it.p === cur.p) continue;
    const vx = it.x - cur.x, vy = it.y - cur.y;
    const along = vx * dx + vy * dy; if (along <= 10) continue;
    const across = Math.abs(vx * dy - vy * dx), d = along + across * 2.5;
    if (d < bestD) { bestD = d; best = it; }
  }
  if (!best || !best.p) return true;
  state.sel = best.p.path; state.dirty = false; pushRecent(state.sel);
  for (const c of document.querySelectorAll("#stage .card.sel")) c.classList.remove("sel");
  for (const c of document.querySelectorAll(`#stage .card[data-path="${CSS.escape(state.sel)}"]`)) c.classList.add("sel");
  renderPanel();
  const el = document.querySelector(`#stage .card[data-path="${CSS.escape(state.sel)}"]`), vp = $("viewport").getBoundingClientRect(), r = el.getBoundingClientRect();
  if (r.left < vp.left + 20 || r.right > vp.right - 20 || r.top < vp.top + 20 || r.bottom > vp.bottom - 20) centreOn(state.sel);
  return true;
}
function toggleFilter(k) { state.filters[k] = !state.filters[k]; render(); }
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    if (!$("ctxMenu").hidden || !$("picturePop").hidden || !$("searchDrop").hidden) { closeMenus(); return; }
    if (document.querySelector("dialog[open]")) return;
    if (tour.on) { endTour(); return; }
    if (document.body.classList.contains("full")) { setFull(false); return; }
    if (state.link || state.segment !== null) { state.link = null; state.segment = null; state.refit = true; render(); return; }
    if (state.sel && !state.dirty) { closePanel(); return; }
    return;
  }
  if (typing(e) || document.querySelector("dialog[open]") || !vault.root || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); $("search").focus(); return; }
  if (e.key === "?") { e.preventDefault(); showHelp(); return; }
  if (state.page !== "tree") return;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (arrows) { e.preventDefault(); if (e.shiftKey || !state.sel || !moveSel(...arrows)) panBy(-arrows[0] * 120, -arrows[1] * 120); return; }
  const sel = state.sel && vault.notes.get(state.sel), main = mainPerson(), k = e.key;
  if (k === "Enter" && sel) viewAround(sel);
  else if ((k === "m" || k === "M") && !e.shiftKey && sel) setMain(sel);
  else if ((k === "r" || k === "R") && sel && main && sel !== main) showRelationship(main, sel);
  else if (k === "Home") goHome();
  else if (k === "a" || k === "A") { Object.assign(state, { mode: "pedigree", link: null, segment: null, refit: true }); render(); }
  else if (k === "F" && e.shiftKey) setFull(!document.body.classList.contains("full"));
  else if (k === "f") { Object.assign(state, { mode: "family", link: null, refit: true }); render(); }
  else if (["1", "2", "3", "4", "5"].includes(k)) toggleFilter(["pat", "mat", "dna", "conn", "thread"][+k - 1]);
  else if (k === "h" || k === "H") { state.filterMode = state.filterMode === "dim" ? "hide" : "dim"; saveSettings(); state.refit = true; render(); }
  else if (k === "p" || k === "P") { state.colourBy = { side: "parish", parish: "county", county: "side" }[state.colourBy]; saveSettings(); render(); }
  else if (k === "+" || k === "=") { const r = $("viewport").getBoundingClientRect(); zoomAt(1.2, r.width / 2, r.height / 2); }
  else if (k === "-" || k === "−") { const r = $("viewport").getBoundingClientRect(); zoomAt(1 / 1.2, r.width / 2, r.height / 2); }
  else if (k === "0") fitView();
  else return;
  e.preventDefault();
});

/* ---------------------------------------------------------------- wiring */
$("openBtn").addEventListener("click", pickFolder);
$("openBtn2").addEventListener("click", pickFolder);
$("reconnectBtn").addEventListener("click", () => vault.pending && openVault(vault.pending, true));
$("reconBig").addEventListener("click", () => vault.pending && openVault(vault.pending, true));
$("otherVault").addEventListener("click", () => { show("reconBox", false); show("startMain", true); pickFolder(); });
for (const b of document.querySelectorAll("#menu [data-page]")) b.addEventListener("click", () => setPage(b.dataset.page));
for (const b of document.querySelectorAll("#modeSeg button")) b.addEventListener("click", () => { Object.assign(state, { mode: b.dataset.mode, link: null, segment: b.dataset.mode === "pedigree" ? null : state.segment, refit: true }); render(); });
$("gens").addEventListener("change", () => { state.gens = +$("gens").value; saveSettings(); state.refit = true; render(); });
$("depth").addEventListener("change", () => { state.depth = +$("depth").value; saveSettings(); state.refit = true; render(); });
$("topSel").addEventListener("change", () => { state.top = $("topSel").value; state.refit = true; render(); });
$("zoomIn").addEventListener("click", () => { const r = $("viewport").getBoundingClientRect(); zoomAt(1.2, r.width / 2, r.height / 2); });
$("zoomOut").addEventListener("click", () => { const r = $("viewport").getBoundingClientRect(); zoomAt(1 / 1.2, r.width / 2, r.height / 2); });
$("fitBtn").addEventListener("click", fitView);
$("fullBtn").addEventListener("click", () => setFull(!document.body.classList.contains("full")));
$("pictureBtn").addEventListener("click", e => { e.stopPropagation(); const p = $("picturePop"); const was = p.hidden; closeMenus(); p.hidden = !was; });
$("pillBar").addEventListener("click", e => {
  const pf = e.target.closest("[data-pf]"), pg = e.target.closest("[data-pg]"), fm = e.target.closest("[data-fm]");
  if (pf) { state.filters[pf.dataset.pf] = !state.filters[pf.dataset.pf]; state.refit = state.filterMode === "hide"; render(); }
  else if (pg) { toggle(state.filters.groups, pg.dataset.pg); state.refit = state.filterMode === "hide"; render(); }
  else if (e.target.closest("#placesToggle")) { state.showPlaces = !state.showPlaces; if (!state.showPlaces) state.filters.places.clear(); saveSettings(); state.refit = true; render(); }
  else if (e.target.closest("[data-pp]")) { toggle(state.filters.places, e.target.closest("[data-pp]").dataset.pp); state.refit = state.filterMode === "hide"; render(); }
  else if (fm) { state.filterMode = fm.dataset.fm; saveSettings(); state.refit = true; render(); }
  else if (e.target.id === "filterClear") { for (const [k] of PILLS) state.filters[k] = false; state.filters.groups.clear(); state.filters.places.clear(); state.filters.place = ""; state.refit = true; render(); }
});
$("pillBar").addEventListener("input", e => { if (e.target.id !== "filterPlace") return; state.filters.place = e.target.value; clearTimeout(state.placeT); state.placeT = setTimeout(() => { render(); const i = $("filterPlace"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); });
$("homeBtn").addEventListener("click", goHome);
let resizeT; window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (state.page === "tree" && vault.root) fitView(); }, 200); });
$("colourBy").addEventListener("change", () => { state.colourBy = $("colourBy").value; saveSettings(); render(); });
$("saveSvg").addEventListener("click", () => { closeMenus(); saveSvg(); });
$("printTree").addEventListener("click", () => { closeMenus(); printTree(); });
$("helpBtn").addEventListener("click", showHelp);
$("importBtn").addEventListener("click", () => $("gedFile").click());
$("aiBtn").addEventListener("click", startAiSession);
$("gedFile").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) startImport(f); });
$("search").addEventListener("focus", () => showSearchDrop());
$("search").addEventListener("input", () => showSearchDrop());
$("search").addEventListener("blur", () => setTimeout(() => { $("searchDrop").hidden = true; }, 150));
$("search").addEventListener("keydown", e => {
  if (e.key === "Enter") { const b = $("searchDrop").querySelector("[data-sp]"); if (b) { $("searchDrop").hidden = true; $("search").value = ""; $("search").blur(); openPerson(b.dataset.sp, true); } }
  if (e.key === "Escape") { $("search").blur(); }
});
document.addEventListener("click", e => { if (!e.target.closest("#ctxMenu, .popover, #searchBox")) closeMenus(); });
$("stage").addEventListener("click", e => {
  const fold = e.target.closest("[data-fold]"); if (fold) { toggle(state.folded, fold.dataset.fold); render(); return; }
  const foldUp = e.target.closest("[data-foldup]"); if (foldUp) { toggle(state.foldedUp, foldUp.dataset.foldup); render(); return; }
  const sibs = e.target.closest("[data-sibs]"); if (sibs) { toggle(state.hideSibs, sibs.dataset.sibs); render(); return; }
  const up = e.target.closest("[data-up]"); if (up) { upArrow(up.dataset.up, up); return; }
  const add = e.target.closest("[data-add]"); if (add) { const c = vault.notes.get(add.dataset.child); if (c) addParent(c, add.dataset.add); return; }
  const card = e.target.closest(".card[data-path], g.fan[data-path]");
  if (card && !spaceDown) { state.sel = card.dataset.path; state.dirty = false; pushRecent(state.sel); render(); renderPanel(); }
});
$("stage").addEventListener("dblclick", e => { const card = e.target.closest(".card[data-path], g.fan[data-path]"); if (card && !e.target.closest(".arr")) viewAround(vault.notes.get(card.dataset.path)); });
$("stage").addEventListener("contextmenu", e => {
  const card = e.target.closest(".card[data-path], g.fan[data-path]"); if (!card) return;
  e.preventDefault(); closeMenus(); openCtx(vault.notes.get(card.dataset.path), e.clientX, e.clientY);
});
$("setupForm").addEventListener("submit", async e => {
  if (e.submitter && e.submitter.value !== "ok") return;
  try { await setUpVault($("sTitle").value.trim(), $("sQuestion").value.trim(), $("sFor").value.trim()); setStatus("The case is set up. Next: import a GEDCOM file.", "ok"); render(); }
  catch (err) { setStatus("Couldn't set up the case: " + esc(err.message), "err"); }
});
window.addEventListener("beforeunload", e => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });
wirePanZoom();

/* on start: reconnect the last vault if the browser still allows it, otherwise show the recent list */
(async () => {
  await renderRecentVaults();
  const last = (await recentVaults())[0];
  if (last) {
    try { if (await permitted(last.handle, false)) { await openVault(last.handle, false); return; } } catch {}
    showReconnect(last.handle);
  }
})();
