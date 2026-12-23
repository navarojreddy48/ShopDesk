# Year opening: carrying FY 2026–27 into FY 2027–28

Status: **all three stages built and tested on synthetic data on 23 December 2026.** Carry-forward was also rehearsed on a temporary copy of the original import. The credit-note treatment across 31 March still needs the accountant’s approval. The text below is the approved design, so "today" means before the build.

## The idea in short

On or after 1 April 2027 you open a **Start new year** screen. It shows what will move forward, you check it, and you confirm once. Products, customers, suppliers, batches, stock, dues, cash and bank then appear in the new year.

March does not have to be final first. You can keep entering late March bills. ShopDesk shows what changed and posts only the difference when you choose **Update opening**.

## What happens today

These were checked in the code and on synthetic data:

| Item | In FY 2027 today |
|---|---|
| Imported products, customers and suppliers | Not shown |
| Products and parties added inside ShopDesk | Shown |
| Stock | Zero for every batch, so normal sales are refused |
| Customer and supplier dues | Shown for comparison, then entered one account at a time |
| Imported party's opening balance | Refused: "Account unavailable" |
| Cash and bank opening | Must be typed in |
| Bill numbers | Restart correctly at `FR/1` |
| Return in April of a March sale | Refused in both years |
| Supplier bill in April for goods received in March | Refused in the new year |

## What the design must allow for

- **Shortages.** Imported stock can include batches below zero and `[UNALLOCATED]` differences, so the design cannot assume clean stock.
- **Dues from the old software are not in ShopDesk.** Unless the current year's openings are entered, only dues created in ShopDesk can carry forward.

## The screen

```
Start FY 2027–28                              Closing taken on 31 March 2027

 1 Check first
   ! 2 held bills in FY 2026–27                                   Open
   ! 1 supplier payment has no cash or bank method                Open
   ! No cash opening was entered for FY 2026–27                   Open

 2 Review                       Carry    Needs attention
   Products and parties           120    0
   Stock batches                   40    3 below zero             View
   Customer dues            ₹x,xx,xxx    3 differ from an entry   View
   Supplier dues            ₹x,xx,xxx    0                        View
   Cash                       ₹xx,xxx    Counted amount [      ]
   Bank                       ₹xx,xxx    Statement amount [      ]

 3 [ ] I have checked these balances
                                   Cancel      Start FY 2027–28
```

The figures above only illustrate the layout.

## Rules

| Record | Rule |
|---|---|
| Products, parties | The same record continues, with the same code, price, GST, HSN and encrypted Aadhaar. No duplicates. Records from 2017–2025 stay in their own years |
| Batches | The same batch continues with its expiry date |
| Stock | Each batch's 31 March balance becomes its 1 April opening. Zero balances are skipped |
| Shortages | Carried as shortages and listed for review, never silently cleared |
| Customer and supplier dues | One opening per account, recorded as a revision. An opening you already typed is kept unless you tick it for replacement |
| Cash and bank | The closing is suggested. You can enter the counted or statement amount, and any difference is recorded |
| Bill numbers | No change: each series restarts at 1 |
| Held bills | Stay in FY 2026–27 |
| FY 2026–27 records | Never edited by the year opening |

## Late March entries

ShopDesk remembers what it carried. If March changes later, it compares the new March closing with the carried amount, not with today's stock. April sales are therefore not disturbed.

Example: 100 bags are carried and 10 are sold in April. A late March bill then sells 5 more. **Update opening** posts −5, leaving 85.

If a correction would push a batch below zero, it is listed and needs a separate tick. FY 2026–27 is not locked, but saving there after the year opening shows a reminder.

## Safety

- A verified safety backup is made first. If that fails, nothing is posted.
- Everything is saved in one transaction: all of it or none.
- Confirming twice cannot carry twice.
- If any balance changes between review and confirmation, ShopDesk asks for a new review.
- You can preview at any time, but posting starts on 1 April.
- Before confirming, stock totals and party totals must equal the March closing.
- There is no one-click undo. Mistakes are corrected with **Update opening** or a recorded adjustment. The safety backup is only a clean return point before April entries begin.

## Build stages

**Stage 1: year opening.** The screen, all rules above, late-March updates, backup and restore support.

**Stage 2: age of dues.** Without this, every old due looks new on 1 April, and estimated interest restarts. ShopDesk would keep the original bill dates behind each opening so ageing and interest stay correct.

**Stage 3: transactions that cross 31 March.** Allows an April return of a March sale, an April supplier bill for March goods, and an April return to a supplier. These would be dated in April and would affect April stock and accounts. Your accountant should confirm the credit-note treatment before this is used.

## Decisions

| # | Question | Recommendation | Alternative |
|---|---|---|---|
| 1 | What should happen to stock below zero? | Carry it exactly and resolve it after a physical count | Start those batches at zero, which hides the difference |
| 2 | How should dues carry? | One balance per account, with original bill dates kept for ageing | Carry every unpaid bill separately, which changes collections and is riskier |
| 3 | Do you accept returns or late supplier bills across March? | Build stage 3 before April | Skip stage 3 and handle them outside ShopDesk |

## Before 1 April

1. Enter FY 2026–27 openings for customers, suppliers, cash and bank from your actual books.
2. Physically count stock, starting with the negative balances.
3. Clear held bills and assign a method to each supplier payment.

## Technical design

- **Masters:** add an optional `through` year beside `period` in `master_details`. A record is available when `period <= active <= (through ?? period)`. This avoids copying IDs, which would break unique SKUs, barcodes, batch links and encrypted Aadhaar values. The exact-year checks to replace are in `desktop/store.ts` (view), `desktop/inventory.ts` (count), `desktop/purchases.ts` (unbatched stock), `desktop/sales.ts` (duplicate phone), `desktop/parties.ts` (opening) and `src/previousRates.tsx`.
- **Archive links:** `shared/performance.ts`, `shared/stockReview.ts`, `desktop/hsn.ts` and `desktop/reconcile.ts` keep the exact year. `desk:originals` must return an empty list after FY 2026, because the archive has no FY 2027 folder and reading it fails.
- **Carry record:** one additive, append-only table, `year_carry(period, revision, request, created, snapshot)`. The snapshot holds the source closing, movement IDs, party revisions, cash requests and accepted shortages. `user_version` stays 11.
- **Posting:** a new module, `desktop/yearOpening.ts`, builds the plan and posts it. The screen sends back a fingerprint of the reviewed plan. It reuses `priorClosing`, `writeStock`, `writeBook` and `postCash`.
- **Stock entries:** `Opening` when the batch has no FY 2027 movement, otherwise `Increase` or `Decrease`. Negative balances use an approved `Decrease`. Restore currently accepts a negative first entry only from the original import or an approved sale, so `importStock` must also accept movements listed in a carry record.
- **Backup:** the carry record is an optional snapshot field. Existing backups remain readable. Older ShopDesk builds cannot open backups made after a year opening.

## Tests required

1. Imported and native products and parties carry once, and 2017–2025 records do not.
2. Positive, zero, negative, unallocated and expired batches.
3. A repeated confirmation, a stale review and a failed safety backup.
4. Late March sale, purchase, return and payment after April activity.
5. An opening typed by hand before and after the carry.
6. Restore and "Check database" after a carry and after an update.
7. Totals match for stock, dues, cash and bank.
8. A second rollover into FY 2028.
9. Selling on 1 April through the real Electron screens.
10. A rehearsal on a copy of the real data, reviewed by you.
