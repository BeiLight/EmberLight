# Ember Ledger

A single-user D&D 5e companion for desktop browsers. Characters and dice history
live in IndexedDB on this device. There is no account, backend, or sync.

## Run or install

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

Open the preview URL (normally http://localhost:4173) in Chrome or Edge on
Windows. Wait for the first load to finish online. Use the **Install** icon in
the address bar or the browser menu (**Apps → Install this site as an app** in
Edge; **Cast, save, and share → Install page as app** in Chrome). Pin the
installed app from the Windows taskbar or Start menu. The installed app works
offline after its first successful production load. For hosting, use HTTPS
(localhost is also supported). Keep the same browser profile and origin: data
is not shared across profiles or ports, and clearing site data removes it.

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

## Verification

Run `npm test` for Vitest. To repeat the standalone browser check, start
`npm run preview` after building, then run `npx playwright install chromium`
and `npm run verify:browser`. Alternatively, set `CHROME_PATH` to an existing
Chromium or Chrome executable. Screenshots go to the ignored `verification/`
directory.

## SRD attribution

Bundled data: 237 equipment entries, 319 spells, 334 monsters, 15 conditions,
39 equipment categories, and 11 weapon properties from the English 2014
dataset at the pinned revision recorded in [the attribution](public/srd-attribution.txt).
This work includes material from Wizards of the Coast LLC's SRD 5.1 under
CC BY 4.0. The upstream database's [MIT license](public/5e-database-LICENSE.txt)
is included.
