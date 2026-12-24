# ShopDesk owner guide

[Return to the project overview](../README.md)

## ShopDesk Phase 1 · Owner checklist

### After reopening ShopDesk

1. Open Backups and set a backup password if it says Not set. Choose Suggest one or enter at least 12 characters, write it down and keep it away from this PC. Leave Also protect the copies already in this backup folder ticked. Then choose Back up now and verify the new file with the backup password. Copies made before you set one need the sign-in password from their date. Check the count of drafts and held bills before any restore. Copy the verified file to a separate drive.
2. In Backups choose Check database. ShopDesk checks SQLite integrity, reconstructs the posted records in memory and compares sales headers, event headers and movement links. No real bills are posted by this check. It cannot validate vendor invoices, prove the accuracy of manually entered prices or verify tax compliance.
3. Open Customers or Suppliers, select the financial year and choose View. Check the prior closing against the actual ledger. Positive values are receivables and negative values are payables. Use prior closing replaces the current opening through a recorded revision. It does not add the same debt twice.
4. Review any opening difference after changing a prior-year bill. For accounts imported under separate IDs, the comparison requires a unique match on account type, name and GSTIN or ten-digit phone. Confirm the identity and reconcile archive-only dues manually. Previous sales turnover is never added as unpaid debt.
5. Check Gross profit and the dashboard. New sale lines keep the product purchase rate in effect when posted. This estimate also applies to backdated and negative-stock sales. It is not an actual purchase-lot valuation. Changing product rates later does not reprice the old sale. Returns reverse the saved cost. Older sales without recorded cost show an unavailable estimate. The dashboard covers ShopDesk activity. Reports that include archive-only sales may show unavailable profit.

### Starting a new financial year

1. Before 1 April, enter the actual opening dues, cash and bank for the current year and count the stock. Year opening can only carry what ShopDesk has recorded.
2. On or after 1 April, select the new year and open Year opening in Business Management. Check the stock, dues, cash and bank. Enter counted cash or the bank statement balance if it differs.
3. Batches below zero are carried as they are after you tick the shortage box. Correct them after a physical count.
4. Confirm once. ShopDesk makes a verified safety backup, then saves everything or nothing. There is no one-click undo.
5. For late March entries, select the old year and post them there. Then select the new year and choose Update opening. Only the difference is posted. A counted cash or bank amount stays as entered.
6. For goods sold last year and returned after 31 March, open Sales Return in the new year and choose the previous year's sales. The credit note, stock and balance change belong to the new year. Collect old dues from the customer ledger.
7. A supplier bill dated after 31 March can use a previous-year receipt. Goods can also be returned against a previous-year bill. Check the GST treatment with your accountant.

### Before official billing

A printable [day-by-day checklist](start-official-billing.md) covers the same steps.

1. In Backups, set a backup password and choose a USB drive under Copy outside this PC.
2. In Business, complete the address, GSTIN and licence numbers. Print a sample bill for your accountant.
3. In GST reports → HSN & rates, choose Save Excel and send the list to your accountant. Correct products in Item Master.
4. In Opening balances, enter customer and supplier dues and compare both totals with your old books. Enter opening cash and bank in Cash book → New voucher.
5. Count stock in Inventory → Physical count.
6. Cancel any bills that were only trials.
7. Stop the old system, then open Start official billing, tick each item, and enter your accountant's name or initials and the approval date. This cannot be switched back.

### Correcting a mistake

Open Cash book → Vouchers, choose the entry and select Reverse this voucher. Give a reason. ShopDesk posts an equal opposite entry and keeps the original. Then enter the correct voucher. For a collection or refund on a bill, open the bill and choose Reverse beside the entry. Reversals must fall in the same financial year.

If cash was already counted for the date, ShopDesk asks why you are adding the entry. After your accountant finishes a period, set Books locked up to in Safety & settings. Locking a whole financial year also stops stock changes in that year, and a locked purchase bill cannot get a new GST review.

### After an update

ShopDesk copies the database before the new version changes it. If the new version does not work for you, open Backups → Go back to an earlier version, then install the earlier version again. Entries made after the update are missing from that copy. The newer database is kept beside it. ShopDesk lists the last bill numbers you already used. From version 0.19.0 onward it continues after them once you confirm. Version 0.18.0 cannot, so write them down before using it.

