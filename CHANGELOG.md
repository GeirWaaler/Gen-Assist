# Changelog

### Genesis 0.9 – birth place as filter pills · 2026-12-22

- **📍 Places** in the pill bar gives each of the commonest birth places its own pill, with a count. Click one to filter the tree on it, exactly like the other pills – *Dim the rest* and *Hide the rest* both apply.
- **The counts follow the other filters.** Click **🧬 DNA match** first and the place pills then count only the matches, so they tell you which parishes your matches' families come from.
- **No place** is a pill of its own, counting the people with no birth place written down, so it is always clear how much of the picture is missing.
- The pills follow the **Colour** setting – by parish or by county. Only the ten commonest places get a pill; the **Born in…** box still finds the rest.

**Try:**
- [ ] In the tree, click **📍 Places** – a pill per birth place, with counts <!-- show: #placesToggle; tab: tree -->
- [ ] Click a place pill – everyone born elsewhere is dimmed, or hidden if you choose *Hide the rest* <!-- show: #pillBar; tab: tree -->
- [ ] Click **🧬 DNA match** first, then look at the place pills – those are the parishes your matches come from <!-- show: #pillBar; tab: tree -->
- [ ] Check the **No place** pill – that many people can't be judged on place at all <!-- show: #pillBar; tab: tree -->

### Genesis 0.8 – a built-in guide, a tour and test steps · 2026-12-22

- **A ? button in the top right** tells you what the page you're on is for and what you can do there. The **?** key opens it too.
- **A guided tour** of the whole app, from **Settings › Guide** or from About. It opens each page in turn and lights up what it's talking about. It only looks at things – nothing in the vault is changed.
- **Test this release**, in Settings: the Try steps from the release notes as a tick list, with a **Show me** button that opens the right page and lights up the right thing, and **Walk me through them** for one step at a time. The ticks are remembered, and you can pick an earlier release from the list.
- The steps run in your own vault, so they only look at things or use your real work.

**Try:**
- [ ] Click the **?** in the top right – it explains the page you're on <!-- show: #helpBtn -->
- [ ] Open Settings › Guide › *Take the tour* and click through a few steps <!-- show: #guideBox; tab: settings -->
- [ ] In *Test this release*, click **Show me** on a step – the right page opens and the right thing lights up <!-- show: #testBox; tab: settings -->
- [ ] Tick a step off, leave Settings and come back – the tick is still there <!-- show: #testList; tab: settings -->

### Genesis 0.7.1 – the whole vault is read, even when some notes can't be · 2026-12-22

- **Fixed: a reopened vault showed only some of the people** (e.g. 4,500 of 17,000). If one note couldn't be read – online-only in OneDrive or Dropbox, or in use by another program – the whole read stopped, and the error message disappeared. Now Genesis tries such notes once more, then skips them and reads all the others.
- **A warning that stays on screen** names the notes that couldn't be read, says the counts may be incomplete, and has a **Try again** button.
- **Genesis remembers how many notes the vault had** last time it was read in full. If far fewer turn up, you're told (*"17,012 then, 4,500 now"*).
- Speed with 17,000 people is unchanged: about 8 s to open, also when some notes can't be read.

**Try:**
- [ ] Open your vault – the person count in the top right matches the vault (about 17,000)
- [ ] If a red *couldn't be read* warning shows, follow its advice and click Try again – the warning goes once the notes can be read

### Genesis 0.7 – gender icons on the tree cards · 2026-11-30

- **Every card in the tree has a small picture on the left**: a blue head-and-shoulders figure for men, a rust-coloured one with a bun for women, and a grey one when the sex isn't known. The icons also appear in **Save as picture** and **Print**. The cards are a little wider to make room for them.

**Try:**
- [ ] Open the tree – men, women and people with unknown sex can be told apart at a glance
- [ ] Picture ▾ › Save as picture – the icons are in the saved picture too

### Genesis 0.6 – new name and a logo · 2026-11-30

