# Genesis — Design plan

Agreed with Geir, November 2026 (text chat and voice session, 29 Nov 2026).
Version 0.1 (29 Nov 2026) builds sections 1, 2, 5 (both views, without the places view) and 11 (import only). See CHANGELOG.md.

**Purpose.** Today a case is spread over three places: the full tree on Ancestry, DNA matches on MyHeritage and/or Ancestry, and an Obsidian canvas showing only the DNA matches and their close families. Genesis gathers all of it in one tool, so Geir can see everything in one place and Claude can help with the thinking, reasoning and pattern-finding that the platforms can't do.

**Typical case.** A man looking for the unknown father of his mother, born about 100 years ago.

---

## 1. Data: one Markdown vault per case

- All data lives in a folder (the vault) of Markdown notes with YAML properties, as in Horizons. It is not one big data file. The same folder can be opened in Obsidian.
- **One vault per case.** The app remembers the vaults it has opened and switches between them from a list of recent vaults. There is no copying of people between vaults (not a likely need).
- One note per item. The note kinds are **case**, **person**, **source** and **log entry**. DNA match data sits on the person note; a hunch sits on the loose thread (see 4).
- Person notes are named by name plus birth year, e.g. `Ole Tronstad 1923`.
- **Renaming is handled.** Names and birth years change as research goes on. When a note is renamed, every link to it is updated, and the old name is kept as an alias, the way Horizons does it.
- Backlinks are worked out by the app, never stored. Properties the app doesn't know about are kept when a note is saved.

## 2. Opening the vault (copied from Horizons)

- **Open vault** uses the browser's folder picker (`showDirectoryPicker`, read and write). It works in Edge or Chrome on a PC, with the HTML file opened directly, not inside Teams.
- The folder handle is remembered in the browser (IndexedDB). On the next start the app **reopens the last vault by itself**, showing *Read x of N notes* (0.4.1). If the browser wants permission first (it does after a restart unless "Allow on every visit" was chosen), the start page shows one big **Reconnect** button, and any first click reconnects. Only one opening runs at a time.
- Genesis keeps a **list of recent vaults** (one per case) and switches with one click.
- The app reads the vault again every 5 minutes while the page is visible (0.4), so changes made in Obsidian show up. Notes are read 16 at a time.
- **Safe saving.** Before writing a note, the app checks that the file on disk hasn't changed since it was read. If it has, the app reloads it and warns instead of overwriting. Saves are done one at a time.
- **Deleting** moves the note to the vault's `.trash` folder, as Obsidian does, so it can be restored.
- **Vault check** (0.2): an empty folder gets the standard folders (Persons, Sources, Log) straight away, even if the case setup is skipped. A case vault that is missing one of them gets it back. Nothing is ever moved or deleted. A folder with other content and no case note is left alone.

## 3. Note kinds and properties

### Case note (the vault's front page; one per vault)
- Research question, and status: open, waiting, solved or paused.
- **Where we left off:** a short summary, updated after each round with Claude.
- **Next steps:** a prioritised list. Geir works in bursts of a couple of weeks with breaks of one or two months, so this is the first thing shown when a vault is opened.
- Main person, i.e. whose point of view the tree is drawn from.
- Who the case is for (client or family member).
- Known side: a link to the known parent, usually the mother.
- **Candidate list** for the unknown father: each man marked *still possible* or *ruled out*, with the reason (e.g. "wrong age", "emigrated 1920").
- Log: every update and every piece of Geir's own research.
- Callouts that gather everything linked to the case: persons, sources and loose threads.

### Person note
- **Name:** given name(s), patronymic and farm name as separate fields.
- **Life events:** birth and death dates and places. Each place is stored with its **parish** and **county** (fylke), not just as free text.
- **Family links:** father, mother and partners, as links. Children are found from the parent links, not stored.
- **DNA** (if the person is a match): shared cM, segments, estimated relationship, testing company, username on that site, and cluster (e.g. MyHeritage AutoCluster).
- **Research:** loose-thread status (see 4) and hunch.
- **Emigrated:** year and country (shown as a marker in the tree).
- **Tree links:** one or more URLs to the person's tree on Ancestry, MyHeritage and so on, shown as small platform buttons.
- Paternal or maternal side is **not stored**; the app works it out from the main person.
- Callouts as in Horizons: one for **sources**, one for **other backlinks**.

