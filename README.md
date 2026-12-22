# Genesis

A tool for genealogy research (slektsforskning): one place for the family tree, DNA matches, loose threads and research notes, with Claude helping to find patterns. See **DESIGN.md** for the full plan.

## Using it

1. Download `Genesis.html` and open it in **Edge or Chrome** on a PC (directly, not inside Teams).
2. **Open a vault folder.** Each case has its own folder of Markdown notes, which can also be opened in Obsidian. Pick an empty folder to start a new case.
3. **Import GEDCOM**: export your tree from Ancestry or MyHeritage as a GEDCOM file and import it. You see a preview before anything is written.
4. Choose the **main person**. The tree is drawn from their point of view.

Everything stays in your folder; nothing is sent anywhere.

## For developers

```
src/            the app's source (shell.html + JS files)
build.py        builds Genesis.html from src/
tests/          browser tests and a fictional sample GEDCOM
DESIGN.md       everything agreed about what the app does
CHANGELOG.md    what changed in each version
docs/           roadmap.md, patterns.md (what Genesis sees that an Ancestry tree can't),
                ai-update-session.md (instructions for the screenshots -> update file thread),
                copilot-recap.md (overview for Copilot, who prepares the prompts)
```

`python3 build.py && python3 tests/test_app.py --shots`
