/* ---------------------------------------------------------------- 0.5: shared matches and AutoClusters
   A DNA match's shared matches are in its `sharedMatches` property, one per line: a link to a person in the vault
   ("[[Kari Lien 1950]]") or a plain name with cM ("Kari Nilsen (52 cM)"). Sharing goes both ways: if A lists B, B shares A. */

function sharedEntries(n) {
  return asList(n.props.sharedMatches).map(String).map(s => s.trim()).filter(Boolean).map(s => {
    const t = firstLink(s), note = t ? resolve(t) : null;
    const cmM = s.match(/(\d+(?:[.,]\d+)?)\s*cM/i);
    const name = note ? nameOf(note) : stripLinks(s).replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
    return { note: note && note.type === "person" ? note : null, name, cm: note ? String(note.props.cM || "") : (cmM ? cmM[1] : "") };
  });
}
/* who shares with whom: key = a person note's path, or "name:<name>" for someone not in the vault */
function sharedGraph() {
  return cached("shared", () => {
    const g = new Map(), names = new Map(), add = (a, b) => { if (a === b) return; if (!g.has(a)) g.set(a, new Set()); g.get(a).add(b); };
    for (const n of notesOf("person")) for (const e of sharedEntries(n)) {
      const k = e.note ? e.note.path : "name:" + e.name.toLowerCase();
      if (!e.note) { const old = names.get(k); if (!old || (!old.cm && e.cm)) names.set(k, { name: e.name, cm: e.cm }); }
      add(n.path, k); add(k, n.path);
    }
    return { g, names };
  });
}
/* 🌳 in the tree, 🧩 loose, ➕ not in the vault */
function treeStatus(note) {
  if (!note) return { icon: "➕", label: "Not in the vault", cls: "out" };
  if (fam.mainComp !== null && fam.comp.get(note.path) === fam.mainComp) return { icon: "🌳", label: "In the tree", cls: "in" };
  return { icon: "🧩", label: "Loose – in the vault, not connected", cls: "loose" };
}
const statusHtml = note => { const s = treeStatus(note); return `<span class="tstat ${s.cls}" title="${esc(s.label)}">${s.icon} ${esc(s.label.split(" –")[0])}</span>`; };
const dnaTabs = () => `<div class="seg" style="margin-bottom:12px">${[["list", "Matches"], ["shared", "Shared matches"], ["clusters", "AutoClusters"]].map(([k, l]) => `<button data-dnatab="${k}" aria-pressed="${(state.dnaTab || "list") === k}">${l}</button>`).join("")}</div>`;
function wireDnaTabs(el) { for (const b of el.querySelectorAll("[data-dnatab]")) b.addEventListener("click", () => { state.dnaTab = b.dataset.dnatab; renderDna(); }); }