### Source note
- Description and URL.
- Linked to one or more persons, and/or to the case. A case-level source covers searches that aren't about a known person yet, e.g. a Bundesarchiv search for soldiers quartered in Melhus in 1941. It can be linked to a person later.

### Log entry
- Date, what was searched or done, the result, and details. Every imported update writes one automatically (see 8).

## 4. Loose threads and hunches

- Shared matches often reveal small clusters of related people who can't yet be connected to the main person. Most of the research time goes into building these clusters back in time until they connect, or until it's clear they're an unknown line possibly linked to the person being sought.
- They live in the vault as ordinary persons and families, marked as loose threads.
- **Status** per thread: e.g. *under research*, *connected*, *unknown line, possibly paternal*.
- **Hunch:** a short free-text line on the thread, e.g. "possible connection to the Bagøien family". There is no separate hypothesis note, because about 90 % of a case is working blind until the pieces fall into place.

## 5. The tree

- Inspired by Ancestry.com, the best of the platforms.
- **Two views with a toggle:**
  - **Horizontal (pedigree):** direct ancestors only, the main person on the left fanning out to the right.
  - **Vertical (family):** the whole family with siblings and their descendants, which is where DNA matches usually link in (through great-aunts and great-uncles).
- **Editing:** empty slots with a ➕ for missing parents (add a new person or pick an existing one, with the duplicate check running as you type). Click a card to open a side panel with details and sources. Click a person to centre the tree on them. A search box jumps to anyone.
- **Fold** branches in and out, **zoom and pan** like an Obsidian canvas.
- **Markers / pills** on each card: paternal or maternal line, DNA match, connector (on the line between the main person and a match), loose thread, emigrated (year and country).
- **DNA on the card:** only shared cM and estimated relationship; the rest stays in the note.
- **Pedigree collapse:** a person may appear in several places in the tree (e.g. second cousins who married share a great-grandfather). The vault holds one note; the tree draws him in each place and marks that it's the same man.

### Places view (toggle)
- Cards slim down to name, birth year, death year and birth place, with the place highlighted.
- People born in the same place share a colour. The comparison is by **parish** by default, with a switch to **county**. It helps reason past dead ends, since people moved little 100 years ago.
- Claude can later help tidy place names, since old spellings vary.

## 6. Filters

- Filters: paternal, maternal, DNA matches, connectors (people linking the main person to a match), places, loose threads.
- **Dim or hide:** a switch per filter. In hide mode, the DNA filter shows only the matches and the lines connecting them to the main person where those exist. Match clusters that aren't connected yet are shown beside the main tree, which puts the loose threads straight into the tree view.

## 7. DNA canvas view

- Replaces today's Obsidian canvas. It is another view of the same data, not a separate dataset.
- Shows only DNA matches and their close families, with loose threads floating free.
- The app suggests a starting layout; Geir drags people into clusters that make sense to him. Positions are saved in the vault.
- Moving someone changes only where they sit, never who they're related to.

## 8. Working with Claude — the round trip

The app never calls an AI service itself, and Claude never gets access to local files. Geir decides everything that's shared.

### Case brief (app → Claude)
**Export for AI** writes one file from the current filter, which Geir reviews and uploads to a Claude chat. It contains:
- the research question;
- the main person and the confirmed known side;
- the DNA matches in the filter, each with cM, estimated relationship, cluster and shared matches;
- the loose threads with status, hunch and what has been checked;
- the candidate list;
- birth parishes, so Claude can spot places that overlap;
- the sources attached to each person, so Claude sees what each fact rests on.

### Update file (Claude → app)
Geir uploads screenshots (e.g. a MyHeritage match with shared cM, or a church-book or census page) or a case brief. Claude returns an update file to download. One shared, documented format is used both ways.
- Kinds of change: **new person**, **change to a person**, **new source**, **new or changed hunch / thread status**, **suggested merge** of two persons. Each has a short reason and Claude's certainty.
- Claude can also send an updated *where we left off*, *next steps* and candidate list for the case note.
- **Review:** the app shows every change on its own line (new and changed in different colours), with Claude's reason and certainty. Geir goes through the whole update in one sitting, accepting or rejecting each change. Anything left undecided goes to an **Unsettled** list to review later. Only approved changes reach the vault.
- Every import writes a **log entry** in the case: what was imported, from where, and what changed.