- **Gen Assist is now Genesis.** The file is now `Genesis.html`. It still remembers your vault, your backup folder and your settings.
- **A logo**: a small fan chart – the main person in gold in the middle, the father's side in blue, the mother's side in red. It's in the header, on the start screen, and as the icon on the browser tab.

**Try:**
- [ ] Open Genesis.html instead of GenAssist.html – your vault opens as before
- [ ] Look at the browser tab – it shows the fan-chart icon and the name Genesis

### Gen Assist 0.5 – Home, About, DNA tools and a clearer tree · 2026-11-30

- **Home** at the top of the menu, where the app now opens. It shows counts for the case (people, each side, DNA matches placed, connectors, loose segments and threads, emigrants, generations per side, missing information, possible date errors, not yet on Ancestry, open to-dos, last backup), plus open to-dos and the latest log.
- **About:** *How it works*, *The workflow* (the seven steps, and what Gen Assist, Claude and Ancestry/MyHeritage each do) and the *Roadmap*, copied from `docs/roadmap.md`.
- **The tree always fills the space**: it's fitted on opening, view change, a new starting person and window resize. **⌂** (or the Home key) goes straight back to the main person. The main person's card has a **🏠** and its own **gold** colour in every view.
- **Pill filters with counts on top of the tree**: Main, Paternal, Maternal, Both sides, DNA match, Connector, Loose thread, Emigrated, Same person, and the colour groups. Click to filter, and dim or hide the rest. They replace the legend and the Filter menu.
- **Fan view:** ancestors in a half circle, coloured by side or birth place.
- **Recent people** in the lower part of the left-hand menu, as in Horizons.
- **List or cards** on People, DNA matches, Loose segments, Not yet on Ancestry and Explore.
- **Search** says how many people match before listing them with their pills, and can show them all on the People page.
- **DNA matches** page:
  - **Matches:** sortable, with cM, segments, relationship, company, cluster, colour groups, side, **in the tree? (🌳 in the tree / 🧩 loose)**, shared matches, common ancestors and whether the cM fits.
  - **Shared matches:** for a chosen match, everyone shared, each marked 🌳 / 🧩 / ➕ not in the vault, with those who share with each other marked *triangulates*.
  - **AutoClusters:** matches in a cM range grouped by shared matches into a coloured grid, with each cluster's members and common ancestors. The cluster numbers can be saved on the matches.
- **Colour groups** for matches (Leeds-style dots), set in the person panel and named on the DNA matches page (saved in the case note).
- **Person panel:** life story (events in order, with ages), a warning for impossible dates, colour groups, shared matches, and research to-dos (Obsidian tasks in the note, gathered on Home and in the AI start prompt).
- **Missing information** gets a second tab, **Consistency check**, for impossible or suspicious dates across the whole vault.
- **Loose segments** show where a group came from (*From the GEDCOM import* = a lost connection, *Added here* = being worked on), when it was added, its DNA matches, and whether it's *being investigated*.
- **Not yet on Ancestry** shows the date each person was added. New people get a `created` date; people from earlier imports show the import date.
- **Explore:** browse every note by kind (persons, sources, cases, log entries) and read any of them.

**Try:**
- [ ] Open the app – it starts on Home with the case's counts
- [ ] In the tree, click a pill on top (e.g. Maternal) – only that side stays clear; ⌂ brings you back to the 🏠 main person
- [ ] On a DNA match, add shared matches in the panel, then open DNA matches › Shared matches – each one is marked in the tree, loose or not in the vault
- [ ] Open DNA matches › AutoClusters – matches that share with each other form coloured blocks
- [ ] Open About › The workflow – the seven steps of a case

### Gen Assist 0.4.1 – reconnects by itself, with progress · 2026-11-29

- **Reopens the last vault by itself**, showing *Opening … – Read x of N notes* with a progress bar. Before, the start page with "Open a vault folder" stayed on screen while thousands of notes were read, so it looked as if nothing was happening. Picking a folder then could leave the app showing only the few notes read so far.
- **One opening at a time:** a second Open vault while one is still reading is ignored.
- **When the browser wants your OK first** (it does after a restart unless you chose "Allow on every visit"), the start page shows one big *Reconnect to …* button instead of the folder picker, and a click anywhere on the page reconnects.
- **Faster:** notes are read 16 at a time, so 17,000 notes open in about 7 seconds in our test.