/* ---- the Shared matches tab: pick a match, see everyone you share, and who of them share with each other */
function renderShared() {
  const body = $("dnaBody"), { g, names } = sharedGraph();
  const matches = notesOf("person").filter(isMatch).sort((a, b) => (parseFloat(b.props.cM) || 0) - (parseFloat(a.props.cM) || 0));
  if (!state.sharedOf || !vault.notes.get(state.sharedOf)) state.sharedOf = (matches.find(m => g.has(m.path)) || matches[0] || {}).path;
  const m = vault.notes.get(state.sharedOf);
  const keys = m ? [...(g.get(m.path) || [])] : [];
  const rows = keys.map(k => { const note = k.startsWith("name:") ? null : vault.notes.get(k), info = note ? { name: nameOf(note), cm: String(note.props.cM || "") } : names.get(k) || { name: k.slice(5), cm: "" };
    const also = keys.filter(o => o !== k && g.get(k) && g.get(k).has(o)).map(o => o.startsWith("name:") ? (names.get(o) || {}).name : nameOf(vault.notes.get(o)));
    return { k, note, ...info, also }; }).sort((a, b) => (parseFloat(b.cm) || 0) - (parseFloat(a.cm) || 0));
  body.innerHTML = `<h2 style="margin-top:0">DNA matches</h2>${dnaTabs()}
    ${!matches.length ? `<p class="muted">No DNA matches yet.</p>` : `<p>Shared matches of <select id="sharedSel">${matches.map(x => `<option value="${esc(x.path)}" ${m && x.path === m.path ? "selected" : ""}>${esc(nameOf(x))} – ${esc(x.props.cM)} cM${g.has(x.path) ? ` (${g.get(x.path).size} shared)` : ""}</option>`).join("")}</select>
      ${m ? statusHtml(m) : ""} <button class="lnk" id="sharedEdit">Edit the list</button></p>
      <p class="muted" style="font-size:.85rem">Everyone listed shares DNA with both the tester and ${m ? esc(nameOf(m)) : "this match"}. People who also share with each other are marked <span class="pill dna">triangulates</span> – a good sign they descend from the same couple. Add shared matches in the person panel (one per line: a link to someone in the vault, or a name with cM).</p>
      ${!rows.length ? `<p class="muted">No shared matches recorded for this match yet.</p>` : `<table class="list"><thead><tr><th>Shared match</th><th>cM</th><th>In the tree?</th><th>Also shares with</th></tr></thead><tbody>${rows.map(r => `<tr${r.note ? ` class="clk" data-open="${esc(r.note.path)}"` : ""}>
        <td>${esc(r.name)}${r.note && r.note.props.dnaUsername ? `<div class="muted" style="font-size:.78rem">${esc(r.note.props.dnaUsername)}</div>` : ""}</td><td>${esc(r.cm)}</td><td>${statusHtml(r.note)}</td>
        <td style="font-size:.85rem">${r.also.length ? `<span class="pill dna">triangulates</span> ${esc(r.also.join(", "))}` : "<span class='muted'>–</span>"}</td></tr>`).join("")}</tbody></table>
        <p class="muted">${plural(rows.length, "shared match")}: ${rows.filter(r => treeStatus(r.note).cls === "in").length} in the tree, ${rows.filter(r => treeStatus(r.note).cls === "loose").length} loose, ${rows.filter(r => !r.note).length} not in the vault.</p>`}`}`;
  wireDnaTabs(body); wirePage(body);
  const sel = $("sharedSel"); if (sel) sel.addEventListener("change", () => { state.sharedOf = sel.value; renderShared(); });
  const ed = $("sharedEdit"); if (ed) ed.addEventListener("click", () => openPerson(m.path, true));
}