### Start AI session (0.2)
A header button copies one start prompt to the clipboard, for a new chat with any AI service or to reset a session: the standing instructions (§12, in Norwegian) plus where the current case stands (research question, main person and parents, where we left off, next steps, candidates). The prompt also describes a first version (v1) of the update file: JSON with the kinds of change above (`newPerson`, `updatePerson`, `newSource`, `thread`, `merge`), each with reason and certainty, plus case fields. Its text lives in `src/ai.js`.

### What Claude helps with
- **What to research next** in each loose thread: the most promising person to trace back, and where to look (church book, census, bygdebok).
- **Comparing threads:** farms, parishes and surnames that overlap between threads.
- **Across platforms:** linking matches and families that show up on both MyHeritage and Ancestry, which neither site can see.
- **Reading old records:** transcribing screenshots of church books and censuses in Gothic script into updates. This happens in the Claude chat and adds nothing to the app's screens.
- **Next steps and where we left off** after each round, saved in the case note.
- Not included: drafting messages to matches, a conception-window check, and emigrant research help (the emigrated marker is enough).

## 9. Calculations in the app (on the computer)

- **cM → relationship:** from shared cM, suggest the likely relationships with rough probabilities (Shared cM Project ranges), e.g. 450 cM → half first cousin or first cousin once removed.
- **Fit check:** once a match is placed in the tree, check that their cM fits that position and flag it if not. Full versus half relationships are often the clue.
- **Endogamy and pedigree collapse:** allow for rural Norwegian communities marrying within the parish, and for matches descending from one ancestor twice. Neither should be misread as a closer relationship.
- **Recurring surnames and places** among the matches' families.

## 10. Duplicates and merging

- **When adding or importing:** a warning straight away if someone similar already exists.
- **Duplicates list** to go through later, sorted from certain to doubtful.
- Fuzzy matching: spelling variants (Ole/Ola, Kristian/Christian), birth year within a couple of years, same parish, same parents.
- **Merge:** all links to the duplicate move to the person kept, so the tree doesn't break.

## 11. GEDCOM

- Import GEDCOM files to get a starter tree from Ancestry, MyHeritage and similar platforms; each individual becomes a person note, with families as parent and partner links.
- Export the vault back to GEDCOM.
- The import runs through the duplicate check.
- **Not yet on Ancestry** (0.3): Ancestry can't merge a GEDCOM into an existing tree, so the Case page lists what must be entered there by hand – people added in Genesis, and GEDCOM people changed in Genesis with what changed (names, dates, places, emigration, family links; not DNA or research notes). Each has a ✓ Added to Ancestry tick; a later change puts the person back. Every person has a hidden id (`gaId`); the comparison snapshot is `.genassist/ancestry-sync.json` in the vault, taken at import and at each tick.

## 12. The genealogy Claude Project

A separate Claude Project with standing instructions, so every chat knows how Geir works:
- **Language:** everything in Norwegian.
- **Role and tone:** a careful research partner. It is direct, gives firm conclusions where the evidence holds, and otherwise says exactly what's missing to settle it. It marks suggestions as confirmed, likely or speculative, and never invents people.
- **Methods:** the Leeds method, triangulation, cM ranges with endogamy and pedigree collapse, and Norwegian specifics (patronymics, farm names, church books, censuses, bygdebøker, Digitalarkivet).
- **Reasoning for an unknown father:** (1) set aside matches on the known side; (2) cluster the rest by shared matches; (3) find each cluster's common couple; (4) work down to men of the right age and place; (5) test the candidates against expected cM and rank them. In practice most effort goes into steps 2–3, the loose threads.
- **File formats:** the case brief it receives and the update file it returns.

## 13. Later

- **AutoClusters:** record each match's cluster now; later, once there's enough shared-match data, the app builds its own clusters on a separate screen.

## 14. Agreed, waiting to be built

Both bring DNA matches in without typing, and §23 (matching against an existing person) is part of both. Build order not yet decided.

