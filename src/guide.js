/* ---------------------------------------------------------------- the built-in guide (0.8)
   Three things, as in Horizons:
   1. HELP – a short help panel for the page you're on (the ? button in the header).
   2. TOUR – a guided walk through the whole app, from Settings or About.
   3. Test mode – the Try steps of each release (from CHANGELOG.md, copied in by build.py),
      with a Show me button that opens the right page and lights up the right thing.
   Every page is named exactly as the menu names it. A test checks that each step still
   points at something that exists. */

const HELP = {
  home: ["Home", `<p>The case at a glance, and where to start again after a break.</p>
    <ul><li>The counts: people, each side, DNA matches, loose segments, gaps and open to-dos. Click one to go there.</li>
    <li><b>Open to-dos</b> gathers the research to-dos you wrote on people's notes.</li>
    <li><b>Latest log</b> is what you and Claude did last.</li></ul>`],
  tree: ["Tree", `<p>The family tree, in three views: <b>Ancestors</b> (direct ancestors, fanning out to the right), <b>Family</b> (the whole family below someone, with siblings and children) and <b>Fan</b> (ancestors in a half circle).</p>
    <ul><li>Click a card to open the person; right-click it for more.</li>
    <li>The <b>pills</b> on top filter the tree – click one to pick out a side, the DNA matches or a colour group.</li>
    <li><b>Colour</b> can shade the cards by birth parish or county, to spot lineages from the same area.</li>
    <li><b>📍 Places</b> adds a pill for each of the commonest birth places among the people the other filters keep – so <b>DNA match</b> plus <b>Places</b> shows which parishes your matches' families come from. <b>No place</b> counts the people with nothing written down, so you can see how much of the picture is missing. Only the ten commonest get a pill; use <b>Born in…</b> for the rest.</li>
    <li><b>⌂</b> goes back to the 🏠 main person; <b>Fit</b> puts the whole tree on screen.</li>
    <li>Drag to pan, Ctrl+scroll to zoom, like an Obsidian canvas.</li>
    <li><b>Picture ▾</b> saves the tree as it looks now, or prints it.</li></ul>`],
  people: ["People", `<p>Everyone in the vault, as a list or cards. Type in the box to narrow it down, and click a person to open them in the tree.</p>`],
  dna: ["DNA matches", `<p>Every DNA match in the vault, from MyHeritage and Ancestry together. Three tabs:</p>
    <ul><li><b>Matches</b> – cM, segments, relationship, company, cluster, colour groups, side, and whether the person is <b>🌳 in the tree</b> or <b>🧩 in a loose segment</b>.</li>
    <li><b>Shared matches</b> – for one match, everyone you share with them, each marked 🌳, 🧩 or <b>➕ not in the vault</b>. Those marked <i>triangulates</i> also share with each other, which is a much stronger signal.</li>
    <li><b>AutoClusters</b> – matches in a cM range grouped by who they share with, as coloured blocks. The cluster numbers can be saved onto the matches.</li></ul>`],
  explore: ["Explore", `<p>Browse every note in the vault by kind – persons, sources, cases and log entries – and read any of them as it is written.</p>`],
  case: ["Case", `<p>The case note: the research question, who it is for, the known side, and the log of everything done so far.</p>`],
  loose: ["Loose segments", `<p>Groups of people with no path to the main person – usually a DNA match and the family you built out from them.</p>
    <ul><li><b>From the GEDCOM import</b> means a connection was lost on the way; <b>Added here</b> means you are working on it.</li>
    <li>Click a group to draw it on its own in the tree.</li></ul>`],
  missing: ["Missing information", `<p>Two tabs. <b>Missing</b> lists gaps for the people who matter – three generations from the main person, plus the DNA matches and connectors. <b>Consistency check</b> goes through the whole vault for impossible or suspicious dates.</p>`],
  ancestry: ["Not yet on Ancestry", `<p>Ancestry can't take a GEDCOM into an existing tree, so everything you add or change here has to be entered there by hand. This is the list of what's left, with the date each person was added.</p>`],
  about: ["About", `<p>How Genesis works, the workflow with Claude and the big platforms, and the roadmap of what's coming.</p>`],
  settings: ["Settings", `<p>Backups, the guided tour, the test steps for this release, and the keyboard shortcuts.</p>`],
};
function showHelp() {
  const [title, body] = HELP[state.page] || ["Genesis", "<p>No help for this page yet.</p>"];
  $("pickBody").innerHTML = `<h2 style="margin-top:0">${esc(title)}</h2>${body}
    <div class="actions"><button class="btn primary" id="helpClose">Close</button><button class="btn" id="helpTour" title="A guided walk through the whole app">Take the tour</button></div>`;
  $("pickDlg").showModal();
  $("helpClose").addEventListener("click", () => $("pickDlg").close());
  $("helpTour").addEventListener("click", () => { $("pickDlg").close(); startTour(); });
}

