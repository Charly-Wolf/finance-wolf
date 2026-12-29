# Excel history mapping (FW-006)

Archived on 2026-12-29: the import will not be applied (`docs/design.md` D22). Kept as reference.

Source: the family spreadsheet (8 tabs). It is private and stays outside git. This page has no names, numbers or credentials.

## Decisions (from the owner)

- The IOU balance in the sheet is **not up to date**; undocumented transactions will be entered manually in the app later. The final sheet balance is therefore a sanity check, not an import target.
- The old IOU tab ("VIEJO") is settled (believed). The old tab adds no opening balance of its own; the app's opening entry (FW-059) holds real balances and IOU at its cutoff date, and the import works around it (`technical-plan.md` §4).
- Import **row by row**, including the 2023–2024 history.
- Sierra utilities follow **rotation**: the month's owner owes 100% of the bill. Rotation is data, not code, because it may change.

## Tab mapping

| Tab                               | Meaning                                         | Target                                                    |
| --------------------------------- | ----------------------------------------------- | --------------------------------------------------------- |
| Sierra (rows from Jan 2023)       | Obligation list, one row per bill and period    | Obligation instance + payment + allocation                |
| Sierra header block               | Biller portals, partida, supply no., logins     | Biller/property metadata. **Never import logins or DNI**  |
| Sierra side summaries             | Formula totals                                  | Ignore (derived)                                          |
| Saldo Daniela (from May 2025)     | Current IOU ledger                              | Layer B allocation entries; balance column is derived     |
| Saldo con Daniela VIEJO           | Old IOU ledger, 2023–2024, scratch columns      | Import rows; "Saldo a favor..." lines are derived, skip   |
| Saldo con Daniela 11-4-23, 10-3-23 | One-off settlement worksheets                  | Import the paid items; skip calculations                  |
| Deudas ABL Sierra                 | 2019–2020 arrears, principal + interest, paid 16/03/23 | Paid obligations with a principal/interest breakdown |
| Carlos (Oct–Dec 2024)             | Monthly checklist: Monotributo, Ezeiza municipal, Ezeiza ARBA | Same obligation table                      |
| Ingresos en común, USD block      | USD purchases with shared funds                 | USD ledger postings; ARS block is empty                   |

## Column mapping (Sierra)

| Excel column     | Field                                                                 |
| ---------------- | --------------------------------------------------------------------- |
| Concepto         | biller + property (A-Sanitario, B-ABL, C-Luz, D-Arba; Ezeiza ...; Alemania ...) |
| Mes              | period `YYYY-MM`, annual items `YYYY`; free text must be normalised   |
| Vencimiento      | due date, `America/Argentina/Buenos_Aires`                            |
| A quien le toca  | responsible owner (rotation)                                          |
| Quién pagó       | payer; payer != responsible creates an IOU                            |
| Monto            | integer minor units + currency (EUR for Alemania items, else ARS)     |
| Medio de pago    | payment method (Provincianet, Pagar Link, Pago mis cuentas, N26, Galicia, Mercado Pago) |
| Fecha Pago       | paid date                                                             |
| Comentario       | note; keep verbatim                                                   |

## Sierra spellings (FW-031A1)

- Sierra concepts are written `A-Sierra Sanitario`, `B-Sierra ABL`, `C-Sierra Luz` (electricity, the cooperative) and `D-Sierra Arba`.
- "Charly" is Carlos, also as "Charly - Ezeiza" or "Charly - Alemania". "Charly y Daniela" is not guessed.
- A `Mes` with a month but no year stays unresolved.

## IOU tab layouts (FW-031B1)

- **Saldo Daniela:** header `Fecha`, `Concepto`, an unnamed column (empty), `Pagos (...)`, `Saldo`.
  The amount is already the share that changes the debt: negative when Carlos paid. Side columns
  after `Saldo` are scratch and are ignored.
- **Saldo con Daniela VIEJO:** no header; date, concept, amount, note. The sign of an amount does not
  say who paid: the next "Saldo a favor..." formula adds or subtracts it, and that running balance
  is positive in Daniela's favour. A line like `=C2/2` books a share; row 2 is its total.
- Many amounts are formulas over Sierra rows; the events keep those row numbers for the matching.
- A share with a fraction of a centavo is rounded and flagged `ROUNDED`.
- The sheet is not up to date; what it holds is mostly right.

## Settlement worksheets and arrears (FW-031B2)

- Paid items become events; totals, halves and differences are calculations and are skipped.
- **11-4-23:** concept, amount, notes. A repair Daniela paid is halved by its "Mitad" line; taxes Carlos paid for her count whole (formulas over Sierra rows). The difference carries a note saying it was settled.
- **10-3-23:** header `Concepto`, `Yo`, `Daniela`, `Deuda`. Carlos's payments are shared as the "Deuda Dani" formula says, the `Deuda` column is her debt, what she paid counts whole against it. A difference noted "Transferido" is its own event.
- A date inside a note is read only when complete (day first). The tab name is not a date.
- **Deudas ABL Sierra:** concept, due date, principal, interest, subtotal. The total that adds a row says who paid it and when. No allocation rule, so no IOU change; only ABL has an expense account (Tasa de Salud is unplaced).
- The report compares each written difference and the arrears total with the events.

## Carlos tab and dollar block (FW-031B3)

- **Carlos:** a row of month dates over `$` / `Pagado` pairs; concepts in column A (Monotributo,
  Municipal Ezeiza, Arba Ezeiza). No payer column, so no event is `ready`. They book to
  `C:Tax:Monotributo`, `C:Ezeiza:Municipal` and `C:ARBA`.
- **Ingresos en común:** the block titled `USD Carlos` (`Fecha`, `Concepto`, `Suma`, `Resta`, `Saldo`,
  a note in the column after). It has no pesos and no rate, so no purchase can be booked yet.
- Open: who paid the Carlos bills; whether the dollars are Carlos's alone (the block title) or
  bought with shared funds (the table above); where the pesos are recorded.

## Allocation rules found

- Rotation (Sierra water, ABL, electricity): 100% to the month's owner.
- Split (Sierra ARBA, shared repairs, gifts): hand-calculated shares in the sheet (for example `=39400/3`). The sheet stores the share, not the total, and the share is not always a half. The import needs the original total and the ratio per row.
- Settlement and loan rows (for example a "saldo deuda" payment) are transfers between owners, not expenses.

## Data-quality issues to resolve during import

- "Mes" mixes formats ("Enero 23", "Anual 23", numeric year, "2022-").
- Wrong due dates (for example a Sept 2023 bill due in June).
- 25 Sierra rows without amount, 41 without paid date; future placeholder rows. Import as open obligations only if the period is still relevant.
- One amount stored as text.
- Open to-do notes ("FALTA COMPROBANTE", "AGREGAR pago Daniela", "CHEQUEAR"): import as a flag on the obligation.
- Some rows without a date (IOU tab), and out-of-order dates.
- Ezeiza obligations are blank placeholders in Sierra after Apr 2023; 2024 data lives only in the Carlos tab.
- The Sierra header block contains a plaintext biller password and a family DNI. Rotate the password and keep both out of the app and out of git.

## Open items for the technical plan (FW-009)

- Obligation + allocation schema must store: total amount, per-owner share (or ratio), responsible, payer, and a settlement/loan type.
- A one-off import script under `scripts/` reading the xlsx, with a dry-run report (counts, skipped rows, flagged rows).
- Unmatched ambiguous rows go to a review list, never silently guessed.
