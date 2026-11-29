# Gen Assist

A lightweight HTML app to support genealogy research (slektsforskning): keep track of research cases, the people involved, the sources consulted and a log of what has been searched.

See **DESIGN.md** for the full plan. The current version is a starter placeholder.

## Running it

No build step and no server needed — open `GenAssist.html` in a browser.
It can also be hosted on GitHub Pages (Settings → Pages → deploy from `main`, root folder) — the app is then at `.../Gen-Assist/GenAssist.html`.

## Features (v0.1)

- **Cases** – one per research question or client (e.g. "Unknown father of …")
- **Persons** – name, birth/death dates and places, linked to a case
- **Sources** – church books, censuses, DNA matches, archive records, with link and citation
- **Research log** – dated entries of what was searched and the result, so nothing is searched twice
- Search across the current list
- **Export / Import** as a single JSON file (backup or move between computers)

Data is stored in the browser's `localStorage` only — export regularly.

## Structure

```
GenAssist.html    the app (page layout)
css/styles.css    styling
js/store.js       localStorage data store + export/import
js/schema.js      field definitions for each record type
js/app.js         UI: tabs, cards, editor dialog
```

To add or change fields, edit `js/schema.js` — the forms and cards follow automatically.