1. **Paste matches** (22 Dec 2026): a box where a match list copied from MyHeritage or Ancestry is pasted; the rows are parsed into name, cM, estimated relationship and whatever else the text holds, shown as a preview, and written only after Geir accepts – like the GEDCOM import. Needs no AI. Geir to paste a real sample first, so the parser is written against the actual text.
2. **The round trip with Claude** (§8, agreed in principle from the start; put on the waiting list 22 Dec 2026): case brief out, update file in, with a review screen (every change on its own line with Claude's reason and certainty, accept or reject each), an **Unsettled** list for what is left undecided, and a log entry per import.

Only if performance becomes a problem with very large trees:
- **Focus setting:** the app works with the relevant people only (the main person's ancestors a chosen number of generations back, their descendants, the DNA matches and the loose segments); everyone else stays in the vault, untouched, but out of the lists and calculations.
- **Lighter re-read:** a small index file, so the 5-minute check only reads notes that have changed (today a check of 17,000 notes takes about 5 seconds in the background).

Built in 0.2: the vault check (§2) and the Start AI session button (§8). Built in 0.3: Not yet on Ancestry (§11). Built in 0.4: see §16. Built in 0.5: see §17. Built in 0.6: see §18. Built in 0.7: see §19. Fixed in 0.7.1: see §20. Built in 0.8: see §21. Built in 0.9: see §22.

Decided, not to be built: view settings (generations, view mode and so on) stay in the app/browser, not in a settings note in the vault. Zip files are not imported; unzip and import the .ged file (29 Nov 2026).

## 15. Still to decide

- The exact format of the case brief, and whether the update file's v1 (JSON, see §8) is right before the import is built.
- The exact property names in each note template.
- Build order (suggestion: vault + person notes → tree → GEDCOM import → round trip → canvas).

## 16. Tree and research tools (0.4, agreed 29 Nov 2026)

- **Left-hand menu** as in Horizons: Tree (one item, with the Ancestors/Family toggle), People, Case, Loose segments, Missing information, Not yet on Ancestry, Settings. The vault name sits next to Open vault/Reconnect, top right.
- **Right-click menu** on a person: View in tree (draws the tree around the person and stays in the current view), Open details, Find relationship (to the main person / to someone else), Set as main person, Ancestors from here, Family from here, hide/show siblings and descendants.
- **Arrows on the cards** (Ancestry-style): top = ancestors, side = siblings, bottom = descendants (Family view); right = ancestors (Ancestors view).
- **Panning like Obsidian:** wheel pans, Shift+wheel sideways, Ctrl+wheel zooms, space+drag, arrow keys (Shift+arrows always pan).
- **Filters** with dim or hide: paternal, maternal, DNA matches + the line to them, connectors, loose threads, born in a place. **Colour by** side, birth parish or birth county (the places view of §5).
- **Find relationship** with the isolated view of the link and the expected cM range; **cM checker** in the person panel (Shared cM Project ranges, approximate; endogamy and pedigree collapse noted).
- **Loose segments** page: groups not connected to the main person, matches first, each drawable on its own.
- **Missing information**, limited to the main person and three generations back, DNA matches and connectors.
- **Statistics strip** on the Case page; **Recent** drop-down next to the search box; **Picture** (SVG) and **Print/PDF**; **Full screen**; **keyboard shortcuts** (list in Settings).
- **Backups:** zip of the vault before every GEDCOM import and on request; reminder when the last is more than two weeks old; default folder `Backups` inside the vault, or another folder chosen in Settings (kept in the browser, like all settings).
- The vault is re-read every **5 minutes** (Genesis has one user; Obsidian edits still show up).

## 17. Home, About, DNA tools and a clearer tree (0.5, agreed 30 Nov 2026)

1. **Home page** at the top of the menu: counts for the case (people, each side, DNA matches placed/total, connectors, loose segments and threads, emigrants, generations per side, missing information, possible date errors, not yet on Ancestry, open to-dos, last backup), plus open to-dos and the latest log.
2. **Every tree fills the available space** – fitted on opening, view change, new starting person and window resize.
3. **⌂ home button** in the tree: straight back to the main person.
4. **Pill filters with counts at the top of the tree** (Main, Paternal, Maternal, Both sides, DNA match, Connector, Loose thread, Emigrated, Same person), replacing the legend and the Filter menu.
5. **Recent people in the left-hand menu** (menu ~65 %, recent people below), as in Horizons.
6. **Card or list view** on People, Loose segments and Not yet on Ancestry.
7. **Created dates** on person notes; earlier imports show the import date.
8. **Loose-segment cards**: DNA matches, when added, where from (GEDCOM import = lost connection / added here = under investigation), status (being investigated / not looked at).
9. **Explore**: browse every note by kind (persons, sources, cases, log entries), cards or list, and read any note.
10. **Search shows the number of hits first**, with pills on each hit.
11. **DNA matches page** (Ancestry's match list): cM, segments, relationship, company, cluster, side, placed or not, common ancestors, fit.
12. **Colour groups** for matches (Leeds-style dots/tags), named in the case note, usable as filters.
13. **Life story + consistency check**: each person's events in order with ages; a checker for impossible or suspicious dates.
14. **Fan chart + research to-dos** per person (Obsidian tasks in the note), gathered on Home and in the AI start prompt.
15. **The main person's card stands out** (30 Nov 2026): a 🏠 house before the name and its own gold colouring (background and thicker border), in every tree view.
16. **Shared matches, with an "in the tree?" marker** (30 Nov 2026): each DNA match holds its shared matches (`sharedMatches`: links to vault notes or plain names with cM), entered in the panel or via Claude's update file. A **Shared matches** tab on the DNA matches page shows, for a chosen match, everyone shared, each marked 🌳 in the tree (connected to the main person) / 🧩 loose (in the vault, not connected) / ➕ not in the vault, with the people they share with each other highlighted (triangulation). The same markers on every person on the DNA pages.
17. **AutoClusters** tab on the DNA matches page (30 Nov 2026), like MyHeritage: matches in a cM range (default 20–400) grouped by shared matches into a coloured grid; each cluster lists members with in-tree markers and their common ancestors where members are placed; one click saves the cluster numbers onto the matches (replaces §13's "later" item).
18. **About › Roadmap** in the app (30 Nov 2026), as in Horizons: the approved roadmap in plain language, copied from `docs/roadmap.md` when the app is built.

## 18. New name and logo (0.6, agreed 30 Nov 2026)

1. **Rename the app to "Genesis"** (30 Nov 2026): every text in the app (header, page title, About, help, the AI start prompt) and the docs (CHANGELOG, DESIGN.md, roadmap); the file becomes `Genesis.html`. Internal browser storage keys keep their old names (`gen-assist`, `ga-*`) so the vault, the backup folder and the settings are still remembered. The GitHub repository name is Geir's choice (he can rename it on GitHub).
2. **Logo** (30 Nov 2026, Geir chose concept C of three): the fan chart – a half circle with the main person in gold in the middle, the father's side in blue and the mother's side in red, on a cream square with a gold edge. Source `src/logo.svg`; the build puts it in the header, on the start screen and as the browser-tab icon (favicon, an SVG data URL).

## 19. Gender icons on the cards (0.7, agreed 30 Nov 2026)

Every person card in the tree has a 44 px head-and-shoulders silhouette on the left, drawn by the app (`avatarSvg` in `tree.js`) in the style of the examples Geir showed – not copied from Ancestry: men a dark blue figure on light blue, women a rust figure with a bun on peach, unknown/other sex grey on light grey (`sex` M / F / anything else). Also in Save as picture and Print; not in the fan view (no room) and not on the empty *Add father/mother* cards. Cards widened from 210 to 236 px (columns 270 → 292 px) so the names keep their room.

## 20. Reading the whole vault (0.7.1, fix agreed 22 Dec 2026)

Geir reopened his 17,000-person vault and Genesis found only about 4,500. Cause: one note that couldn't be read (online-only in OneDrive/Dropbox, or locked by another program) stopped the whole read, and the error message was overwritten. Agreed fix:
1. One unreadable note (or folder) never stops the read: each failed note gets one more try after all the others are read, then it is skipped and its earlier copy, if any, is kept.
2. A red warning under the header stays until the next full read: how many notes couldn't be read, the first five with the reason, advice (OneDrive › *Always keep on this device*), and **Try again**.
3. The note count of the last full read is kept in the browser (`ga-count:<vault>`); if fewer than 90 % turn up, a warning says so.

## 21. The built-in guide (0.8, agreed 22 Dec 2026)

As in Horizons. All three live in `src/guide.js`.
1. **Help per page** – `HELP` holds a short text for each page, opened by the **?** button in the header or the **?** key. Pages are named exactly as the menu names them.
2. **The tour** – `TOUR` is the guided walk: each step names a page, a CSS selector, a heading and the text. It opens the page, lights the element with a ring and shows a card with Back / Next / Close. Started from **Settings › Guide** and from About. It only reads.
3. **Test mode** – `build.py` copies the `**Try:**` list of every version in `CHANGELOG.md` into the app as `TRY_RELEASES`. Each step may carry `<!-- show: #selector; tab: page -->`; *Show me* opens that page and lights that element, and *Walk me through them* runs the whole list as a tour. Ticks are kept in the browser (`ga-try:<version>`).

**Rule from 0.8 on:** every release that changes how something is used updates `HELP`, `TOUR` and the About texts in the same change, and its Try steps carry a `show:` marker. A test walks the whole tour and every marked Try step and fails if a selector no longer matches anything.

## 22. Birth place as filter pills (0.9, agreed 22 Dec 2026)

Agreed after an evaluation of the value for the research purpose. The **Born in…** box (0.4) answers a place you already suspect; the pills *show* you which places are there and how many people each holds, which is the pattern an Ancestry tree can't give.
- **📍 Places** toggle in the pill bar (remembered in the browser). On: a pill per birth place with a count, plus **No place**, then *+N more – use Born in…* when there are more than ten.
- **The counts are over the people the other filters keep** (`filterKeep(true)`), not the whole vault, so **DNA match + Places** answers "which parishes do my matches come from?". Cached on the vault version plus the active filters.
- Clicking a pill filters exactly like the other pills: OR with the rest, and *Dim the rest* / *Hide the rest* applies. **Clear** clears them too. The chosen places are not remembered between sessions – only the toggle is.
- The level follows the **Colour** setting: birth parish, or county when Colour is *by birth county*.
- Limits accepted: places come from free text in the GEDCOM, so odd spellings make their own pill; **No place** makes the gaps visible rather than hiding them; place narrows candidates, the DNA still decides.

## 23. Is this person already in the vault? (agreed 22 Dec 2026, waiting)

Geir often adds people who are already there, so every import of a DNA match checks first. Part of both items in §14, and the first real piece of the duplicates/merging item in §10.

**Finding the person**
1. Same `dnaCompany` + `dnaUsername` → the same person, no question asked.
2. Same name + same birth year → preselected, still shown (as the GEDCOM import already treats it).
3. Same name, no birth year or a different one → shown as a candidate with birth place and parents, for Geir to judge. The common case: most matches come with a display name and no birth year.
4. Nothing similar → a new person.

*Not the same person* is always available and creates a new one. Once a match is confirmed, the username is written onto that person, so the next time it is case 1.

**One file, many people (22 Dec 2026)**
An update file holds any number of changes. The app resolves everything *before* asking anything – each person against the vault by the rules above, and entries in the same file that turn out to be the same person. Then one review screen, grouped so the easy parts pass quickly: *New people* (a list to glance over), *Updates to people already in the vault* (existing → new per field) and *Needs your decision* (only the ambiguous ones, with the candidates and *not the same person*). Geir goes through it in one sitting; what he leaves goes to **Unsettled**. Then it writes: a backup first, every write through the usual conflict check, and one log entry per import.

**Storing the new information on the person chosen**
- Empty fields fill in (cM, segments, estimated relationship, company, username, cluster).
- A field that already holds a value is never overwritten silently: *existing → new* is shown and Geir chooses; the default is to keep what is there.
- `sharedMatches` and `groups` are added to, never replaced – each screenshot shows only part of the list.
- Every accepted change writes a log entry in the case note.

**To fix when the importer is built:** the property list in `AI_INSTRUCTIONS` (`src/ai.js`) stops at `hunch` – it should also name `sharedMatches` and `groups`, which is where a match screenshot's shared matches and colour groups belong. The separate session's instructions (`docs/ai-update-session.md`) already name them.

## 24. Keep it local (decided 23 Dec 2026)

Geir raised using a web domain he owns: the screenshot AI session would drop an update file there, Genesis would fetch it, and Genesis itself could eventually be hosted there and update by itself. **Decided: no – everything stays local.** Noted so it isn't raised again.
- A Claude chat cannot write to a server, so the "session stores the data" step would still be a manual download and upload. No work saved.
- An update file holds names, DNA usernames, shared cM and hunches about living identifiable people. Putting that on a web server is a copy of the case data outside the vault folder, whatever protection sits in front of it.
- Hosting the app itself would work (the File System Access API is fine on https, and a service worker keeps it offline) and would save downloading each release, at the cost of picking the vault once more and of a bad release reaching Geir with nothing to fall back to. Declined anyway: local is the point.
- The friction that actually matters is the missing update-file import (§14), not moving files about.

