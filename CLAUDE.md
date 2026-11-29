# Gen Assist — notes for Claude

- Owner: Geir Waaler. Purpose: a personal tool for genealogy research (Norwegian sources: Digitalarkivet, church books, censuses, farm names; DNA tools such as MyHeritage).
- Plain HTML/CSS/vanilla JS, no build step, no dependencies. Must keep working by opening `GenAssist.html` directly and on GitHub Pages.
- Data lives in `localStorage` under key `gen-assist-data-v1`; export/import is one JSON file. If the data shape changes, bump `version` and migrate old data in `store.js` — never silently drop user data.
- Record types and their fields are defined in `js/schema.js`.
- Keep UI text in English unless Geir asks otherwise.
