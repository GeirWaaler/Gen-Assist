# Changelog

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
