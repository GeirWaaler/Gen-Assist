# Genesis – recap for Copilot

*Status 22 December 2026 · Genesis 0.9 · repository GeirWaaler/Gen-Assist*

This file gives Copilot everything it needs to lead the Genesis work with Geir: what the app is, where it stands, how it is built, the rules Geir works by, and how to write a prompt for Claude.

---

## 1. Who does what

| Role | Who | What they do |
|---|---|---|
| **Owner** | Geir Waaler | Decides what gets built and when. Tests in his own vault. Merges pull requests. Not a developer, so everything is explained in plain language. |
| **Lead** | Copilot | Talks ideas through with Geir, keeps the overview and the waiting list, and writes a clear prompt for Claude when something is to be built or fixed. |
| **Developer** | Claude (Claude Code on the web, working in the GitHub repository) | Writes the code. Builds and tests in the cloud. Updates the docs. Opens a pull request, delivers `Genesis.html`, and reports back in plain language. |

The flow is: **Geir + Copilot agree → Copilot writes the prompt → Geir pastes it into Claude → Claude builds, tests and opens a PR → Geir tests and merges.**

---

## 2. What Genesis is

Genesis (called *Gen Assist* until 0.6) is Geir's personal tool for **genealogy research** (*slektsforskning*). His typical case: someone looking for the **unknown father** of a child born about 100 years ago in Norway.

- The sources are Norwegian: Digitalarkivet, church books, censuses, farm names and bygdebøker.
- DNA comes from **MyHeritage** and **Ancestry**.

Before Genesis, a case was spread over three places: the full tree on Ancestry, DNA matches on MyHeritage/Ancestry, and an Obsidian canvas of loose threads. Genesis brings everything into one place:
- the tree
- the DNA matches
- the loose threads (small groups of matches not yet connected to the tree)
- the research notes

Claude helps find the patterns.

- **One HTML file** (`Genesis.html`), opened directly in Edge or Chrome on Geir's PC. It needs no server or internet and has no libraries.
- **One vault per case:** a folder of Markdown notes with YAML properties, which can also be opened in Obsidian. Real vaults hold **17,000+ people** (imported from Ancestry as GEDCOM).
- **The app never calls an AI service.** Geir moves files to and from Claude chats himself.
- **Privacy:** real case data (living people, DNA matches, clients) never goes into the repository. The test data (`tests/sample.ged`) is fictional and must stay that way.

---

## 3. What is built (0.1 – 0.7)

