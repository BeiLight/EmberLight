# Ember Ledger

A local-first, single-user D&D 5e companion for desktop browsers. All data
lives in IndexedDB on this device. There is no account, backend, or sync.

## Install & Use (No Coding Required)

1. Open [Ember Ledger](https://beilight.github.io/EmberLight/) in Chrome or Edge.
2. Click **Install App** (or the install icon in the address bar) and confirm.
3. Right-click the app icon on the Windows taskbar and select **Pin to taskbar**.

After its first successful load, the app works offline. Your data is stored
locally in IndexedDB, not synced across browser profiles, devices, or URLs.
Use **Full Backup JSON Export** in the app’s DM Mode before clearing browser
site data.

## Local Development

Requires Node.js 20.19+ on the Node 20 line, or Node.js 22.12+.

```sh
npm ci
npm run dev
```

For the installable, offline-enabled app, use the production build:

```sh
npm run build
npm run preview
```

The default preview is at http://localhost:4173/. For GitHub Pages, set
**Settings → Pages → Source: GitHub Actions** once in the repository. The
deployment workflow builds and publishes the repository subpath on pushes to
`main` or when started manually from the Actions tab.

## Use

Create a character and edit their stats, proficiencies, health, and biography
on **Overview**. Equip armor and a shield from their inventory to calculate
AC. **DM-Only Notes** are stored separately, not access-controlled. Currency
balances are independent; carry weight includes coins without whole-pound
rounding. Where the SRD omits a weight, the item shows “Not listed in SRD”
and does not contribute to the total. Pack weight is the sum of listed
contents. **Unpack** in the compendium adds the contents directly; **Unpack**
in inventory trades one owned pack for its contents.

Find gear, spells, monsters, and conditions in the **SRD Compendium**. Gear
and spells can be added to the active character. The **Dice Roller** accepts
formulas such as `2d6+4`; advantage/disadvantage rolls the whole formula twice
and keeps the higher/lower roll. Its history is also device-local.

## Run a shop or share data

Use **Custom Creator** to create items and spells for the compendium. Only
custom items with a valid tag such as `shop:general` appear in any shop.
**Shops** opens the General Store. Create a named merchant to choose explicit
stock, include matching tagged goods, and apply a price adjustment. Adjusted
prices are rounded to the nearest whole coin in the original denomination.
Purchases never exchange coins. A DM override grants a blocked purchase
without an automatic deduction and opens an editor for manual changes.
Sell one item at a time from Inventory, starting at half its base price
(rounded down).

**JSON Manager** exchanges files without a network connection. A full backup
includes private DM notes and replaces the entire ledger on restore. Character
packets omit DM notes and include the Player Campaign Notebook; an ID match updates player data only. For an unmatched
ID, review the diff and choose a new character or an existing local character.
Custom content packs and shop presets import independently. A Player Request
lists selected items or spells for DM review and never changes a character.

## Run a session

**Loot Tables** includes five editable starters. Roll once or in batches,
send linked items, text finds, or denomination-specific coins to a character,
or copy a result to a campaign session. Export a single table with its linked
custom items in **JSON Manager**. Full backups also include campaigns, custom
monsters, saved encounter presets, and the active encounter.

**Combat Tracker** links player characters and tracks SRD or custom monsters,
initiative, turns, HP, and timed conditions. Counters tick at the start of
each round. To reuse a monster lineup, add its monsters, name and save an
**Encounter Preset**, then click **Load preset** to replace the current
encounter and roll fresh initiative. At viewport widths of 1280 px or more, **DM Split-View**
lets you use any two views side by side.

The **Player Campaign Notebook** organizes public Markdown into sessions,
NPCs, locations, and quests. The **DM Campaign Notebook** is separate and
private; older campaign notes migrate there. Character files and **Player
Notebook packets** merge public notes by campaign and note ID. For a single
DM note, choose **Export Handout JSON**, then import it from **JSON Manager**
into the Player Campaign Notebook. To strip a private section from the
handout, put `:::secret` or `:::dm` on its own line before it and close it
with `:::` on its own line. Leave the strip option checked and review the file
before sharing; unmarked text is included.

## Play, edit, and share rules

Ember Ledger starts in **Player Mode** by default. Choose **DM Mode** and enter
the default PIN **1211** to unlock private notes, encounters, and content
controls. Use **Settings → Role & Security → Change PIN** to replace it, or
clear it there. Settings also controls the startup role and visual dice
animation speed. The PIN is a local convenience lock, not encryption.

The sheet opens in **Play Mode**, with build fields locked and live trackers
available. Use **Edit Sheet** to change abilities, proficiencies, identity,
maximums, and features. Equip armor, shields, and weapons from Inventory.
Use short and long rests to spend or recover hit dice and recharge features.
Open the **Coin Transaction Ledger** in Inventory → Currency to see timestamped
changes from trade, loot, DM override edits, and manual coin edits.
In DM Mode, edit SRD entries or reset them to the bundled defaults. Share
rules, custom content, and shops with **Export DM World Pack** in JSON Manager.

## Verification

Run `npm test` for Vitest. To repeat the standalone browser check, start
`npm run preview` after building, then run `npx playwright install chromium`
and `npm run verify:browser`. Alternatively, set `CHROME_PATH` to an existing
Chromium or Chrome executable. Screenshots go to the ignored `verification/`
directory.
Run `npm run verify:phase2` against the same preview to check the migration,
shops, custom content, and JSON round trips. Run `npm run verify:phase3` to
check loot, combat, the notebook, split-view, and updated backups.
Run `npm run verify:phase4` to check the role switch, PIN, sheet, rests,
SRD edits, World Pack, and settings.
Run `npm run verify:phase4b` for default Player startup, separate notebooks,
handouts, coin transactions, and preset loading.

To check GitHub Pages paths locally, run
`VITE_BASE_PATH=/ember-ledger/ npm run build`, then
`node scripts/verify-pages.mjs`. This serves the subpath build and saves
install and update screenshots to `verification/pages/`.

## SRD attribution

Bundled data: 237 equipment entries, 319 spells, 334 monsters, 15 conditions,
39 equipment categories, and 11 weapon properties from the English 2014
dataset at the pinned revision recorded in [the attribution](public/srd-attribution.txt).
This work includes material from Wizards of the Coast LLC's SRD 5.1 under
CC BY 4.0. The upstream database's [MIT license](public/5e-database-LICENSE.txt)
is included.