/* ---------------------------------------------------------------- the tour */
const TOUR = [
  ["home", "#homeBody", "Home", "This is where Genesis opens: the case in numbers, your open to-dos and the latest log. After a break of a month or two, start here."],
  ["tree", "#modeSeg", "Three views of the tree", "<b>Ancestors</b> shows direct ancestors fanning out to the right. <b>Family</b> shows a whole family below someone, siblings and children included. <b>Fan</b> draws the ancestors in a half circle."],
  ["tree", "#pillBar", "The pills filter the tree", "Each pill counts the people it covers – a side, the DNA matches, the connectors between them, a loose thread, or one of your colour groups. Click one and the rest is dimmed or hidden."],
  ["tree", "#homeBtn", "Back to the main person", "The main person has a 🏠 on a gold card. Wherever you have wandered, this button (or the Home key) draws the tree around them again."],
  ["tree", "#placesToggle", "Places as pills", "Turn this on and each of the commonest birth places gets its own pill, with a count. The counts follow the other filters, so clicking <b>🧬 DNA match</b> first and then looking here tells you which parishes your matches come from – a question an Ancestry tree can't answer. <b>No place</b> shows how many people have nothing written down."],
  ["tree", "#colourBy", "Colour by birth place", "People moved very little a hundred years ago, so birth place is nearly as strong a signal as a surname. Shade the cards by parish or county and the same colour turning up in unrelated branches is worth a look."],
  ["tree", "#pictureBtn", "Save or print the tree", "Saves the tree exactly as it looks now, filters and all, as a picture to share, or prints it."],
  ["people", "#peopleBody", "People", "Everyone in the vault, as a list or cards. Click anyone to open them in the tree."],
  ["dna", "#dnaBody", "DNA matches", "All your matches from both companies in one place. The tabs along the top take you to <b>Shared matches</b> for one person, and to <b>AutoClusters</b>, which groups matches by who they share with."],
  ["loose", "#looseBody", "Loose segments", "The groups with no path to the main person yet. This is where most of the work happens: tracing each group back until something overlaps."],
  ["missing", "#missingBody", "Missing information", "Gaps for the people who matter, and a check of the whole vault for impossible dates – a child born before a parent, a death before a birth."],
  ["ancestry", "#ancestryBody", "Not yet on Ancestry", "Everything you worked out here that still has to be typed into Ancestry by hand."],
  ["case", "#caseBody", "The case", "The research question, who the case is for, and the log of everything done."],
  ["explore", "#exploreBody", "Explore", "Every note in the vault, by kind, exactly as it is written. The same notes open in Obsidian."],
  ["home", "#aiBtn", "Start AI session", "Copies a start prompt to the clipboard: the standing instructions plus where this case stands. Paste it into a new chat with Claude and carry on from there. The app itself never sends anything anywhere."],
  ["home", "#searchBox", "Find a person", "Type a name – the number of hits is shown first, with a pill on each one. The / key puts the cursor here."],
  ["settings", "#backupBox", "Backups", "A backup is a zip of the whole vault, made before every import. You can keep them in the vault or on a USB stick."],
  ["about", "#aboutBody", "About", "How it works, the workflow with Claude and the big platforms, and the roadmap."],
];
const tour = { on: false, i: 0, run: 0, steps: [] };
function tourBox() {
  let b = $("tourBox");
  if (!b) {
    b = document.createElement("div"); b.id = "tourBox"; b.innerHTML = `<div id="tourRing"></div><div id="tourCard"></div>`;
    document.body.appendChild(b);
  }
  return b;
}
async function startTour(steps, title) {
  tour.steps = steps || TOUR.map(([page, sel, head, text]) => ({ page, sel, head, text }));
  tour.title = title || "Getting started";
  tour.on = true; tour.i = 0; tourBox().hidden = false;
  await tourStep(0);
}
function endTour() { tour.on = false; const b = $("tourBox"); if (b) b.hidden = true; }
async function tourStep(i) {
  if (!tour.on) return;
  tour.i = Math.max(0, Math.min(tour.steps.length - 1, i));
  const s = tour.steps[tour.i], run = ++tour.run;
  const ring = $("tourRing"), card = $("tourCard");
  /* the text first, so the card never shows the step before while a page opens */
  card.innerHTML = `<div class="muted" style="font-size:.8rem">${esc(tour.title)} · ${tour.i + 1} of ${tour.steps.length}</div>
    <h3>${esc(s.head)}</h3><p>${s.text}</p>
    <div class="actions"><button class="btn" id="tourBack"${tour.i ? "" : " disabled"}>Back</button>
      <button class="btn primary" id="tourNext">${tour.i === tour.steps.length - 1 ? "Done" : "Next"}</button>
      <button class="btn" id="tourEnd">Close</button></div>`;
  $("tourBack").addEventListener("click", () => tourStep(tour.i - 1));
  $("tourNext").addEventListener("click", () => tour.i === tour.steps.length - 1 ? endTour() : tourStep(tour.i + 1));
  $("tourEnd").addEventListener("click", endTour);
  if (s.page && state.page !== s.page) { setPage(s.page); await new Promise(r => setTimeout(r, 120)); }
  if (run !== tour.run || !tour.on) return;                                          /* Next was clicked while the page opened – that step draws itself */
  const el = s.sel ? document.querySelector(s.sel) : null;
  if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", behavior: "instant" });
  if (el) {
    const r = el.getBoundingClientRect(), pad = 6;
    ring.hidden = false;
    Object.assign(ring.style, { left: `${Math.max(2, r.left - pad)}px`, top: `${Math.max(2, r.top - pad)}px`,
      width: `${Math.min(innerWidth - 8, r.width + pad * 2)}px`, height: `${Math.min(innerHeight - 8, r.height + pad * 2)}px` });
    const below = r.bottom + 190 < innerHeight;
    Object.assign(card.style, { transform: "", left: `${Math.min(Math.max(12, r.left), innerWidth - 400)}px`,
      top: below ? `${r.bottom + 14}px` : "", bottom: below ? "" : `${innerHeight - r.top + 14}px` });
  } else {
    ring.hidden = true;
    Object.assign(card.style, { left: "50%", top: "50%", bottom: "", transform: "translate(-50%,-50%)" });
  }
}