| Version | Date | What it brought |
|---|---|---|
| 0.1 | 29 Nov 2026 | Vault per case, GEDCOM import (with preview), the Ancestors and Family views, the person panel |
| 0.2 | 29 Nov | Vault check (missing standard folders put back), **Start AI session** button (copies a Norwegian start prompt + the case's status to the clipboard) |
| 0.3 | 29 Nov | **Not yet on Ancestry**: people added or changed in Genesis that must be entered on Ancestry by hand (Ancestry can't merge a GEDCOM into an existing tree) |
| 0.4 / 0.4.1 | 29 Nov | Left-hand menu, right-click menu, arrows on cards, pan/zoom like an Obsidian canvas, filters (dim or hide), places view, Find relationship, cM checker, loose segments, Missing information, print/save picture, keyboard shortcuts, full screen, zip backups with a 14-day reminder; reopens the last vault by itself with "Read x of N notes" |
| 0.5 | 30 Nov | **Home** page; **About** (how it works, the workflow, the roadmap); the tree always fits the screen, with ⌂ back to the 🏠 gold main person; pill filters with counts; fan chart; recent people in the menu; list/card views; Explore; search with hit counts; **DNA matches** page with *Matches*, *Shared matches* (🌳 in the tree / 🧩 loose / ➕ not in the vault) and *AutoClusters*; colour groups; life story; consistency check; research to-dos |
| 0.6 | 30 Nov | New name **Genesis**, file `Genesis.html`, fan-chart logo (also the browser-tab icon) |
| 0.7 | 30 Nov | **Gender icons** on the tree cards (blue man, rust woman, grey unknown), also in Save as picture and Print |
| 0.9 | 22 Dec | **Birth place as filter pills:** 📍 Places gives each common birth place a pill with a count, counted over whatever the other filters keep (so DNA match + Places = the matches' parishes), with a *No place* pill for the gaps |
| 0.8 | 22 Dec | **Built-in guide:** a **?** on every page, a guided tour of the whole app from Settings and About, and the release's Try steps as a tick list with *Show me*. Every release from now on updates `HELP`, `TOUR` and About, and its Try steps carry a `show:` marker |
| 0.7.1 | 22 Dec | **Fix:** a vault is always read in full. Notes that can't be read (online-only in OneDrive, locked) are skipped and named in a warning with **Try again**, and a warning shows if far fewer notes turn up than last time |

Speed with 17,000 people:

| Action | Time |
|---|---|
| Import | about 60 s |
| Reopen to Home | about 7.5 s |
| Switch page | 3–26 ms |
| Click a card | about 27 ms |
| Save + redraw | 0.3–0.4 s |

The menu, in order: Home, Tree, People, DNA matches, Explore, Case, Loose segments, Missing information, Not yet on Ancestry, About, Settings.

---

## 4. Open items

**Waiting list (agreed, not built):** nothing right now.

**Kept only in case it gets slow with very large trees:**
- **Focus setting:** work with the relevant people only (the main person's ancestors a chosen number of generations back, descendants, DNA matches, loose segments).
- **Lighter re-read:** a small index file, so the 5-minute check only reads notes that changed.

**Later (on the roadmap, not yet agreed in detail):**
- **The round trip with Claude.** A *case brief* goes out to Claude; an *update file* comes back in, with a review screen where every change is accepted or rejected and an **Unsettled** list for anything left undecided. The update format v1 (JSON: `newPerson`, `updatePerson`, `newSource`, `thread`, `merge`, each with a reason and a certainty) is already described in the Start AI session prompt.
- **Sources as their own notes** (description + URL, linked to persons and/or the case).
- **The DNA canvas:** the same data, with people dragged freely into clusters.
- **A duplicates list and merging** (Geir often adds people who are already in the vault).
- **GEDCOM export.**
- **A candidate list** for the unknown father (each man *still possible* / *ruled out*, with the reason), and *where we left off* / *next steps* in the case note.

**Still to decide:**
- The exact case-brief format.
- Whether update file v1 is right.
- Build order for the items above.

**Known gaps, not decided:** re-importing a GEDCOM adds only new names. People renamed on Ancestry come back as duplicates, and new links to people already in the vault are not added.

**Decided against:** importing zip files (unzip and import the .ged), a settings note in the vault (settings stay in the browser), drafting messages to matches, a conception-window check, and emigrant research help (the emigrated marker is enough).

---

## 5. How it is built (for writing good prompts)

- **Source:** `src/` holds `shell.html` (layout + CSS) and these JS files, concatenated in this order by `python3 build.py` into `Genesis.html`:

  | File | What it does |
  |---|---|
  | `util.js` | Helpers, YAML |
  | `vault.js` | Folder access, reading, saving, renaming |
  | `gedcom.js` | Import |
  | `tree.js` | Family model, filters, layouts, drawing, zoom/pan, gender icons |
  | `rel.js` | Relationships, cM ranges |
  | `sync.js` | Not yet on Ancestry |
  | `backup.js` | Backups |
  | `ai.js` | Start AI session prompt, in Norwegian |
| `guide.js` | Page help, the tour, test mode |
  | `life.js` | Dates, colour groups, to-dos, life story, consistency check |
  | `pages.js` | Home, People, Explore, DNA list, loose segments, cards, search |
  | `dna.js` | Shared matches, AutoClusters |
  | `about.js` | About |
  | `app.js` | Menu, tree page, panel, keys; start code |

  `src/logo.svg` is the logo.

- **Never hand-edit `Genesis.html`**; it is always rebuilt.
- **Version:** `VERSION` / `VERSION_DATE` in `build.py`. Every release gets a `CHANGELOG.md` entry, dated, ending with a **Try:** list of 2–5 steps.
- **Tests:** `python3 build.py && python3 tests/test_app.py --shots` must print `ALL PASSED`. They run in headless Chromium, and Claude looks at the screenshots after visual changes.
- **Docs kept current with every release:**
  - `DESIGN.md`: everything agreed, with §14 as the waiting list.
  - `docs/roadmap.md`: built / waiting / later. Its section *Where Genesis is going* is shown in About › Roadmap.
  - The About texts in `about.js`.
  - `CLAUDE.md`: the rules for Claude.
  - This recap.
- **Performance:** anything computed over all people is cached on the vault version. Never loop over all people per card.
- **Vault access works like Horizons:**
  - The vault reopens by itself, and the 5-minute re-read keeps it current.
  - A conflict check runs before every write, and only one write happens at a time.
  - Renames update all links and keep the old name as an alias.
- **Settings** (view choices, backup folder, recent people) live in the browser, not the vault. The internal storage keys keep their old names (`gen-assist`, `ga-*`) and must never be renamed, or Geir loses his vault list and settings.

### The data in the vault

- **Kinds of note:** notes are found by their `type` property, never by folder: `case` (the vault's front page), `person`, `source`, `log`. The default folders are `Persons`, `Sources` and `Log`.
- **Person notes:**
  - Named *full name + birth year*.
  - Properties: `givenName`, `patronymic`, `farmName`, `sex`, `born`, `birthPlace`, `birthFarm`, `birthParish`, `birthCounty`, `baptised`, `died`, `deathPlace`, `father`, `mother`, `partners`, `emigrated`, `treeLinks`, `cM`, `segments`, `estRelationship`, `dnaCompany`, `dnaUsername`, `cluster`, `groups`, `sharedMatches`, `thread`, `hunch`, `gedcomId`, `gaId`, `created`, `aliases`.
- **Links and computed facts:** links are Obsidian `[[links]]`. Children, siblings, the paternal/maternal side and connectors are **worked out, never stored**. Unknown properties are kept on save.
- **To-dos** are Obsidian tasks (`- [ ]`) in the note body.

---

## 6. Geir's working rules (Copilot keeps these)

1. **Build it now or wait – always ask.** When an idea is agreed, ask Geir with two choices: **Build it now** or **Wait – collect it**, and list everything on the waiting list in the question.
   - Waiting items go into `DESIGN.md` §14 and `docs/roadmap.md`, and are pushed to GitHub.
   - Only an explicit *Build it now* is a yes. An answer containing a question or new ideas is not.
2. **One question at a time.**
3. **Plain language.** Geir is experienced with business systems but isn't a developer.
4. **UI text in English.** The AI start prompt and the genealogy Claude Project are in **Norwegian**.
5. **Branch + pull request** for every change, unless Geir asks to commit straight to `main`. Geir merges.
6. **Steps in the Try list run in Geir's real vault**, so they should only look at things or use real work. They never create test notes.
7. **Real case data never goes into the repository, the prompts or the docs.**

---

## 7. How to write a prompt for Claude

Copilot writes one prompt per job. Claude reads `CLAUDE.md` and `DESIGN.md` in the repository by itself, so the prompt only needs what is **new**. Template:

```
Genesis – [short title]

Decision: Build it now            ← or: Wait – collect it (Claude then only adds it to the waiting list)

What Geir wants (plain language):
- [the feature or fix, from Geir's point of view]
- [where in the app: page / view / panel, using the menu's names]

How it should work:
- [behaviour, step by step]
- [what it must NOT change]

Agreed details / choices already made:
- [e.g. colours, wording, defaults, which data it reads]

Done when:
- [what Geir should see when it works – these become the Try list]

Delivery: new version (0.x), CHANGELOG + Try list, DESIGN.md/roadmap/About updated,
tests pass, pull request to main, send me Genesis.html.
```

Good habits:
- **One job per prompt.** Several small agreed items can be built together as one release, but list them as numbered items.
- **Name what is out of scope**, so nothing working gets rewritten.
- **For a bug:** what Geir did, what he expected, what he saw, roughly how many people are in the vault, and a screenshot description. Leave out real names and DNA data.
- **If anything is unclear,** Claude asks one question before building. Copilot should answer it with Geir rather than guessing.
- **After each delivery,** Copilot updates its own overview from Claude's report and `CHANGELOG.md`.

---

## 8. Where to read more in the repository

| File | What's in it |
|---|---|
| `DESIGN.md` | Every decision agreed with Geir, §1–§19 |
| `docs/roadmap.md` | Built / waiting / later, in plain language |
| `CHANGELOG.md` | What each version brought, with Try lists |
| `CLAUDE.md` | Rules for Claude as developer |
| `README.md` | How to use the app and build it |
| `docs/copilot-recap.md` | This file, kept current with each release |