### Recovery

After restoring an older copy, open Safety & settings and enter the last bill number you printed in each series. Sales wait until you do.

New encrypted backups include held bills and unfinished entry drafts. Restore replaces current drafts with the backup contents. Older backups have no drafts. A safety backup precedes replacement in an existing workspace. For a different PC, open the verified file in a fresh workspace and use its backup password to preview (the sign-in password for copies made before one was set). Local draft encryption must be available. A new owner password may be set for that fresh workspace.

A successful test restore does not establish that the live workspace or external drive is healthy. Keep a separate verified copy and test the recovery process on an isolated installation.

## ShopDesk Phase 2 · Sales and purchase entry

Install ShopDesk with its setup file, or reopen it using Open ShopDesk.cmd after a new build in the project folder. Use one or the other. Both open the same records.

Dates show as DD-MM-YYYY on screen and in Excel exports. Search boxes accept 24-12-2026, 24/12/2026 or 2026-12-24. Confirmation messages appear at the top right for a few seconds.

### Sales
A below-cost warning uses the known product purchase rate, excluding GST from both sides. Final line checks include allocated charges and discounts. Warnings stay visible with profit hidden, without showing the purchase rate. If the purchase cost is missing, no comparison is possible. You can still confirm a valid sale.

### Rate history
Select a customer or supplier and product. Select Previous ₹ beside the rate to see up to five rates with dates and references in the chosen year, through the bill date. Editing excludes the current bill. Cancelled ShopDesk sales are excluded.

### Duplicate detection
An exact supplier bill number for that supplier and financial year is blocked. Similar reference formatting prompts review. For posted ShopDesk sales and purchase bills, matching party, date, products, quantities and total trigger a warning. Batches are combined by product. Two walk-in sales can match. Check the indicated bill before confirming a separate transaction.

### Suggested retail prices
In Purchase bill, enter a quantity and buy rate. The editable target defaults to 10% gross margin. Suggestions divide the adjusted unit cost by one minus the target margin and round up to the next paise. For example, ₹90 at 10% suggests ₹100. Select Use ₹ to fill the selling rate and edit it if needed. Reapply after changing charges or the target. Leaving the selling rate blank preserves the product price. Posting follows the existing latest-bill rule.

## ShopDesk Phase 3 · Inventory

Open Inventory after restarting ShopDesk. The Stock management tab retains existing batches, movements, shortages and stock removal. The other tabs use the selected financial year. Historical years use 31 March as the analysis date. Stock balances include all posted movements in that year.

### Expiry alerts
Review expired stock and the next 30, 31–60 and 61–90 days. Only positive quantities appear. Blank dates are counted separately. A product expiring today is included in the first window.

### Dead stock
Choose 30, 60 or 90 days. The report lists positive balances without a recorded sale or receipt in that interval, including products without any recorded sale this year. It waits for enough days of history within the year. Manual stock increases and physical counts are not supplier receipts. Confirm seasons, missing history and physical stock before taking action. Estimated value uses the current buying rate.

### Reorder suggestions
Review the 30-day default or switch to 60 or 90 days. The target is the higher of the minimum and average daily net sales multiplied by coverage days. The lookback is 30 days or the available portion of the financial year. Matched original sales and returns are included. Confirm the archive is available. Cancelled ShopDesk sales are excluded. Usable quantities exclude expired, future-manufactured and flagged positive stock. Negative quantities reduce usable stock. Blank expiry dates are allowed. Order quantities round up to whole bags, packs and units. No purchase is created. Check pending orders and seasonal demand before ordering.

### Physical count
Enter a reference, then count the individual batches. A blank skips the batch. Zero removes the recorded quantity. Use up to three decimal places and 500 batches per submission. Resolve shortages and flagged balances first. Review count includes all entered batches, including those hidden by search filters. Confirm stock count records only differences as stock movements. If any recorded balance changed, no part of that submission posts. Unposted counts are temporary. Finish before leaving Inventory. A count changes inventory only and does not post payments or change invoice history.

Expiry, dead stock and reorder reports use the existing print, PDF and Excel tools. Physical counts have no print action.

