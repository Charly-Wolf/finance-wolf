# UI/UX audit of Cuentas (FW-084)

Date: 2026-12-30, on commit `cd2ffa3`. Local app, invented figures only. Seen as Carlos and as Daniela.
Method: a review by hand, plus `critique` (three design reviews, three automatic scans) and `audit` of the
`/impeccable` skill, 4.13.22. Its findings are listed only after checking them in the app or the code.
Nothing here is approved work: the owner picks what becomes a card.

- **P1, serious:** can cause a wrong entry or a misread balance, or blocks a task. Phase 1 does not close with one open.
- **P2:** slows or confuses. **P3:** polish.

## P1

- **A01 A payment can be recorded twice.** If the server saves a payment but its answer is lost, the sheet says "No se pudo
  registrar el pago". Closing it and trying again saves a second one, because the debt on screen is not read again and
  the retry gets a new ID. Reproduced: 100.000 paid once, 200.000 taken off the debt. Direction: keep the ID and
  read the balances again after a failure. New card (ledger). Check the other forms for the same case.
- **A02 A failed payment can go unnoticed.** The sheet can be closed while it is saving; if the save then fails, no error is
  shown. Reproduced. Direction: do not close while saving, as the bank check does. New, same card as A01.
- **A03 A category is already chosen.** New expense starts on "ARBA · Ezeiza", so an expense saved without looking gets the
  wrong category. Covered by FW-082.
- **A04 Choosing "for whom" also changes who paid.** With the payer untouched, "De Daniela" moves it from "Cuenta común" to
  Daniela's account, and the form says the debt does not change. If Carlos paid, the entry is wrong. The debt line and
  "Guardar" are below the visible area. Direction: never move the payer; keep the debt line in view. Partly in
  FW-082 (order, visible "Guardar"); add the payer to it.
- **A05 "Debe más" when the debt goes down.** If Daniela owes Carlos and she pays a shared bill, the form and Movimientos say
  "Carlos debe $ 19.000 más". Carlos owes nothing: her debt went down. Direction: say what happens to the current debt,
  from the viewer's side. Add to FW-082.

## P2: Saldos and Resumen

- **A06** "Pago registrado" appears at the end of the page (1942 px down on an 839 px screen) and is not announced to
  screen readers. Fits the A01 card or FW-071B.
- **A07** The payment sheet never says the currency, and with two debts "Registrar pago entre nosotros" is only for
  pesos while dollars have their own "Saldar". Fits FW-071B.
- **A08** The payment sheet preselects both accounts, so Daniela's screen picks one of Carlos's. Fits FW-071B.
- **A09** An amount over the debt gives the same message as a server failure. Direction: name the limit. Fits FW-071B.
- **A10** "Por qué este saldo" explains the debt; nothing explains "Tu saldo". The initial debt is hidden in
  "Movimientos anteriores". Covered by FW-071A, except the last point.
- **A11** "Total en común" adds each one's own dollars, which are not shared; half of it is nobody's part. Fits FW-071A.
- **A12** After a failed bank check, the total and each one's part show no sign of it, here or on Resumen. Fits FW-071A.
- **A13** On Resumen the debt is the smallest text, placed under the other sibling's balance. Fits FW-071B.
- **A14** Saldos is blank while loading, and a failure offers no retry. Movimientos is blank while loading too. New, small.
- **A15** Figures are not read again when the app comes back to the front, so they can be old. New, small.

## P2: Movimientos and the form

- **A16** Back leaves the app from any screen except the new entry; with a correction open, what was typed is lost. New.
- **A17** Escape or a tap outside closes a correction and loses the changes; a new entry asks first. New, with A16.
- **A18** "Anular" on the opening balances shows the generic text, with no word that every balance depends on them. New, small.
- **A19** "Editar" and "Anular" on every row leave three and a half entries on screen, and there is no search. Covered by FW-082 and FW-100.
- **A20** For a bill paid by turns, choosing the payer changes the split without saying so. Add to FW-082.
- **A21** `C:Unreconciled:ARS` is shown as an account; Daniela's is just "Daniela". Covered by FW-082 and FW-071B.
- **A22** Missing data gives "No se pudo guardar el movimiento", as a server failure does, and the message stays after
  correcting it. Add to FW-082.
