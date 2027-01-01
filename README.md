# Daybook

An iPhone web app with one page per day: classes, habits, to-dos, meeting notes and a journal. There's no build step and no server-side data. Everything is stored on the phone.

## Run it on a computer

```
python -m http.server 8000
```

Then open http://localhost:8000. Add `?demo` to the address to try it with sample entries, which are saved separately from real ones.

Run the tests with `node --test`.

## Files

| Path | What it is |
|---|---|
| `index.html` | App page |
| `css/app.css` | All styles |
| `js/store.js` | Data model, saving, streaks, graph numbers and search |
| `js/app.js` | Day page, week strip, calendar and search |
| `js/graphs.js` | Progress graphs |
| `js/repeat.js` | How often a habit repeats: wording and the picker |
| `js/sheets.js` | Add, edit, timetable, habits and settings sheets, and backups |
| `js/motion.js` | Springs, dragging and swipeable pages |
| `js/ui.js` | Icons, sheet and message helpers |
| `js/dates.js` | Date arithmetic and formatting |
| `js/demo.js` | Sample entries for `?demo` |
| `sw.js` | Offline support |
| `tools/make-icons.mjs` | Regenerates the app icons (`node tools/make-icons.mjs`) |

## Things to know

- **Raise `VERSION` in `sw.js` with every change you publish.** Otherwise phones keep the old version. List any new file there too.
- A Safari tab and the Home Screen app keep separate data. Add the app to the Home Screen first, then start writing.
- Deleting the app from the Home Screen deletes its data. Use **Settings → Save a backup file** now and then.