/* ---------------------------------------------------------------- test mode: the Try steps of each release */
function tryDone(v) { try { return new Set(JSON.parse(localStorage.getItem("ga-try:" + v) || "[]")); } catch (e) { return new Set(); } }
function tryMark(v, i, on) {
  const s = tryDone(v); on ? s.add(i) : s.delete(i);
  try { localStorage.setItem("ga-try:" + v, JSON.stringify([...s])); } catch (e) { }
}
function releaseOf(v) { return (typeof TRY_RELEASES !== "undefined" ? TRY_RELEASES : []).find(r => r.version === v) || (TRY_RELEASES || [])[0]; }
function testBoxHtml(v) {
  const rel = releaseOf(v); if (!rel) return "";
  const done = tryDone(rel.version), all = (typeof TRY_RELEASES !== "undefined" ? TRY_RELEASES : []);
  return `<div class="box" id="testBox"><h3 style="margin-top:0">Test this release</h3>
    <p>The steps from the release notes, to try in your own vault. They only look at things or use your real work – nothing is created just to test.</p>
    <div class="f"><label for="testVer">Release</label><select id="testVer">${all.map(r => `<option value="${esc(r.version)}"${r.version === rel.version ? " selected" : ""}>${esc(r.version)} – ${esc(r.title)}</option>`).join("")}</select></div>
    <ul class="plain" id="testList">${rel.steps.map((s, i) => `<li><label class="todo"><input type="checkbox" data-try="${i}"${done.has(i) ? " checked" : ""}> <span>${s.html}</span></label>${s.show ? ` <button class="btn small" data-show="${i}" title="Open the page and light up what the step is about">Show me</button>` : ""}</li>`).join("")}</ul>
    <div class="actions"><button class="btn" id="testWalk" title="Go through the steps one at a time, with each one lit up">Walk me through them</button><button class="btn" id="testReset">Clear the ticks</button></div></div>`;
}
function wireTestBox() {
  const sel = $("testVer"); if (!sel) return;
  const rel = releaseOf(sel.value);
  sel.addEventListener("change", () => { state.testVer = sel.value; renderSettings(); });
  for (const b of document.querySelectorAll("[data-try]")) b.addEventListener("change", () => tryMark(rel.version, +b.dataset.try, b.checked));
  for (const b of document.querySelectorAll("[data-show]")) b.addEventListener("click", () => showTryStep(rel, +b.dataset.show));
  $("testWalk").addEventListener("click", () => startTour(rel.steps.map((s, i) => ({ page: s.tab, sel: s.show, head: `Step ${i + 1}`, text: s.html })), `Testing ${rel.version}`));
  $("testReset").addEventListener("click", () => { try { localStorage.removeItem("ga-try:" + rel.version); } catch (e) { } renderSettings(); });
}
function showTryStep(rel, i) {
  const s = rel.steps[i];
  startTour([{ page: s.tab, sel: s.show, head: `${rel.version} · step ${i + 1}`, text: s.html }], `Testing ${rel.version}`);
}
