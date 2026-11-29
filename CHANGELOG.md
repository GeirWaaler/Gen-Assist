# Changelog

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
