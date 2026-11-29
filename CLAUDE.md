# Gen Assist — notes for Claude

- Owner: Geir Waaler. Purpose: a personal tool for genealogy research (Norwegian sources: Digitalarkivet, church books, censuses, farm names; DNA tools such as MyHeritage).
- Plain HTML/CSS/vanilla JS, no build step, no dependencies. Must keep working by opening `GenAssist.html` directly and on GitHub Pages.
- Data lives in `localStorage` under key `gen-assist-data-v1`; export/import is one JSON file. If the data shape changes, bump `version` and migrate old data in `store.js` — never silently drop user data.
- Record types and their fields are defined in `js/schema.js`.
- Keep UI text in English unless Geir asks otherwise.
- **Read `DESIGN.md` first.** It holds everything agreed with Geir (vault per case, tree, loose threads, round trip with Claude). The current localStorage app is a placeholder to be replaced by the Markdown vault model.
- Vault access copies Horizons (GeirWaaler/CRM-Horizons, `app3/src/ui.js` `useFolder`/`idb`, `vault.js` `assertUnchanged`/`renameNote`): folder picker, handle kept in IndexedDB with a Reconnect button, 30-second re-read, conflict check before every write, deletes go to `.trash`, renames update links and keep the old name as an alias.
