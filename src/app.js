/* ---------------------------------------------------------------- app state and start-up */
const state = { tab: "tree", mode: "pedigree", gens: 5, depth: 4, top: "", root: "", sel: "", folded: new Set(), view: { x: 20, y: 20, k: 1 }, dirty: false, bounds: null };
let busy = false;

function show(id, on) { $(id).hidden = !on; }
function setTab(t) {
  state.tab = t;
  for (const b of document.querySelectorAll("#tabs button")) b.setAttribute("aria-selected", String(b.dataset.tab === t));
  show("treeView", t === "tree"); show("peopleView", t === "people"); show("caseView", t === "case");
  render();
}

/* ---------------------------------------------------------------- opening a vault */
async function openVault(h, ask) {
  if (!(await permitted(h, ask))) {
    vault.pending = h; show("reconnectBtn", true);
    $("vaultChip").innerHTML = `Vault <b>${esc(h.name)}</b> – needs your permission`;
    return false;
  }
  vault.root = h; vault.sync = null; vault.notes.clear(); state.sel = ""; state.root = ""; state.top = ""; state.folded.clear();
  show("reconnectBtn", false);
  await rememberVault(h);
  setStatus(`Reading <b>${esc(h.name)}</b>…`);
  await refresh(true);
  try {
    const wasSetUp = !!caseNote(), added = await ensureFolders();
    await ensureSync();
    if (added.length && wasSetUp) setStatus(`The vault was missing ${plural(added.length, "folder")} – put back: ${added.map(f => `<b>${esc(f)}</b>`).join(", ")}. Nothing else was changed.`, "ok");
  } catch (e) { setStatus("Couldn't check the vault's folders: " + esc(e.message), "err"); }
  show("startView", false); show("tabs", true); show("search", true); show("importBtn", true); show("aiBtn", true); $("panel").hidden = true;
  state.refit = true; setTab("tree");
  if (!caseNote()) { $("setupFolder").textContent = h.name; $("sTitle").value = ""; $("sQuestion").value = ""; $("sFor").value = ""; $("setupDlg").showModal(); }
  return true;
}
async function refresh(first, manual) {
  if (!vault.root || busy || vault.writing) return;
  busy = true;
  try {
    const changed = await scanVault();
    if (!first) { const s = await readSync(); if (s) vault.sync = s; }
    const persons = notesOf("person").length, bad = [...vault.notes.values()].filter(n => n.error);
    $("vaultChip").innerHTML = `<b>${esc(vault.root.name)}</b> · ${plural(persons, "person")}`;
    if (first) setStatus(bad.length ? `${plural(bad.length, "note")} couldn't be read: ${bad.slice(0, 5).map(n => `<b>${esc(n.name)}</b> (${esc(n.error)})`).join(", ")}` : "", bad.length ? "warn" : "");
    if ((changed && !state.dirty) || first) render();
    if (manual) setStatus(changed ? `${plural(changed, "note")} changed.` : "No changes.", "ok");
  } catch (e) { setStatus("Couldn't read the vault: " + esc(e.message), "err"); }
  finally { busy = false; }
}
setInterval(() => { if (vault.root && document.visibilityState === "visible") refresh(false); }, 30000);

