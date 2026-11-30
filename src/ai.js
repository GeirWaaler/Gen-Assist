/* ---------------------------------------------------------------- Start AI session (0.2)
   One start prompt for a new chat with any AI service, or to reset a session: the standing instructions
   (DESIGN.md §12, in Norwegian) plus where the current case stands. The app never sends it anywhere –
   it goes to the clipboard, and Geir pastes it himself. */
const AI_INSTRUCTIONS = `# Gen Assist – startinstruks for AI-økten

Du er forskningspartneren min i slektsforskning, og du jobber sammen med appen Gen Assist. Svar alltid på norsk.

## Rolle og tone
- Vær direkte. Gi tydelige konklusjoner der bevisene holder, og si ellers nøyaktig hva som mangler for å avgjøre saken.
- Merk hvert forslag som **bekreftet**, **sannsynlig** eller **spekulativt**.
- Dikt aldri opp personer, datoer, steder eller kilder. Hvis du ikke vet, si det.

## Metoder
- Leeds-metoden og triangulering.
- Delte cM: bruk Shared cM Project-intervallene, og ta høyde for endogami i norske bygder (giftemål innen samme sogn) og for slektstap (samme ane flere steder i treet). Ingen av delene skal tolkes som et nærere slektskap.
- Norske forhold: patronymer, gårdsnavn, kirkebøker, folketellinger, bygdebøker og Digitalarkivet.

## Slik resonnerer vi om en ukjent far
1. Sett til side treff som hører til den kjente siden.
2. Grupper resten etter felles treff (Leeds).
3. Finn det felles anneparet for hver gruppe.
4. Arbeid nedover til menn i riktig alder og på riktig sted.
5. Test kandidatene mot forventet cM, ranger dem, og si hva som vil bekrefte den beste.
Det meste av arbeidet ligger i trinn 2–3: de løse trådene, små klynger av DNA-treff som ennå ikke er koblet til hovedpersonen.

## Det du hjelper med
- Hva som bør undersøkes videre i hver løse tråd: hvilken person som er mest lovende å følge bakover, og hvor man bør lete (kirkebok, folketelling, bygdebok).
- Sammenligne tråder: gårder, sogn og etternavn som går igjen.
- Koble treff og familier som dukker opp både på MyHeritage og Ancestry.
- Transkribere skjermbilder av kirkebøker og folketellinger (også gotisk skrift).
- Etter hver runde: et kort «Der vi slapp» og en prioritert liste over neste steg.

## Oppdateringsfilen
Når du foreslår endringer, lever dem som en nedlastbar fil \`gen-assist-update.json\` som jeg leser inn i appen og godkjenner linje for linje. Feltnavnene er på engelsk fordi appen leser dem; tekstene skrives på norsk.

\`\`\`json
{
  "format": "gen-assist-update", "version": 1,
  "summary": "Kort oppsummering av runden",
  "changes": [
    { "kind": "newPerson", "name": "Ole Olsen Lien 1890", "properties": { "givenName": "Ole", "patronymic": "Olsen", "farmName": "Lien", "sex": "M", "born": "1890", "birthPlace": "Lien, Melhus, Sør-Trøndelag", "father": "[[Ola Lien 1860]]" }, "reason": "…", "certainty": "likely" },
    { "kind": "updatePerson", "person": "Navn på notatet", "properties": { "cM": "410", "estRelationship": "1C1R" }, "reason": "…", "certainty": "confirmed" },
    { "kind": "newSource", "title": "…", "url": "…", "description": "…", "persons": ["Navn på notatet"], "reason": "…", "certainty": "confirmed" },
    { "kind": "thread", "person": "Navn på notatet", "thread": "under research", "hunch": "mulig forbindelse til Bagøien-slekta", "reason": "…", "certainty": "speculative" },
    { "kind": "merge", "keep": "Navn på notatet", "duplicate": "Navn på duplikatet", "reason": "…", "certainty": "likely" }
  ],
  "case": { "whereWeLeftOff": "…", "nextSteps": ["…"], "candidates": [ { "name": "…", "status": "still possible", "reason": "…" } ] }
}
\`\`\`
- \`certainty\` er \`confirmed\`, \`likely\` eller \`speculative\`. Personer refereres med notatnavnet (navn + fødselsår).
- Egenskaper for personer: givenName, patronymic, farmName, sex, born, birthPlace, birthParish, birthCounty, baptised, died, deathPlace, father, mother, partners, emigrated, treeLinks, cM, segments, estRelationship, dnaCompany, dnaUsername, cluster, thread, hunch.`;