## ShopDesk Phase 4 · Accounts and collections

Open Cash book from the dashboard. Select the financial year first. Each screen works locally and uses the selected year. Older archive-only invoices are excluded from current balances. Verify any opening dues before collecting.

### Village collections

Choose a review date, select a village or leave All villages selected, and optionally search by name, phone or code. The summary shows positive customer balances through the chosen date and payments on previous dues received that day. Customers without village information appear under Unassigned. Checkout payments are excluded from this collections column. Customers who finished paying that day can still appear. The village is taken from the current customer profile.

Choose Collect, enter an amount, select Cash, UPI, Card or Bank and add a reference if needed. Review the allocation before confirming. The app uses the unpaid opening balance first and then eligible invoices in date order. A backdated view can show more than is currently collectible because later payments are respected. Use Ledger to inspect details. A confirmed collection updates the existing ledger, invoice balances and cash or bank activity. Do not add a second receipt voucher for the same payment.

Choose Remind to prepare an editable WhatsApp draft with the balance and date. Check the current ledger, recipient and amount, especially for a historical date. Sending is manual. The Party ledger also offers a PDF export for sharing separately.

### Daily closing

Choose the date, enter quantities of each denomination, and enter remaining cash or coins once. Enter zero explicitly for an empty drawer. Review counted cash against expected cash and explain any difference. Confirm to save the count. Counts preserve earlier reviews and do not change ledger balances. A later entry on a counted date asks for a reason. Count again if the difference changes. Assign unclassified supplier payment methods under New voucher before closing.

### Bank reconciliation

Use the actual statement for the combined bank, UPI and card account. Check the opening bank amount first. Tick cleared receipts and payments through the selected date. UPI and card portions of checkout are separate. Filter to unmatched entries to find pending deposits or payments. Expected statement equals the book balance less the signed total of unmatched transactions. Enter a negative balance for an overdraft. Explain any difference and confirm the review. Book balances are unchanged.

Matches start from the most recent saved review through the selected date. Revisit later reviews if an older posting changes. Check unmatched amounts even if the net difference is zero. Record actual fees and missing transactions separately. There is no live bank connection, automatic fund transfer or automatic message sending.

## ShopDesk Phase 5 · Business reports

### Dashboard

Choose one month or the full financial year in Business performance. Open a card to see its report. The first card ranks ShopDesk products by net sales before GST. If there are no positive local sales it shows the largest positive original line amount. The village card shows the highest positive sales in a linked village. The comparison card shows monthly sales change or the strongest month for a full year. Cash is the cash book closing through the indicated date. Unassigned supplier payment methods can make it provisional.

Select a bar in Sales & purchases to open comparisons for that month. The dashboard profit visibility control still applies to the dashboard. Opening the reports displays cost and profit figures.

### Reports

- Product profitability groups by SKU. Search products or filter by category and rank by sales, profit or lowest profit. Sales and costs exclude GST. Each return reverses the saved sale cost, including cumulative rounding for partial returns. Original line amounts are separate. Do not add original line figures to tax-exclusive sales.
- Village sales assigns linked customers to their current village. Unlinked originals are unassigned. Walk-in ShopDesk bills appear separately. Sales and returns include GST and final rounding. Customer counts are distinct linked account IDs with sales. Share uses net sales for the whole selected period.
- Monthly comparison compares any two months from April to March. The trend table uses consecutive months. Change is unavailable for zero or negative bases. The current month is partial. Future months show only posted activity.
- Financial performance separates combined sales and purchases from ShopDesk collections, returns, costs and recorded expense vouchers. The after-expense estimate is gross profit less those recorded expenses. It is not audited net income or a tax filing. Gross margin uses sales before GST as its denominator.

Missing costs suppress affected profit estimates. Older imported bills contribute turnover without an inferred purchase cost. If the archive cannot be read, review the warning before relying on totals. Print, PDF and Excel use the usual output controls.

## ShopDesk Phase 6 · Sales invoice setup

Close and reopen ShopDesk with Open ShopDesk.cmd. Save your business name and GSTIN first. In Business → Invoice printing choose **Half A4 for retail, full A4 for wholesale**, A4, A5 or 80 mm receipt, English or తెలుగు, and a PNG or JPEG logo up to 1 MB. Save invoice preferences.