async function renderRecent() {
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
  $("vaultChip").innerHTML = `<b>${esc(vault.root.name)}</b> · ${plural(notesOf("person").length, "person")}`;
  const nAnc = ancestryList().length;
  document.querySelector('#tabs [data-tab="case"]').innerHTML = `Case${nAnc ? ` <span class="pill" title="${plural(nAnc, "person")} not yet on Ancestry">${nAnc}</span>` : ""}`;
  const dl = $("searchList"); dl.innerHTML = notesOf("person").map(p => `<option value="${esc(p.name)}">`).join("");
  if (state.tab === "tree") renderTreeView();
  if (state.tab === "people") renderPeople();
  if (state.tab === "case") renderCase();
  if (state.sel && !state.dirty) renderPanel();
}
function renderTreeView() {
  const people = notesOf("person"), empty = $("treeEmpty"), c = caseNote();
  show("gensBox", state.mode === "pedigree"); show("topBox", state.mode === "family"); show("depthBox", state.mode === "family");
  for (const b of document.querySelectorAll("#modeSeg button")) b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode));
  const main = fam.main && fam.main.type === "person" ? fam.main : null;
  if (!people.length || !main) {
    $("stage").innerHTML = ""; empty.hidden = false;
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
  let layout;
  if (state.mode === "pedigree") {
    const root = (state.root && vault.notes.get(state.root)) || main;
    layout = layoutPedigree(root, state.gens - 1, state.folded);
  } else {
    fillTopSelect(main);
    const top = vault.notes.get(state.top) || main;
    layout = layoutFamily(top, state.depth, state.folded);
  }
  const first = !state.bounds;
  renderTree(layout);
  if (first || state.refit) { state.refit = false; fitView(); }
}
/* the "From" list in the family view: the main person's ancestors, nearest first */
function fillTopSelect(main) {
  const opts = [], seen = new Set(), walk = (p, label, d) => {
    if (!p || seen.has(p) || d > 8) return; seen.add(p);
    opts.push({ p, label: `${label}: ${nameOf(p)} ${lifeOf(p)}`, d });
    walk(fatherOf(p), d === 0 ? "Father" : "Ancestor", d + 1); walk(motherOf(p), d === 0 ? "Mother" : "Ancestor", d + 1);
  };
  walk(main, "Main person", 0);
  const gen = d => d === 0 ? "Main person" : d === 1 ? "Parents" : d === 2 ? "Grandparents" : d === 3 ? "Great-grandparents" : `${"Great-".repeat(d - 2)}grandparents`;
  if (!state.top || !vault.notes.get(state.top)) { const gp = opts.find(o => o.d === 2) || opts.find(o => o.d === 1) || opts[0]; state.top = gp.p.path; }
  const cur = vault.notes.get(state.top);
  if (cur && !opts.some(o => o.p === cur)) opts.push({ p: cur, label: `${nameOf(cur)} ${lifeOf(cur)}`, d: 99 });
  const groups = new Map(); for (const o of opts) { const g = o.d === 99 ? "Chosen" : gen(o.d); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(o); }
  $("topSel").innerHTML = [...groups].map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(o => `<option value="${esc(o.p.path)}" ${o.p.path === state.top ? "selected" : ""}>${esc(nameOf(o.p) + " " + lifeOf(o.p))}</option>`).join("")}</optgroup>`).join("");
}

function renderPeople() {
  const q = $("search").value.trim().toLowerCase();
  const people = notesOf("person").filter(p => !q || p.name.toLowerCase().includes(q) || String(p.props.birthPlace || "").toLowerCase().includes(q)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const nm = n => n ? esc(nameOf(n)) : "";
  $("peopleBody").innerHTML = `<p class="muted">${plural(people.length, "person")}${q ? ` matching “${esc(q)}”` : ""}. Click a row to open the person in the tree.</p>
    <table class="list"><thead><tr><th>Name</th><th>Born</th><th>Birth place</th><th>Died</th><th>Father</th><th>Mother</th><th>Side</th></tr></thead><tbody>
    ${people.map(p => `<tr class="clk" data-path="${esc(p.path)}"><td>${esc(nameOf(p))}</td><td>${esc(p.props.born || "")}</td><td>${esc(p.props.birthPlace || "")}</td><td>${esc(p.props.died || "")}</td><td>${nm(fatherOf(p))}</td><td>${nm(motherOf(p))}</td><td>${esc(fam.side.get(p.path) || (fam.main === p ? "main" : ""))}</td></tr>`).join("")}
    </tbody></table>`;
  for (const tr of document.querySelectorAll("#peopleBody tr.clk")) tr.addEventListener("click", () => openPerson(tr.dataset.path, true));
}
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
    ${ancestryHtml()}
    <div class="box"><h3 style="margin-top:0">The case note</h3><p class="muted">Where we left off, next steps and the candidate list – edit them in Obsidian for now.</p><pre class="body">${esc(c.body)}</pre></div>
    <div class="box"><h3 style="margin-top:0">Log</h3>${logs.length ? `<table class="list"><thead><tr><th>Date</th><th>Entry</th><th>Result</th></tr></thead><tbody>${logs.map(l => `<tr><td>${esc(l.props.date || "")}</td><td>${esc(l.name.replace(/^\d{4}-\d{2}-\d{2}\s*/, ""))}<div class="muted" style="font-size:.82rem;white-space:pre-wrap">${esc(l.body)}</div></td><td>${esc(l.props.result || "")}</td></tr>`).join("")}</tbody></table>` : "<p class='muted'>Nothing logged yet.</p>"}</div>`;
  $("cSave").addEventListener("click", async () => {
    try { await saveNote(c, { question: $("cQ").value.trim(), for: $("cFor").value.trim(), status: $("cSt").value }); setStatus("Case saved.", "ok"); render(); }
    catch (e) { setStatus(esc(e.message), "err"); render(); }
  });
  $("cPick").addEventListener("click", chooseMain);
  for (const b of document.querySelectorAll("[data-anc]")) b.addEventListener("click", async () => {
    const n = vault.notes.get(b.dataset.anc); if (!n) return;
    try { b.disabled = true; await markOnAncestry(n); setStatus(`<b>${esc(nameOf(n))}</b> is marked as added to Ancestry.`, "ok"); }
    catch (e) { setStatus(esc(e.message), "err"); }
    render();
  });
  for (const b of document.querySelectorAll("[data-ancgo]")) b.addEventListener("click", () => openPerson(b.dataset.ancgo, true));
  const cm = $("cMain"); if (cm) cm.addEventListener("click", () => openPerson(main.path, true));
}

