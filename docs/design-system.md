# Design system

How Finance Wolf looks. Read it before changing a screen or a mockup.

- Values: `apps/web/src/tokens.css`, the only place they are written. This file says what they are for.
- To see it: `npm run mockups`, "Design system" (`docs/mockups/design-system.html`).
- `docs/mockups/tokens.css` and `docs/mockups/icon.svg` are copies, because the mockups open without a server.
  For a design change, edit the copy first, get it approved, then change the app's file.
  `scripts/design-system.test.ts` fails while they differ, when a token is missing here or on the page, or when a
  text colour is hard to read.

## Principles

1. Each colour has one job: an area says where you are, a person says whose it is, the brand says what to tap.
2. Figures come first: plain surfaces behind numbers, one filled card per screen at most.
3. Colour never says something alone: a word, a sign or an icon goes with it.
4. Show before telling: when designing or changing a screen, look for the visual form first (an icon, a colour, a
   short animation), always with its text.

## Colours

| Token | For | Not for |
|-------|-----|---------|
| `--bg`, `--card`, `--line` | Page, cards and sheets, borders | |
| `--line-strong` | Dashed borders, sheet handle, unchecked box | Card borders |
| `--neutral-soft` | Neutral tiles and pills | Disabled text |
| `--text`, `--muted` | Text; secondary text | |
| `--on-fill` | Text and icons on a filled colour | Backgrounds: use `--card` |
| `--brand`, `--brand-soft` | Main button, "+", links, focus; chosen option | Naming a person |
| `--logo-violet`, `--logo-indigo`, `--logo-cyan` | The gradient of the icon and the opening animation. The violet alone: the stars and mic buttons of a new movement and what a message filled (✦) | Behind data, any other button |
| `--money`, `--money-soft` | Cuentas: its app bar, icon and the common pesos card | Buttons, "all good" |
| `--bills`, `--bills-soft` | Facturas: its app bar and icon | Buttons |
| `--area`, `--area-soft` | The colour of the area around it: set `area-money` or `area-bills` on the parent | |
| `--carlos`, `--carlos-soft` | Carlos: avatar, name, own dollars | Links, information |
| `--dani`, `--dani-soft` | Daniela: the same | Decoration |
| `--ok`, `--ok-soft` | Money in, up to date; the icon of Ingreso in a new movement | Cuentas |
| `--warn`, `--warn-soft`, `--warn-text` | Needs attention: icon, background, text on it | Errors |
| `--bad`, `--bad-soft`, `--bad-text` | Error, overdue, below zero: border and icon, background, text on it; the month's count of expenses and the icon of Gasto in a new movement (`--bad-text`) | Every money out in a list |

Category tiles have their own tones, in `apps/web/src/components/categoryTones.css`.

The flying bills of a dollar purchase (`apps/web/public/logos/usd-purchase.svg`, 36 px in its tile, 24 px in the tabs of a new movement) are our one drawing
in colour. Its colours live in the file, like a flag's, and are not for anything else. Other icons stay line icons.

The owner compared ten palettes and kept these colours (2026-12-31): do not propose another one unless asked. `--brand`
and `--money` have the same green, but stay apart, because their jobs differ.

## Letters

`--font-figure` main amount, `--font-title` screen title, `--font-xl` section title, `--font-l` text and fields,
`--font-m` supporting text, `--font-s` labels and errors, `--font-xs` bottom bar only.
Weights: 400 text, 600 labels and buttons, 700 titles and figures.

## Corners, spaces and shadow

- `--radius-control` buttons and fields, `--radius-panel` banners, `--radius` cards, `--radius-pill` pills. A sheet has
  24 px on its top corners.
- `--space-xs` icon and its text, `--space-s` between controls, `--space-m` between cards, `--space-l` inside a card and
  at the sides of the screen.
- `--shadow` for cards. Only the "+" button, the common pesos card and sheets have another one.

## Pieces

Reuse these before drawing a new one.

