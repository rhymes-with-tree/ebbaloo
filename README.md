# Ebbaloo

A small, private, phone-first web app for tracking symptoms and triggers of any kind: a migraine, feeling overwhelmed, or "not sure yet", plus anything you add.

For each event you log:

- **What led up to it?** Triggers, as tap-to-select chips that remember what you used before.
- **Symptoms**, each rated mild, moderate or severe, with a reminder of how bad it was last time.
- **What did you try?** Each rated from "made it worse" to "helped a lot".

When it started earlier, tap **Started earlier** for 1 hr ago, this morning or yesterday, or set the exact time. Going **Back** keeps what you tapped, and removes, deletes and saves can be taken back with **Undo** for a few seconds.

**Help now** is the big button on the home screen. Pick what it's about, and it opens that category's plan, written ahead of time (take a triptan, quiet dark room, cold on the neck), as big check buttons with no questions. The first step you check saves a time-stamped event marked *finish later*, so you can fill it in when you're able. To log something, open **My Events**: the category tiles and today's logs are at the top. **My Plans** holds every plan. A plan can belong to a category or stand on its own (say, a Shutdown plan), and you can give it a category later. A plan page lists your steps first. For a plan with a category, it then shows what has helped some or a lot and how often, with **Add to plan?**, then triggers to avoid. Tap **+ pattern** on a step to note it as a support, choosing the category if the plan has none and how much it helps. Help now from a plan with no category files its event under Not Sure Yet.

**My Events** shows a timeline. **My Patterns** holds the patterns you notice: trigger → symptom links and what helps, each with how many events back it up, most often first. Pairs that keep coming up together ("loud room → headache, 3 times") are offered as suggestions you can **Keep** or turn down with **Not this**; nothing becomes a pattern until you keep it. **I already know this helps** (or the ☆ next to something you tried while logging) notes a support for the whole category.

**My Favorites** keeps lists of things you love: TV, music, movies and foods to start, plus any list you add. Add your own subtitles to sort a list into groups, and tap **Edit** to reorder, move or remove items, and to rename, reorder or remove subtitles.

**My Word Support** is a tap-to-pick word board for times when talking is hard, such as during a therapy session. Words are grouped into colored categories (answers, numbers, feelings, body sensations and more), each with a glyph. Tap words to pick them, then **Show big** to fill the screen with them so you can turn the phone or tablet toward someone. Tap **Edit** to reword, re-glyph, reorder or move words, add your own words and categories, rename or recolor categories, or put back the starter words.

## Privacy

There is no server and no account. What you log is stored on the device in the browser's IndexedDB, and the app never sends it anywhere. The app's files, its font included, all come from GitHub Pages, so GitHub can see that a device opened the app, but not what's in it.

**Backup** on the home screen saves or loads a JSON backup file. Without a password, anyone with that file can read it. With a password (also on the Backup page), the data on the device and new backup files are locked with it, and nobody can open them if it's forgotten. A backup file saved with the password on needs that same password, and restoring one doesn't put a password on the device. Dark mode and sound settings don't travel in the file either. After restoring, the app says so.

With a password on, the page is covered while the app is out of sight, and it locks after 5 minutes away or 5 minutes without a touch (not while a timer runs). It can be set to lock as soon as the app is left, and **Lock Ebbaloo** is in the songbird's panel.

The first time a new version opens on a device, it copies what's saved there, exactly as it is, before anything changes it. The last 5 of these stay in the same browser storage, at most two a day, locked with the password if there is one, and **Backup** lists them to go back to. Going back, or restoring a backup file, first keeps what was there as a copy too, 3 of each. The copy with the newest entries is never dropped. **Erase everything** erases the copies, and so does clearing the browser's data.

These stay outside the lock, on the device only: the people added to Urgent help (so they show on the lock screen), the Word Help groups ticked to show there (none to start), a timed run's times and when it ended (no names), a Birdsong tune that wasn't saved, how many entries each copy holds and the day of its newest one, Dark mode, sound settings, and which tab was last open.

The font is [Baloo 2](https://github.com/EkType/Baloo2), under the SIL Open Font License (`public/baloo-2-license.txt`).

## Development

```sh
npm install
npm run dev     # local dev server
npm test        # unit tests (pattern logic)
npm run build   # production build in dist/
```

The app is published to https://rhymes-with-tree.github.io/ebbaloo/ by `.github/workflows/deploy.yml` on every push to main.

Built with Vite, TypeScript and Preact. `public/sw.js` keeps the last loaded copy available offline, and `public/manifest.webmanifest` lets it be added to a phone's home screen.