/* "Not yet on Ancestry" (0.3): people added or changed in Gen Assist since the GEDCOM import */
function ancestryHtml() {
  const list = ancestryList();
  return `<div class="box" id="ancBox"><h3 style="margin-top:0">Not yet on Ancestry${list.length ? ` (${list.length})` : ""}</h3>
    <p class="muted" style="font-size:.85rem">Ancestry can't take a GEDCOM into an existing tree, so these have to be entered there by hand. Names, dates, places and family links are compared with the GEDCOM import; DNA data and research notes stay in Gen Assist. Tick a person once they're on Ancestry – a later change puts them back on the list.</p>
    ${list.length ? `<table class="list"><thead><tr><th>Person</th><th>What</th><th>Details</th><th></th></tr></thead><tbody>${list.map(x => `<tr>
      <td><button class="lnk" data-ancgo="${esc(x.n.path)}">${esc(nameOf(x.n))}</button> <span class="muted">${esc(lifeOf(x.n))}</span></td>
      <td>${x.kind === "new" ? "New in Gen Assist" : "Changed"}</td>
      <td style="font-size:.85rem">${x.kind === "new" ? esc([x.n.props.born && "born " + x.n.props.born, x.n.props.birthPlace, fatherOf(x.n) && "father " + nameOf(fatherOf(x.n)), motherOf(x.n) && "mother " + nameOf(motherOf(x.n))].filter(Boolean).join(" · ")) : x.changes.map(esc).join("<br>")}</td>
      <td><button class="btn small" data-anc="${esc(x.n.path)}" title="I've entered this on Ancestry – take it off the list">✓ Added to Ancestry</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Nothing – Ancestry is up to date with Gen Assist.</p>`}</div>`;
}

/* ---------------------------------------------------------------- the person panel */
const FIELDS = [
  ["Name", [["givenName", "Given name(s)"], ["patronymic", "Patronymic"], ["farmName", "Farm / surname"], ["sex", "Sex", ["", "M", "F", "U"]]]],
  ["Life", [["born", "Born"], ["birthPlace", "Birth place"], ["birthFarm", "Birth farm"], ["birthParish", "Birth parish"], ["birthCounty", "Birth county"], ["baptised", "Baptised"], ["died", "Died"], ["deathPlace", "Death place"], ["emigrated", "Emigrated (year, country)"]]],
  ["DNA", [["cM", "Shared cM"], ["segments", "Segments"], ["estRelationship", "Est. relationship"], ["dnaCompany", "Company"], ["dnaUsername", "Username"], ["cluster", "Cluster"]]],
  ["Research", [["thread", "Loose thread status"], ["hunch", "Hunch"]]],
];
function openPerson(path, centre) {
  state.sel = path; state.dirty = false;
  if (centre && state.tab !== "tree") setTab("tree"); else render();
  renderPanel();
  if (centre) { const n = vault.notes.get(path); if (n && !document.querySelector(`#stage .card[data-path="${CSS.escape(path)}"]`)) { state.root = path; state.mode = "pedigree"; render(); } centreOn(path); }
}
function renderPanel() {
  const n = vault.notes.get(state.sel), P = $("panel");
  if (!n) { P.hidden = true; return; }
  P.hidden = false;
  const link = x => x ? `<button class="lnk" data-go="${esc(x.path)}">${esc(nameOf(x))}</button> <span class="muted">${esc(lifeOf(x))}</span>` : "";
  const f = fatherOf(n), m = motherOf(n), kids = childrenOf(n), parts = partnersOf(n);
  const sibs = new Set(); for (const par of [f, m]) if (par) for (const c of childrenOf(par)) if (c !== n) sibs.add(c);
  const links = asList(n.props.treeLinks).map(String).filter(Boolean);
  const host = u => { try { const h = new URL(u).hostname.replace(/^www\./, ""); return /ancestry/.test(h) ? "Ancestry" : /myheritage/.test(h) ? "MyHeritage" : /familysearch/.test(h) ? "FamilySearch" : /geni/.test(h) ? "Geni" : h; } catch { return "Link"; } };
  const back = allNotes().filter(x => x !== n && x.type !== "person" && linkTargets(x.text).some(t => resolve(t) === n));
  P.innerHTML = `<div class="panel-head"><h2>${esc(nameOf(n))}</h2><button class="btn small" id="pClose" title="Close the panel">✕</button></div>
    <div class="muted" style="font-size:.85rem">${esc(n.name)}.md · ${esc(fam.main === n ? "main person" : fam.side.get(n.path) || "not related to the main person (yet)")}</div>
    <div class="actions">
      ${fam.main !== n ? `<button class="btn small" id="pMain" title="Draw the tree from this person's point of view">Set as main person</button>` : ""}
      <button class="btn small" id="pRoot" title="Show this person's ancestors">Ancestors from here</button>
      <button class="btn small" id="pTop" title="Show everyone descending from this person">Family from here</button>
    </div>
    ${links.length ? `<div class="actions">${links.map(u => `<a class="btn small" href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))} ↗</a>`).join("")}</div>` : ""}
    <fieldset><legend>Family</legend>
      <div class="rel">Father: ${f ? link(f) : `<button class="lnk" data-addrel="father">＋ add</button>`}</div>
      <div class="rel">Mother: ${m ? link(m) : `<button class="lnk" data-addrel="mother">＋ add</button>`}</div>
      ${parts.length ? `<div class="rel">Partner${parts.length > 1 ? "s" : ""}: ${parts.map(link).join(", ")}</div>` : ""}
      ${kids.length ? `<div class="rel">Children: ${kids.map(link).join(", ")}</div>` : ""}
      ${sibs.size ? `<div class="rel">Siblings: ${[...sibs].sort(byBirth).map(link).join(", ")}</div>` : ""}
    </fieldset>
    <form id="pForm">${FIELDS.map(([g, fs]) => `<fieldset><legend>${g}</legend>${fs.map(([k, label, opts]) => `<div class="f"><label for="p_${k}">${esc(label)}</label>${opts
      ? `<select id="p_${k}" name="${k}">${opts.map(o => `<option ${String(n.props[k] || "") === o ? "selected" : ""}>${o}</option>`).join("")}</select>`
      : `<input id="p_${k}" name="${k}" value="${esc(asText(n.props[k]))}">`}</div>`).join("")}</fieldset>`).join("")}
      <fieldset><legend>Family trees online</legend><textarea class="wide" name="treeLinks" id="p_treeLinks" style="min-height:50px" placeholder="One web address per line">${esc(links.join("\n"))}</textarea></fieldset>
      <fieldset><legend>Notes</legend><textarea class="wide" name="body" id="p_body">${esc(n.body)}</textarea></fieldset>
      <div class="actions"><button class="btn primary" type="submit" id="pSave">Save</button><span class="muted" id="pHint" style="font-size:.82rem"></span></div>
    </form>
    ${back.length ? `<fieldset><legend>Linked from</legend>${back.map(b => `<div class="rel">${esc(b.name)} <span class="muted">(${esc(b.type)})</span></div>`).join("")}</fieldset>` : ""}`;
  $("pClose").addEventListener("click", () => { state.sel = ""; state.dirty = false; P.hidden = true; render(); });
  const pm = $("pMain"); if (pm) pm.addEventListener("click", () => setMain(n));
  $("pRoot").addEventListener("click", () => { state.root = n.path; state.mode = "pedigree"; state.refit = true; render(); });
  $("pTop").addEventListener("click", () => { state.top = n.path; state.mode = "family"; state.refit = true; render(); });
  for (const b of P.querySelectorAll("[data-go]")) b.addEventListener("click", () => openPerson(b.dataset.go, true));
  for (const b of P.querySelectorAll("[data-addrel]")) b.addEventListener("click", () => addParent(n, b.dataset.addrel));
  $("pForm").addEventListener("input", () => { state.dirty = true; $("pHint").textContent = "Not saved yet"; });
  $("pForm").addEventListener("submit", e => { e.preventDefault(); savePerson(n); });
}
async function savePerson(n) {
  const fd = new FormData($("pForm")), changes = {};
  for (const [, fs] of FIELDS) for (const [k] of fs) changes[k] = String(fd.get(k) ?? "").trim();
  changes.treeLinks = String(fd.get("treeLinks") || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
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
    }
    state.sel = saved.path; state.dirty = false; setStatus(msg, "ok"); render();
  } catch (e) { state.dirty = false; setStatus(esc(e.message), "err"); render(); }
}
async function setMain(n) {
  const c = caseNote();
  if (!c) { setStatus("Set up the case first (Case tab).", "warn"); return; }
  try { await saveNote(c, { mainPerson: toLink(n.name) }); state.root = ""; state.top = ""; state.refit = true; state.mode = "pedigree"; setStatus(`<b>${esc(nameOf(n))}</b> is now the main person.`, "ok"); render(); }
  catch (e) { setStatus(esc(e.message), "err"); }
}

