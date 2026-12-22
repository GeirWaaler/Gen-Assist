/* ---------------------------------------------------------------- About (0.5): how Genesis works, the workflow, the roadmap
   Keep these texts current with every release (CLAUDE.md). The roadmap is copied from docs/roadmap.md by build.py. */
const ABOUT_HOW = `
<p>Genesis gathers a research case in one place: the family tree, the DNA matches, the loose threads and your notes. It is built for cases like an unknown father of a child born about a hundred years ago.</p>
<h3>Your data lives in a vault</h3>
<ul>
  <li>Each case has its own <b>vault</b>: an ordinary folder of Markdown notes – one note per person, plus the case note, log entries and (later) sources. Obsidian can open the same folder.</li>
  <li>Person notes are named <i>name + birth year</i>. Family links (father, mother, partners) are links between notes; children, siblings, sides and connectors are worked out by the app.</li>
  <li>Everything stays in your folder. <b>The app never sends anything anywhere</b> – not to Claude, not to Ancestry, not to MyHeritage. Settings such as view choices and the backup folder are kept in this browser.</li>
  <li>A backup (a zip of the whole vault) is made before every GEDCOM import, and the app reminds you after two weeks.</li>
</ul>
<h3>The pages</h3>
<ul>
  <li><b>Home</b> – the case at a glance: counts, open to-dos, the latest log.</li>
  <li><b>Tree</b> – the Ancestors, Family and Fan views, with pill filters, place colours, Find relationship and the person panel (life story, cM checker, colour groups, shared matches, to-dos).</li>
  <li><b>People</b> and <b>Explore</b> – everyone and every note, as a list or cards.</li>
  <li><b>DNA matches</b> – the match list, shared matches (in the tree / loose / not in the vault) and AutoClusters.</li>
  <li><b>Case</b> – research question, status, the case note and the log.</li>
  <li><b>Loose segments</b> – groups not (yet) connected to the main person, with where they came from.</li>
  <li><b>Missing information</b> – gaps for the people who matter most, and the consistency check for impossible dates.</li>
  <li><b>Not yet on Ancestry</b> – what you added or changed here that still has to be entered on Ancestry by hand.</li>
</ul>`;
const ABOUT_WORKFLOW = `
<p>The research runs in seven steps. <span class="pill">Planned</span> marks parts that aren't built yet.</p>
<ol class="workflow">
  <li><b>Set up the case.</b> Open an empty folder – one vault per case. Name the case, write the research question and who it's for.</li>
  <li><b>Bring in the tree.</b> Export a GEDCOM file from <b>Ancestry</b> or <b>MyHeritage</b> and import it (a backup is made first; you see a preview). Choose the main person – usually the DNA tester, or the person whose unknown parent you're looking for. The 🏠 card is the main person.</li>
  <li><b>Bring in the DNA matches.</b> From <b>MyHeritage</b> and <b>Ancestry</b>: enter each relevant match's shared cM, estimated relationship, company and username on their person – the cM checker shows which relationships fit. Give matches colour groups (Leeds-style), record their shared matches, and let AutoClusters group them.</li>
  <li><b>Map the loose threads.</b> Put each match's family into the vault even when it isn't connected – it shows under Loose segments. Research it back through church books, censuses, bygdebøker and Digitalarkivet; mark the thread status, your hunch and to-dos. Find relationship, place colours and the filters help you spot where lines meet.</li>
  <li><b>Think it through with Claude.</b> Press <b>Start AI session</b> and paste the prompt into a new chat with <b>Claude</b> (ideally your genealogy Claude Project) – Claude then knows the methods, answers in Norwegian and knows where the case stands. Upload screenshots of matches, shared matches or old records; Claude transcribes, compares, finds patterns and suggests what to research next. Today you enter the results by hand. <span class="pill">Planned</span> Claude returns an update file and the app shows each change for you to approve, with an Unsettled list for later; Export for AI sends a case brief the other way.</li>
  <li><b>Keep Ancestry in step.</b> Ancestry can't take a GEDCOM into an existing tree, so <b>Not yet on Ancestry</b> lists what to enter there by hand – tick each one off when done.</li>
  <li><b>Pause and pick up again.</b> Before a break, write <i>Where we left off</i> and <i>Next steps</i> in the case note, and make a backup. After the break, start from Home and the next steps, and begin a fresh AI session with Start AI session.</li>
</ol>
<h3>Who does what</h3>
<table class="list"><tbody>
  <tr><td><b>Genesis</b></td><td>Keeps everything in one place, draws the tree, does the arithmetic (relationships, cM ranges, clusters, gaps, date checks) and keeps track of what's done.</td></tr>
  <tr><td><b>Claude</b></td><td>Reasoning and pattern-finding: reads screenshots and old handwriting, compares loose threads, suggests the next steps. Gets only what you paste or upload.</td></tr>
  <tr><td><b>Ancestry / MyHeritage</b></td><td>Where the tree is kept and the DNA matches come from. Genesis reads their GEDCOM exports; changes go back by hand.</td></tr>
  <tr><td><b>Obsidian</b></td><td>Optional: opens the same vault for writing longer notes.</td></tr>
</tbody></table>`;
function renderAbout() {
  const tab = state.aboutTab || "how", tpl = $("roadmapTpl");
  $("aboutBody").innerHTML = `<h2 style="margin-top:0">About Genesis <span class="muted" style="font-size:.9rem;font-weight:400">version ${esc(document.body.dataset.version || "")}</span></h2>
    <div class="seg" style="margin-bottom:14px">${[["how", "How it works"], ["workflow", "The workflow"], ["roadmap", "Roadmap"]].map(([k, l]) => `<button data-about="${k}" aria-pressed="${tab === k}">${l}</button>`).join("")}</div>
    <div class="box about">${tab === "how" ? ABOUT_HOW : tab === "workflow" ? ABOUT_WORKFLOW : (tpl ? tpl.innerHTML : "<p class='muted'>The roadmap is missing from this build.</p>")}<button class="btn small" id="aboutTour" style="margin-left:10px" title="A guided walk through the whole app">Take the tour</button></div>`;
  $("aboutTour").addEventListener("click", () => startTour());
  for (const b of document.querySelectorAll("[data-about]")) b.addEventListener("click", () => { state.aboutTab = b.dataset.about; renderAbout(); });
}