| Piece | For | In the app |
|-------|-----|------------|
| App bar | The top of every screen: area icon, title, subtitle, and the pill with the gear and avatar that opens Ajustes. Tinted by area: `--money-soft` in Cuentas, `--bills-soft` in Facturas; plain `--bg` outside them. A close or back button can take the icon's place | `components/AppBar.vue` |
| Initials, 18 px, filled | Whose a movement is: C, D, or both with D over C. With the name in the detail. Also in place of a name in the title of an option ("Transferencia ARS a D…"); explanatory lines keep names | `components/PersonInitials.vue`, `features/history/SplitTag.vue` |
| For whom choice | Who an expense or bought dollars are for: 28 px initials (C, D, or both with D over C) and what it does ("100%", "50 / 50") on one line, centred; a longer text goes under them. The name is what gets read aloud. Money taken keeps words | `components/PersonChoice.vue` |
| Account choice | Choosing an account: a chip with the bank's logo (28 px), its short name ("Común", "Galicia", "Mercado Pago") and the initials of whose it is; without a bank, the name and the initials. The common account goes first. The chosen one looks like any other chosen option (`--brand` on `--brand-soft`). The full name is what gets read aloud | `components/AccountTiles.vue` |
| Avatar, filled or soft | Who is using the app (34 px in the app bar, with the gear; 52 px in Ajustes); soft 26 px: who attends to a bill | `components/PersonAvatar.vue` |
| Amount with its flag | Every amount in a list; the flag tells pesos from dollars. A second amount (what dollars cost) goes under it in `--muted`, `--font-m` | `features/history/MoneyText.vue` |
| Income amount | Money in, in a list of movements: `--on-fill` on a filled `--ok` pill; plain if voided | `features/history/HistoryRow.vue` |
| Common pesos card | The one filled surface | `components/CommonTotal.vue` |
| Own card | What is only one person's, in their colour | `components/OwnDollars.vue` |
| Eye | Hides a money card with a blur | `components/EyeButton.vue` |
| Debt effect | What an entry does to the debt | `components/IouEffect.vue` |
| Bank flag | A balance that did not match, or was checked long ago | `components/BankFlag.vue` |
| Category tile | The icon of a category in its tone | `components/categoryTones.css`, `AppIcon.vue` |
| Fold | A section that opens with a tap on its row | `components/FoldSection.vue` |
| Month band | The title of a month in a list; a tap folds it. `--area-soft` with `--text`, the same for every month | `features/history/HistoryScreen.vue` |
| Month counts | Under the month title: an icon and a number per type, none for zero. Expenses `--bad-text` on `--bad-soft` with a falling line, income `--on-fill` on `--ok` with a rising one, dollar purchases the flying bills, the rest three dots; the last two on `--card` | `features/history/MonthPills.vue` |
| Choice in two steps | A usual case and the rest: two options, one under the other, each with a line that explains it; the usual one comes chosen. The second opens its own options under it, with none chosen, and the fields that depend on them wait for that choice | `components/UsdPurchaseForm.vue` |
| Amount of a movement | The box where the amount is typed, in Gasto, Ingreso, Transferencia and a correction: a field like the others (`--card`, `--line`), with the biggest letters, or `--font-figure` when it is long. A tap anywhere in it starts typing; the border is `--brand` with the focus and `--bad` with an error | `components/MovementForm.vue` |
| Kind of movement | The tabs of a new movement: over each name, the icon that kind has in Movimientos. Gasto a falling line in `--bad-text`, Ingreso a rising one in `--ok`, Compra USD the flying bills (24 px). Transferencia has no tab: in Gasto and Compra USD, a 44 px row under them in `--brand` with the two arrows opens it, and its title and when to use it take the place of that row | `features/quick-add/QuickAddScreen.vue` |
| Day header | The date over its entries; stays under the search row while they scroll | `features/history/HistoryScreen.vue` |
| Autocomplete button | Say a movement in one sentence: 68 px wide, as tall as the save button and left of it in a new movement, `--logo-violet` with `--on-fill`, "Auto" under the icon in `--font-xs`. Stars, pencil and microphone take turns, 2 s each; only the stars with reduced motion. A `--warn-soft` "BETA" tag on it | `features/quick-add/AutoButton.vue` |
| More below | While fields are left under the save bar of a new movement: they fade into `--bg` and a 44 px round `--card` button with a 2 px `--brand` border and a `--brand` double down chevron that bobs (still with reduced motion) sits on the bar's edge, at the right. A tap scrolls to them; gone once everything shows | `features/quick-add/QuickAddScreen.vue` |
| Mic button | Record a movement, above the text of its sheet: 128 px round, `--logo-violet` with `--on-fill`. Recording: `--bad-text` with a stop square and a ring for the minute; the last 10 s the ring and the time turn `--warn`, with a warning. While the audio becomes text a violet arc turns (still with reduced motion). Its errors are `--warn-soft` notes under it. | `components/VoiceRecorder.vue` |
| Examples | Closed behind "Ver ejemplos"; a tap on a row fills the text; an up-left arrow in `--brand` says so | `features/quick-add/MessageSheet.vue` |
| Field mark | "✦ del mensaje" in `--logo-violet` beside a label; what the message left out, in a `--warn-soft` note under it | `components/FieldMark.vue` |
| Searchable list | Choosing a category or concept: the field shows the tile and the name; a tap opens a tall sheet with a search box (case and accents ignored, groups found too), a tile per row, the chosen one on `--brand-soft`, and "Crear «texto»" in `--brand` when no name matches exactly. The keyboard opens only on the search box | `components/CategoryPicker.vue` |
| Sheet | A task over the screen, from below | `components/BottomSheet.vue` |
| "+" button | A new movement; it turns into an × | `components/BottomNav.vue` |

An initial never stands alone for a screen reader: it carries the person's name, or "Compartido".

## Rules

- No new colour, size or corner in a component: use a token. If none fits, propose it here first.
- Text has a contrast of at least 4.5 to 1 with its background; what is tapped measures at least 44 px.
- Motion lasts under half a second, except the opening animation, and is off with "reduce motion".
- Currencies: ARS and USD in words ("ARS pagados"), AR$ and US$ only before a figure ("AR$ 500,00").
- Light mode only. Dark mode is an idea in `KANBAN.md`.

A test refuses a colour, a letter size or a corner written by hand. Exceptions: the category tones, the opening
animation and the flags; 16 px in a field (below it the iPhone zooms) and the 44 px of the amount being typed;
circles, the top of a sheet and tiny marks.
