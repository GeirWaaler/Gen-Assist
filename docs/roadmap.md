# Genesis – roadmap

Kept up to date whenever something is agreed. The full decisions are in [DESIGN.md](../DESIGN.md).

## Where Genesis is going

Genesis gathers a case in one place: the family tree, the DNA matches, the loose threads and the research notes, kept in a folder of Markdown notes that Obsidian can open too. Claude helps with the thinking through files you hand over yourself – the app never sends anything anywhere.

### Built

- **0.1** – a vault per case, GEDCOM import, the Ancestors and Family views, the person panel.
- **0.2** – the vault check (standard folders put back), the Start AI session button.
- **0.3** – Not yet on Ancestry: what to enter by hand on Ancestry.
- **0.4** – left-hand menu, right-click menu, card arrows, filters, place colours, Find relationship and the cM checker, loose segments, missing information, picture/print, keyboard shortcuts, backups.
- **0.4.1** – reopens the last vault by itself, counting "Read x of N notes".
- **0.5** – a Home page; About (how it works, the workflow, this roadmap); every tree fills the space, with a ⌂ button back to the main person, whose card now has a 🏠 and its own gold colour; pill filters with counts on top of the tree; recent people in the left-hand menu; list or card view; dates on new people; loose-segment cards that say where a group came from and whether it's being investigated; Explore; search that counts the hits; a DNA matches page with shared matches (in the tree / loose / not in the vault) and AutoClusters; colour groups; life story and a check for impossible dates; a fan chart; research to-dos.

- **0.6** – the new name, Genesis (the file is now Genesis.html), and a logo: a fan chart with the main person in gold, the father's side in blue and the mother's side in red – also the icon in the browser tab.
- **0.7** – gender icons on the tree cards: blue for men, rust for women, grey when the sex isn't known.
- **0.7.1** – fixed: a vault is always read in full; notes that can't be read are named, with Try again, and you're warned if far fewer notes turn up than last time.
- **0.8** – a built-in guide: a **?** on every page, a guided tour of the whole app from Settings, and the release's test steps as a tick list with *Show me*.
- **0.9** – birth place as filter pills: each of the commonest birth places gets a pill with a count, counted over whatever the other filters keep, with a *No place* pill for the gaps.

### Agreed, waiting to be built

Both of these bring DNA matches into the vault without typing them in, and both check first whether the person is already there.

- **Paste matches.** Copy a match list from MyHeritage or Ancestry and paste it into Genesis. It reads the rows, shows you what it found, and writes the people after you say yes – as the GEDCOM import does.
- **The round trip with Claude.** You upload screenshots (a match, a church book, a census) to a Claude chat and get back one update file. Genesis shows every change on its own line with Claude's reason and how sure it is; you accept or reject each one, and anything you leave goes on an *Unsettled* list for later. Nothing reaches the vault unapproved, and every import writes a log entry.
- **One file, many people.** An update file can hold a whole session's screenshots. Genesis works out everything first, then asks you only about the ones it isn't sure of.
- **Is this person already in the vault?** Part of both. Same company and username means the same person, no question asked; same name and birth year is preselected; a name on its own is shown as a candidate with birth place and parents so you can judge. You can always say *not the same person*. New information is added to the person you pick: empty fields fill in, a field that already has a value is never overwritten without you choosing, and shared matches and colour groups are added to rather than replaced.

### Only if the app gets slow with very big trees

- A focus setting: work with the relevant people only.
- A lighter re-read using a small index file.

### Later

- The round trip with Claude: case brief out, update file in, with a review screen and an Unsettled list.
- Sources as their own notes, the DNA canvas, the duplicates list and merging, GEDCOM export.