**Try:**
- [ ] Reload the page – you should see *Read x of N notes* counting up, then the tree
- [ ] When the browser asks for access to the folder, choose **Allow on every visit** – the next time it opens with no click at all

### Gen Assist 0.4 – menu, tree tools, relationships, loose segments, backups · 2026-11-29

- **Left-hand menu** (as in Horizons): Tree, People, Case, Loose segments, Missing information, Not yet on Ancestry and Settings, with counts. The vault name now sits next to Open vault, top right.
- **Right-click a person** for: View in tree (draws the tree around them and stays in the view you're in), Open details, Find relationship, Set as main person, Ancestors from here, Family from here, and hide/show siblings or descendants.
- **Arrows on the cards**, as on Ancestry. In the Family view: ▴ on top shows the ancestors (lower down it starts the view from that person), the side arrow hides or shows the siblings, ▴ below hides or shows the descendants. In the Ancestors view, the arrow on the right hides or shows the ancestors.
- **Panning like Obsidian:** the mouse wheel pans (Shift + wheel sideways), Ctrl + wheel zooms, space + drag pans even over the cards, and dragging the background still works.
- **Filters** (Filter ▾): paternal side, maternal side, DNA matches and the line to them, connectors, loose threads, and born in a place. You can dim the rest or hide it.
- **Colour by birth parish or county:** cards slim down to name, years and birth place, and people born in the same place share a colour.
- **Find relationship:** how two people are related, through which common ancestors, and the expected shared cM. Show the link draws only the two of them and the line between. A married couple who were cousins is recognised too.
- **cM checker** in the person panel: the relationships a shared cM value fits, with rough likelihoods, and whether the match's place in the tree fits. It updates as you type.
- **Loose segments:** groups of people connected to each other but not to the main person. Groups with DNA matches come first, and each can be drawn on its own.
- **Missing information:** gaps (birth date, birth place, parents) for the main person and three generations back, the DNA matches and the connectors. Everyone else is left out.
- **Progress** at the top of the Case page: people, DNA matches placed, loose segments, open loose threads, how far back each side goes, missing information, and what's not yet on Ancestry.
- **Recent ▾** next to the search box lists the people you've looked at lately. The search box shows matches as you type.
- **Picture ▾:** save the tree as it looks now as an SVG picture, or print it / save as PDF.
- **Full screen** (⛶ or Shift+F): only the tree. Esc leaves it.
- **Keyboard shortcuts:** arrows follow the family lines, Enter = View in tree, M = main person, R = relationship, A/F = views, 1–5 = filters, H = dim/hide, P = colour, 0 = fit, / = search. The full list is in Settings.
- **Backups:** a zip of the whole vault before every GEDCOM import, and Back up now in Settings. The app suggests a backup when the last one is more than 14 days old. Backups go to the vault's Backups folder, or to another folder chosen in Settings (e.g. a USB stick).
- **Faster with big trees:** the vault is re-read every 5 minutes instead of every 30 seconds, and family links are only worked out again when something has changed. With 17,000 people a click now redraws in about 5–30 ms.

**Try:**
- [ ] Right-click a cousin in the Family view and choose View in tree – the tree is redrawn around them, still in the Family view
- [ ] Right-click a DNA match and choose Find relationship to the main person, then Show the link – only the line between them is left
- [ ] Open Filter ▾, tick DNA matches and choose Hide the rest – only the matches and the line to them remain
- [ ] Choose Colour › by birth parish – people from the same parish share a colour
- [ ] Open Settings and press Back up now – a zip appears in the vault's Backups folder

### Gen Assist 0.3 – Not yet on Ancestry · 2026-11-29

- **Not yet on Ancestry**, on the Case page: Ancestry can't take a GEDCOM into an existing tree, so this lists what you have to enter there by hand. It shows people added in Gen Assist, and people from the GEDCOM that you've changed in Gen Assist with what changed (e.g. *Born: 1925-02-02 → 1924-02-02*, *Father: none → …*). Only what belongs in an Ancestry tree is compared: names, dates, places, emigration and family links. DNA data and research notes stay in Gen Assist.
- Tick **✓ Added to Ancestry** once a person is entered there, and they leave the list until the next change. The Case tab shows how many are waiting.
- Every person now gets a small hidden id (`gaId`), so they're recognised even after a rename. The comparison snapshot lives in the vault's `.genassist` folder, which Obsidian doesn't show. In a vault from 0.1–0.2, everything already there counts as on Ancestry.

**Try:**
- [ ] Add a missing parent in the tree, then open the Case page – the person is under *Not yet on Ancestry* as new, and the child as changed
- [ ] Enter them on Ancestry, then press ✓ Added to Ancestry – they leave the list

### Gen Assist 0.2 – vault check and Start AI session · 2026-11-29

- **Vault check:** an empty folder gets the folders Persons, Sources and Log as soon as it's opened, even if you skip the case setup. A case vault that's missing one of them gets it back, and the app says so. Nothing is ever moved or deleted. A folder with other things in it and no case note is left alone, in case it's the wrong folder.
- **Start AI session:** a new button in the header copies a start prompt to the clipboard, ready to paste into a new chat with Claude or another AI service, or to reset a session. It holds the standing instructions in Norwegian (role, methods, how to reason about an unknown father, the update-file format) and where the case stands: research question, main person and parents, and the case note's where-we-left-off, next steps and candidates. You see the prompt before you paste it.
- Fixed: when the app reopened the last vault by itself, the tree started out tiny; it is now fitted to the screen.

**Try:**
- [ ] Press **Start AI session** and paste into a new Claude chat – Claude should answer in Norwegian and ask where to start
- [ ] Open an empty folder and press "Not now" at the case setup – the folders Persons, Sources and Log are there
- [ ] In a case vault, delete the Sources folder and open the vault again – the folder is back, and the app says so

### Gen Assist 0.1 – first version: vault, GEDCOM import and the tree · 2026-11-29

- **Vaults:** open a case folder (Edge/Chrome), with a list of recent vaults and Reconnect. A new folder gets a case note and the folders Persons, Sources and Log. The vault is read again every 30 seconds, so changes made in Obsidian show up. A save never overwrites a change made elsewhere.
- **GEDCOM import:** reads files from Ancestry, MyHeritage and others (UTF-8, UTF-16 and Windows-1252). A preview shows how many people there are, where the file came from and who is already in the vault. Each person becomes a note named "name + birth year". Patronymic and farm name are split, places get parish and county, a baptism stands in for a missing birth, and emigration is kept. The import is logged in the case.
- **Ancestors view:** direct ancestors fanning out to the right, 3–8 generations, with empty "＋ Add father/mother" slots.
- **Family view:** everyone descending from a chosen ancestor (siblings, cousins and their children), with partners side by side.
- Both views have zoom, pan and folding. They mark paternal and maternal sides, DNA matches (shared cM and estimated relationship), connectors between the main person and a match, loose threads, emigrants, and the same person drawn twice (pedigree collapse).
- **Person panel:** see and edit a person, set the main person, and add a parent, checking first who is already in the vault. Changing the name or birth year renames the note, and all links follow.
- **People** list and **Case** page (research question, status, main person, log).

**Try:**
- [ ] Open an empty folder and set up a case – you should see the case created
- [ ] Import a GEDCOM file exported from Ancestry or MyHeritage – check the preview, then import
- [ ] Choose the main person – the tree is drawn with paternal (blue) and maternal (red) sides
- [ ] Switch to Family and pick an ancestor under "From" – cousins and their children appear
- [ ] Click a DNA match, enter shared cM and save – the card shows the cM, and the people between you are marked Connector