- **A23** "Fondo a Carlos / Daniela" is a transfer but sits under "Gasto", in "¿Para quién es?". Add to FW-082.
- **A24** Switching from Gasto to Ingreso keeps the amount and description. Add to FW-082.
- **A25** "Contraasiento" is an accounting word. New, small.

- **A40** An entry dated the same day as the opening balances is told "Esta fecha es anterior a los saldos iniciales". The question
  is right, the word is not. Direction: "Los saldos iniciales son del final de este día". New, small.
- **A41** The opening row lists every account, some twice ("Mi Galicia" for pesos and for dollars), and adds up money of different
  owners. The mockup shows only its name and date, which is better. Add to FW-082.

## P2: everywhere

- **A26** Several names for the same money: "Cuenta común", "Dinero mezclado", "ARS en BNA (50 / 50)", "fondo", "fondo común".
  Decide one with the FW-071A mockup.
- **A27** After a failed payment, focus is lost and Escape stops closing the sheet; after a normal close, focus does not go
  back to the button. New, small.
- **A28** Text sizes are in pixels, down to 11 px, so most of it ignores a larger root text size. New.

## P3

- **A29** Daniela's avatar is blue, Carlos's colour. Fits FW-071A.
- **A30** Spanish mixes "tú" and "vos" ("Revisa", "Elige"; "elegilo", "Volvé"). Done (2026-12-30): voseo everywhere.
- **A31** Resumen says "No se pudo cargar el pulso" and "Actualizar"; other screens say "Reintentar".
- **A32** The invalid-amount message in Saldos iniciales forbids thousands separators, which the field itself adds.
- **A33** No debt has several wordings: "Saldo en cero", "Al día", "Sin deuda entre ustedes". Fits FW-071B.
- **A34** Buttons under 44 px: Editar, Anular and month arrows (40), categories tabs (38), currency and kind (30).
- **A35** On a 360 px screen, amounts from 12.345.678,90 are cut in the form.
- **A36** All rows of "Por qué este saldo" have the same icon. Negative amounts are written two ways ("-$", "− $").
- **A37** The Facturas notice takes a third of Resumen, whose title is the month although the balances are today's.
- **A38** Movimientos forgets the month when you leave, and goes on into empty future months. Fits FW-100.
- **A39** The currency buttons have an English label ("currency") for screen readers.

## Mockups against the app

They differ. The app is the base for the FW-071A, FW-071B and FW-082 mockups, taking these from the current ones:

- Who paid as small chips, without the internal accounts, so more of the form fits on screen.
- "Anular" in a neutral colour in the list; red only when confirming.
- The opening row without amounts or accounts; the real category icons in "Por qué este saldo".
- The line above "Guardar" says what is being recorded ("Compartido y pagado con la cuenta común"), not only the debt.
- The currency sign inside the amount fields.

Better in the app: one way to write dollars (the mockups mix "USD 800" and "US$ 2.000"), larger targets, and no options that do
not exist ("Otra división", "Saldar deuda" and the receipt in the form). Neither solves A03, A05, A10 or A19.

## Tasks

Steps measured in the app; seconds are an estimate from the steps, not a test with a person.

- Common expense: 6 taps, 8 keys, 1 scroll, about 14 s (goal: under 20). To confirm on Carlos's phone.
- Rent income: 5 taps, 14 keys, 1 scroll, about 14 s. Dollar purchase: 5 taps, 9 keys, about 12 s.
- Carlos pays something of Daniela's: 8 taps, 12 keys, 1 scroll, about 18 s; one extra tap is only to undo A04.
- Settle the whole debt: 3 taps, about 8 s.
- "How much is mine?" is answered on the first screen. "Why?" is not answered anywhere (A10).

## What works

- The same totals for both siblings, each worded from their side; the debt adds up to the entries that make it.
- Amounts add their own thousands separators. A failed new entry keeps what was typed, and leaving it asks first.
- The bank check says that it changes nothing. The dollar purchase is the clearest form.
- Automatic accessibility tests: 45 passed, 3 skipped (Facturas). No sideways scrolling at 320 px. About 130 KB to download.
- The skill's automatic scans found no defect: their remarks were matters of taste (font, purple as Daniela's colour)
  or false alarms, plus two misalignments of 1 and 4 px.

## Not checked

A person using it, a screen reader, a real phone with its keyboard open, and pinch zoom.