Settings are saved with your records and included in backups. Tick Print bank details to add them to invoices that still have a balance. Product names, addresses and customer names print as recorded. Windows needs a Telugu font such as Nirmala UI.

### Print a bill in one step

Choose **Save & Print** or press F10 when the bill is complete. ShopDesk saves it, sends it to the printer and opens the next bill with the cursor in the phone number.

- With one paper printer on the PC, ShopDesk uses it. With more than one, it asks once. Change it in Business → Invoice printing → Bill printer.
- If the bill is below cost, dated in the future or looks like a repeat, ShopDesk shows it first. Press F10 again to save and print.
- If the printer fails, the bill is already saved. Fix the printer and choose Print on the bill. Do not enter it again.
- To see each bill before it prints, choose **Show a preview first** as the bill printer.
- **Save Invoice** saves without printing and asks you to confirm.

The bill prints in the default language and paper from Invoice printing. For another language, paper or copy, open the bill from View Sales.

Open a ShopDesk sales invoice, select language and paper if needed, and press Ctrl+P to print, or choose Preview to check it first. Select matching paper in the printer driver. The receipt page is as long as the bill. Set the printer driver to roll paper or a custom length if it cuts early. Bills do not print a UPI payment code.

### Half-page retail bills

Retail bills (FR, PR, SR and OR) print on the upper half of an A4 sheet, with a cut line across the middle. Under **Other half of the sheet** you can leave the lower half empty, print on the lower half of a sheet you have already used, add the shop copy, or add another retail bill. In the printer window choose A4 and a scale of 100% or Actual size. Do not choose Fit to page, because it moves the cut line.

A bill that is too long for half a page prints on full A4 instead. ShopDesk tells you when this happens and never cuts a bill. Six items fit, also with discounts, freight, hamali, part payment and bank details, in English and Telugu. When a bill needs the room, ShopDesk sets it closer in steps, from 9 point type down to 7 point. Short bills keep the normal size.

### Shop contact numbers

Enter both shop mobile numbers under Business details. They print on every bill, copy, credit note and receipt. Reprints of older bills show the current numbers. A bill reminds you on screen if a number is missing.

### Discounts on a bill

A bill prints only what applies to it. The discount column, freight, hamali, other charges, round-off and due appear only when they have an amount. **Gross** appears only when a discount or charge changes it.

**Item** is the discount entered for that item. **Bill** is its share of the discount entered for the whole bill, divided by value after item discounts. Freight, hamali and other charges are shared the same way.

### Correcting an official bill

Official bills cannot be edited after they are saved. Open the bill from View Sales, cancel it or add a return, then make a new bill. Bills saved before official billing can still be edited until they have a payment, return or cancellation.

### Official fertilizer bills

These follow Form M of the Fertiliser (Control) Order, 1985. Each new official fertilizer bill needs a customer name with a village or address, and your licence number from Business. The bill prints the brand from the product's Manufacturer field and a line for the purchaser's signature. Ask your Agricultural Officer whether your licence needs anything more.

### Items with and without GST for a GSTIN holder

An official bill for a customer with a GSTIN cannot mix items with GST and items without GST. Make two bills. A customer without a GSTIN can have both on one bill.

### GST review

Open GST reports → GST verification and choose the year or month. Check the flagged references against the original records. The report checks standard GSTIN patterns and checksums, purchase review GSTINs, sales HSN length, supply treatment, duplicate sale references within the selected period and recalculated sale amounts. A flag can require manual review, including for unregistered suppliers. No HSN classification, rate certification, registration lookup or filing is performed. Use [GST Search Taxpayer](https://tutorial.gst.gov.in/userguide/taxpayersdashboard/Search_Taxpayer.htm) for registration checks.

These features apply to ShopDesk sales invoices. Imported archive copies and supplier documents keep their existing print formats.

### Checks

Version 0.20.7 passed 173 automated tests, the screen workflow and the desktop runs. An earlier Electron run used an isolated workspace and verified logo upload, GST flags, preview, Excel and PDF export. Each single-item PDF had one page. No physical printer or live payment was tested.