/* ---- AutoClusters: matches in a cM range, grouped by who shares with whom (like MyHeritage's AutoClusters) */
const AC_COLOURS = ["#e57373", "#64b5f6", "#81c784", "#ffb74d", "#ba68c8", "#4db6ac", "#f06292", "#a1887f", "#90a4ae", "#dce775", "#7986cb", "#ffd54f"];
function autoClusters(min, max) {
  return cached(`ac:${min}:${max}`, () => {
    const { g } = sharedGraph();
    const nodes = notesOf("person").filter(n => { const v = parseFloat(String(n.props.cM).replace(",", ".")); return isMatch(n) && v >= min && v <= max; })
      .sort((a, b) => parseFloat(b.props.cM) - parseFloat(a.props.cM));
    const inSet = new Set(nodes.map(n => n.path)), adj = new Map(nodes.map(n => [n.path, new Set([...(g.get(n.path) || [])].filter(k => inSet.has(k)))]));
    const done = new Set(), clusters = [];
    for (const n of nodes) {
      if (done.has(n.path) || !adj.get(n.path).size) continue;
      const c = [n.path]; done.add(n.path);
      for (let grown = true; grown;) {
        grown = false;
        const cand = new Set(); for (const p of c) for (const q of adj.get(p)) if (!done.has(q)) cand.add(q);
        const scored = [...cand].map(q => ({ q, links: c.filter(p => adj.get(q).has(p)).length })).sort((a, b) => b.links - a.links);
        for (const { q, links } of scored) if (links >= Math.max(1, Math.ceil(c.length / 2))) { c.push(q); done.add(q); grown = true; }
      }
      clusters.push(c.map(p => vault.notes.get(p)));
    }
    return { clusters: clusters.filter(c => c.length > 1).concat(clusters.filter(c => c.length === 1)), loners: nodes.filter(n => !done.has(n.path)), adj, total: nodes.length };
  });
}
function renderClusters() {
  const body = $("dnaBody"), min = state.acMin ?? 20, max = state.acMax ?? 400, main = mainPerson();
  const { clusters, loners, adj, total } = autoClusters(min, max);
  const order = clusters.flat().slice(0, 120), idx = new Map(); clusters.forEach((c, i) => c.forEach(n => idx.set(n.path, i)));
  const grid = order.length ? `<div class="acwrap"><table class="acgrid"><tbody>${order.map(a => `<tr><th title="${esc(nameOf(a))}" data-open="${esc(a.path)}">${esc(nameOf(a).slice(0, 22))}</th>${order.map(b => {
      const same = idx.get(a.path) === idx.get(b.path), link = a === b || adj.get(a.path).has(b.path);
      const col = !link ? "" : same ? AC_COLOURS[idx.get(a.path) % AC_COLOURS.length] : "#c9c2b6";
      return `<td style="${col ? `background:${col}` : ""}" title="${esc(nameOf(a))} × ${esc(nameOf(b))}"></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>` : "";
  const common = c => { const cnt = new Map(); if (main) for (const n of c) if (treeStatus(n).cls === "in") for (const r of relationship(main, n)) { const k = r.anc.map(nameOf).join(" & "); cnt.set(k, (cnt.get(k) || 0) + 1); } return [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 3); };
  body.innerHTML = `<h2 style="margin-top:0">DNA matches</h2>${dnaTabs()}
    <p>Matches between <input id="acMin" type="number" value="${min}" style="width:70px"> and <input id="acMax" type="number" value="${max}" style="width:70px"> cM, grouped by who shares with whom. <span class="muted">${total} matches in the range, ${clusters.filter(c => c.length > 1).length} clusters${loners.length ? `, ${loners.length} with no shared matches in the range` : ""}.</span></p>
    <p class="muted" style="font-size:.85rem">Like MyHeritage's AutoClusters: each coloured block is a group of matches who mostly share with each other – usually descendants of the same ancestral couple. Grey squares are shared matches across groups. Built from the shared matches you have recorded, so the more you record, the better it gets.</p>
    ${!clusters.length ? `<p class="muted">No clusters yet – record shared matches on your DNA matches (person panel › Shared matches).</p>` : `${grid}${order.length < clusters.flat().length ? `<p class="muted">The grid shows the first 120 matches.</p>` : ""}
      <div class="cards wide" style="margin-top:14px">${clusters.map((c, i) => `<div class="pcard segcard" style="border-top:5px solid ${AC_COLOURS[i % AC_COLOURS.length]}">
        <div class="nm">Cluster ${i + 1} <span class="muted" style="font-weight:400">· ${plural(c.length, "match")}</span></div>
        <ul class="plain" style="margin-top:6px">${c.map(n => `<li><button class="lnk" data-open="${esc(n.path)}">${esc(nameOf(n))}</button> <span class="muted">${esc(n.props.cM)} cM</span> ${statusHtml(n)}</li>`).join("")}</ul>
        ${common(c).length ? `<div style="font-size:.82rem;margin-top:6px"><b>Common ancestors of the placed members:</b> ${common(c).map(([k, v]) => `${esc(k)} <span class="muted">(${v})</span>`).join("; ")}</div>` : ""}</div>`).join("")}</div>
      <div class="actions"><button class="btn" id="acSave" title="Write Cluster 1, 2, … into each clustered match's Cluster field">Save the cluster numbers on the matches</button></div>`}`;
  wireDnaTabs(body); wirePage(body);
  for (const th of body.querySelectorAll("th[data-open]")) th.addEventListener("click", () => openPerson(th.dataset.open, true));
  const upd = () => { state.acMin = +$("acMin").value || 0; state.acMax = +$("acMax").value || 4000; renderClusters(); };
  $("acMin").addEventListener("change", upd); $("acMax").addEventListener("change", upd);
  const save = $("acSave");
  if (save) save.addEventListener("click", async () => {
    const members = clusters.flatMap((c, i) => c.map(n => [n, `AutoCluster ${i + 1}`])).filter(([n, v]) => String(n.props.cluster || "") !== v);
    if (!save.dataset.sure) { save.dataset.sure = "1"; save.textContent = `Click again to write the cluster on ${plural(members.length, "match")} (it replaces what's in their Cluster field)`; return; }
    save.disabled = true; let done = 0;
    try { for (const [n, v] of members) { await saveNote(vault.notes.get(n.path), { cluster: v }); done++; } await addLog("AutoClusters saved", `${done} matches`, `Cluster numbers written for matches between ${min} and ${max} cM.`); setStatus(`Cluster numbers saved on ${plural(done, "match")}.`, "ok"); }
    catch (e) { setStatus(`Stopped after ${done}: ${esc(e.message)}`, "err"); }
    render();
  });
}
