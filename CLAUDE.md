# Genesis — notes for Claude

- Owner: Geir Waaler. Purpose: a personal tool for genealogy research, mainly unknown fathers of births about 100 years ago (Norwegian sources: Digitalarkivet, church books, censuses, farm names; DNA on MyHeritage and Ancestry). Users are not developers – explain changes in plain language. UI text in English.
- **Copilot leads, Claude codes (since 22 Dec 2026).** Geir and Copilot agree the work and Copilot writes the prompts; Claude does all coding, testing and docs. A prompt marked *Decision: Build it now* is Geir's explicit yes. Keep `docs/copilot-recap.md` (Copilot's overview) current with every release.
- **Read `DESIGN.md` first.** It holds everything agreed with Geir. Keep it current when a decision changes.
- **Ask before building – always.** When Geir and Claude agree a new feature or a fix, ask "Build it now" or "Wait – collect it" (clickable choices), listing everything on the waiting list. Start building only after he has explicitly chosen "Build it now" – an answer with a question or extra ideas is not a yes. Ask one question at a time.

## How it's built

- One HTML file, `Genesis.html`, built from `src/` by `python3 build.py`. Never hand-edit `Genesis.html`. Plain HTML/CSS/vanilla JS, no libraries, works offline, opened directly in Edge or Chrome.
- The app is called **Genesis** since 0.6 (repo still GeirWaaler/Gen-Assist). Internal browser storage keys keep the old names (`gen-assist`, `ga-*`) so nobody loses the vault or settings – never rename them.
- `src/logo.svg` is the logo (the fan chart); the build puts it in the header, the start screen and the favicon.
- `src/shell.html` (layout + CSS) + `util.js` (helpers, YAML) + `vault.js` (folder access, reading, saving, renaming) + `gedcom.js` (import) + `tree.js` (family model, filters, layouts, drawing, SVG export, zoom/pan) + `rel.js` (relationships, Shared cM ranges) + `sync.js` (the Not yet on Ancestry list) + `backup.js` (zip backups) + `ai.js` (the Start AI session prompt, in Norwegian) + `life.js` (created dates, colour groups, to-dos, life story, consistency check) + `pages.js` (Home, People, Explore, DNA matches list, loose segments, Not yet on Ancestry, cards, search, recent people) + `dna.js` (shared matches, AutoClusters) + `about.js` (About: how it works, the workflow) + `app.js` (menu, tree page, panel, right-click menu, keys; runs the start code), concatenated in that order. Version and date: `VERSION`/`VERSION_DATE` in `build.py` – bump with each release and add a CHANGELOG entry.
- **Data = one vault per case:** a folder of Markdown notes with YAML properties, also openable in Obsidian. Notes are found by `type` (`case`, `person`, `source`, `log`), never by folder. Default folders: `Persons`, `Sources`, `Log`; the case note sits at the top. Person notes are named "full name + birth year".
- **Performance matters:** real vaults hold 17,000+ people. Anything computed over all people goes through `cached()` (keyed on `vault.version`, bumped by `indexNotes()`) or is only done in `buildFamily()`, which also skips work when nothing changed. Never loop over all people per card.
- Settings (view choices, backup folder, recent people) are kept in the browser (localStorage/IndexedDB), not in the vault – agreed with Geir.
- Links are Obsidian links, resolved by file name, then alias. Children, siblings, sides (paternal/maternal) and connectors are worked out, never stored. Keep unknown properties on save. Person properties: `PERSON_KEYS` in `gedcom.js`.
- **Vault access copies Horizons** (GeirWaaler/CRM-Horizons, `app3/src/ui.js` `useFolder`/`idb`, `vault.js` `assertUnchanged`/`renameNote`): folder picker, handles kept in IndexedDB (recent vaults list); the last vault reopens by itself with a "Read x of N notes" loader, or a Reconnect screen where any first click reconnects (0.4.1); one opening at a time; 5-minute re-read, conflict check (`assertUnchanged`) before every write, one write at a time, renames update links and keep the old name as an alias.
- **Keep About and the roadmap current.** Every release that changes how something is used updates the About texts (`about.js`: how it works, the workflow – mark planned steps) and `docs/roadmap.md` (built / waiting / later). The build copies the roadmap's section *Where Genesis is going* into About › Roadmap. Whenever something is added to the waiting list, update `docs/roadmap.md` and `DESIGN.md` §14 and push them to GitHub.
- The app never calls an AI service; Claude works through files Geir uploads and downloads (DESIGN.md §8).

## Tests

- `python3 build.py && python3 tests/test_app.py --shots` must print `ALL PASSED`. Look at the screenshots in `tests/screenshots/` after visual changes. The browser's private file system (OPFS) stands in for the vault folder.
- `tests/sample.ged` is a fictional MyHeritage-style file (patronymics, farm names, æøå, CONC, date ranges, an emigrant, pedigree collapse). Keep it fictional.
- Work on a branch and open a pull request unless Geir asks to commit straight to `main`.