/* ---------------------------------------------------------------- picking a person (main person, a parent) */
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
    for (const b of $("pickList").querySelectorAll("[data-pick]")) b.addEventListener("click", () => { dlg.close(); onPick(vault.notes.get(b.dataset.pick)); });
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
  list(); dlg.showModal(); $("pickQ").focus();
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
      const props = { type: "person", givenName: given, patronymic, farmName: farm, sex: role === "father" ? "M" : "F", born, birthPlace: "", birthFarm: "", birthParish: "", birthCounty: "", baptised: "", died: "", deathPlace: "", father: "", mother: "", partners: [], emigrated: "", treeLinks: [], cM: "", segments: "", estRelationship: "", dnaCompany: "", dnaUsername: "", cluster: "", thread: "", hunch: "", gedcomId: "", gaId: newGaId(), aliases: [] };
      try { const p = await createNote("person", base, props, PERSON_KEYS, ""); await link(p); } catch (e) { setStatus(esc(e.message), "err"); }
    },
  });
}

/* ---------------------------------------------------------------- GEDCOM import */
async function startImport(file) {
  const dlg = $("importDlg"), body = $("importBody");
  let g, dec;
  try { dec = decodeGedcom(await file.arrayBuffer()); g = parseGedcom(dec.text); }
  catch (e) { setStatus("Couldn't read that file: " + esc(e.message), "err"); return; }
  if (!g.persons.size) { setStatus(`<b>${esc(file.name)}</b> has no people in it – is it a GEDCOM file?`, "err"); return; }
  const plan = planImport(g), sample = [...g.persons.values()].slice(0, 8);
  const withParents = [...g.persons.values()].filter(p => p.father || p.mother).length;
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
    <p class="muted" style="margin-bottom:4px">The first few people:</p>
    <div class="picklist">${sample.map(p => `<div style="padding:5px 10px;border-bottom:1px solid var(--border)"><b>${esc(plan.names.get(p.id))}</b> <span class="muted">${esc((p.birth || p.bapt || {}).place || "")}</span></div>`).join("")}</div>
    <div class="progress" id="impProg" hidden><div></div></div>
    <div class="row"><button class="btn" id="impCancel">Cancel</button><button class="btn primary" id="impGo">Import ${g.persons.size - plan.existing.size} people</button></div>`;
  $("impCancel").addEventListener("click", () => dlg.close());
  $("impGo").addEventListener("click", async () => {
    $("impGo").disabled = true; $("impCancel").disabled = true; $("impProg").hidden = false;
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

/* ---------------------------------------------------------------- wiring */
$("openBtn").addEventListener("click", pickFolder);
$("openBtn2").addEventListener("click", pickFolder);
$("reconnectBtn").addEventListener("click", () => vault.pending && openVault(vault.pending, true));
for (const b of document.querySelectorAll("#tabs button")) b.addEventListener("click", () => setTab(b.dataset.tab));
for (const b of document.querySelectorAll("#modeSeg button")) b.addEventListener("click", () => { state.mode = b.dataset.mode; state.refit = true; render(); });
$("gens").addEventListener("change", () => { state.gens = +$("gens").value; state.refit = true; render(); });
$("depth").addEventListener("change", () => { state.depth = +$("depth").value; state.refit = true; render(); });
$("topSel").addEventListener("change", () => { state.top = $("topSel").value; state.refit = true; render(); });
$("zoomIn").addEventListener("click", () => { const r = $("viewport").getBoundingClientRect(); zoomAt(1.2, r.width / 2, r.height / 2); });
$("zoomOut").addEventListener("click", () => { const r = $("viewport").getBoundingClientRect(); zoomAt(1 / 1.2, r.width / 2, r.height / 2); });
$("fitBtn").addEventListener("click", fitView);
$("importBtn").addEventListener("click", () => $("gedFile").click());
$("aiBtn").addEventListener("click", startAiSession);
$("gedFile").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) startImport(f); });
$("search").addEventListener("change", () => { const n = resolve($("search").value); if (n && n.type === "person") { openPerson(n.path, true); $("search").value = ""; } else if (state.tab === "people") renderPeople(); });
$("search").addEventListener("input", () => { if (state.tab === "people") renderPeople(); });
$("stage").addEventListener("click", e => {
  const fb = e.target.closest("[data-fold]");
  if (fb) { const p = fb.dataset.fold; state.folded.has(p) ? state.folded.delete(p) : state.folded.add(p); render(); return; }
  const add = e.target.closest("[data-add]");
  if (add) { const c = vault.notes.get(add.dataset.child); if (c) addParent(c, add.dataset.add); return; }
  const card = e.target.closest(".card[data-path]");
  if (card) { state.sel = card.dataset.path; state.dirty = false; render(); renderPanel(); }
});
$("stage").addEventListener("dblclick", e => {
  const card = e.target.closest(".card[data-path]");
  if (card) { if (state.mode === "pedigree") state.root = card.dataset.path; else state.top = card.dataset.path; state.refit = true; render(); }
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
  await renderRecent();
  const last = (await recentVaults())[0];
  if (last) {
    try { if (await permitted(last.handle, false)) { await openVault(last.handle, false); return; } } catch {}
    vault.pending = last.handle; show("reconnectBtn", true);
    $("vaultChip").innerHTML = `Last vault: <b>${esc(last.name)}</b> – press Reconnect`;
  }
})();