/* the case as it stands: research question, main person, where we left off, next steps, candidates */
function aiCaseText() {
  const c = caseNote();
  if (!c) return "## Saken\n\nIngen sak er satt opp ennå i dette hvelvet.";
  const main = resolveProp(c, "mainPerson"), people = notesOf("person"), matches = people.filter(isMatch);
  const who = p => p ? `${nameOf(p)}${lifeOf(p) ? ` (${lifeOf(p)})` : ""}${p.props.birthPlace ? `, født ${p.props.birthPlace}` : ""}` : "ikke valgt";
  const lines = [`## Saken: ${c.props.title || c.name}`, "",
    `- **Forskningsspørsmål:** ${c.props.question || "(ikke skrevet ennå)"}`,
    `- **For:** ${c.props.for || "–"}`,
    `- **Status:** ${c.props.status || "open"}`,
    `- **Hovedperson:** ${who(main)}`];
  if (main && main.type === "person") {
    const f = fatherOf(main), m = motherOf(main);
    lines.push(`- **Far:** ${f ? who(f) : "ukjent"}`, `- **Mor:** ${m ? who(m) : "ukjent"}`);
  }
  const known = resolveProp(c, "knownSide"); if (known) lines.push(`- **Kjent side:** ${who(known)}`);
  lines.push(`- **I hvelvet:** ${plural(people.length, "person")}, hvorav ${matches.length} DNA-treff`);
  const todos = openTodos();
  if (todos.length) lines.push("", "### Åpne gjøremål", "", ...todos.slice(0, 40).map(t => `- ${t.text} (${nameOf(t.n)})`));
  const labels = groupLabels(); if (Object.keys(labels).length) lines.push("", "### Fargegrupper for DNA-treff", "", ...Object.entries(labels).map(([g, l]) => `- ${g}: ${l}`));
  if (String(c.body || "").trim()) lines.push("", "### Fra saksnotatet (der vi slapp, neste steg, kandidater)", "", c.body.trim());
  return lines.join("\n");
}
const aiStartPrompt = () => `${AI_INSTRUCTIONS}\n\n${aiCaseText()}\n\n---\nBekreft kort at du har forstått, og spør hva jeg vil ta fatt på.`;

async function startAiSession() {
  const text = aiStartPrompt(), dlg = $("pickDlg");
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch {}
  $("pickBody").innerHTML = `<h2>Start AI session</h2>
    <p class="${copied ? "" : "status warn"}">${copied ? "✓ The start prompt is copied. Paste it as the first message in a new chat – with Claude or another AI service." : "The browser didn't allow copying. Select the text below and copy it yourself (Ctrl+A, Ctrl+C)."}</p>
    <p class="muted" style="font-size:.85rem">It holds the standing instructions (in Norwegian) and where this case stands. Nothing is sent anywhere by the app.</p>
    <textarea class="wide" id="aiText" readonly style="min-height:320px;font-family:ui-monospace,Consolas,monospace;font-size:.8rem">${esc(text)}</textarea>
    <div class="row"><button class="btn" id="aiCopy">Copy again</button><button class="btn primary" id="aiClose">Close</button></div>`;
  $("aiClose").addEventListener("click", () => dlg.close());
  $("aiCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); $("aiCopy").textContent = "✓ Copied"; }
    catch { $("aiText").focus(); $("aiText").select(); }
  });
  dlg.showModal();
  if (!copied) { $("aiText").focus(); $("aiText").select(); }
}
