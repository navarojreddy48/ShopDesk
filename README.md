# ShopDesk

ShopDesk is a Windows desktop billing application for agricultural retailers and wholesalers. A single owner can manage fertilizer, seed, pesticide and other product sales, receive purchases, track stock by batch, collect dues and review performance by financial year. Records are stored locally in SQLite.

**Version 0.19.2.** Every document is marked as a test copy until the owner completes **Start official billing**, which records the accountant's approval. See the [release notes](docs/release-notes-0.19.0.md). GST checks run offline and do not establish registration, certify tax treatment or submit returns.

[Quick start](#quick-start) · [Feature guide](#feature-guide) · [Keyboard shortcuts](#keyboard-shortcuts) · [Owner guide](docs/owner-guide.md) · [Backup and recovery](#backup-and-recovery)

## Install on a shop PC

1. Close ShopDesk if it is open, then run `ShopDesk-Setup-<version>.exe`. It installs for the current Windows user and needs no administrator password.
2. The installer is not code-signed. Windows can show **Windows protected your PC**. Continue only with a file you built or received directly, through **More info → Run anyway**.
3. Open ShopDesk from the desktop or Start menu. It uses the existing records in `%APPDATA%\shopdesk`.

To update, run the newer installer over the installed version. ShopDesk keeps a verified copy of the database before each version change, and refuses to change the database format without one. To go back, open **Backups → Go back to an earlier version**, then run the earlier installer. Entries made after the update are not in that copy, so ShopDesk asks for the last printed bill numbers before the next bill.

To sign the installer, set `CSC_LINK` to a code-signing certificate file and `CSC_KEY_PASSWORD` to its password before `npm run dist`. Never store either in the project. Uninstalling removes the program and keeps the records.

To build the installer, run `npm ci` and `npm run dist`. The file is written to `release`, which Git ignores, and the packaged app is tested on a temporary workspace. Shop data is never added to it. An installed copy reads the optional product-to-HSN file from `%APPDATA%\shopdesk\hsn-catalogue.json`.

## Quick start

Use Windows x64 with Git, Node.js 22.15 and npm 11 or compatible versions. In PowerShell, run the following from the directory where you want to keep the project.

```powershell
git clone https://github.com/navarojreddy48/ShopDesk.git
cd ShopDesk
npm ci
npm start
```

The first installation needs internet access. `npm start` builds and launches the desktop app. After a successful build, double-click **Open ShopDesk.cmd** to launch it again. Run `npm ci` and `npm run build` after pulling dependency and source changes.

1. Create the owner account or use **Recover from backup** on an empty installation. There is no default password.
2. Select the April–March financial year. Open **Business** to set the shop identity, GSTIN, contact details, licences, bank information and invoice preferences.
3. Create a supplier and product. Post a sample purchase bill and check the quantity in **Inventory**.
4. Sell part of that stock, review the invoice and open its print preview. Check the stock movement, customer balance and cash book.
5. Open **Backups**, create a snapshot and verify it before relying on it.

## Feature guide

### Workspace, business and master records

- Use **Year opening** from 1 April to carry products, parties, stock, dues, cash and bank into the selected year. Later March changes are posted with **Update opening**.
- Switch financial years, use dashboard shortcuts and search modules with **Ctrl+K**. The app has one owner, manual sign-out and an optional startup password with a four-character minimum. The screen locks after 10 minutes without use, and when Windows locks or sleeps. An unfinished bill stays open behind the lock. Change the time in **Safety & settings**.
- Lock the books up to a date after your accountant finishes a period. Entries on a day whose cash was already counted ask for a reason.
- Enter all customer and supplier dues in one table under **Opening balances** and compare the totals before saving.
- Edit business details separately from the account, item, place, broker, technical and party-name directories. Maintain product codes, units, HSN, GST rates, purchase costs, retail and wholesale prices.
- Manage customer and supplier contacts, villages, opening balances and ledger revisions. Search by name, code, village or phone. Phone numbers are optional. A matching phone can fill customer details, and confirming a sale can create a new customer. Only the last four Aadhaar digits can be recorded. Full numbers saved by earlier versions can be erased in **Safety & settings**.

### Sales and purchases

| Task | What ShopDesk supports |
| --- | --- |
| Enter a sale | Point of sale, retail and wholesale entry, walk-ins, inline customer and product search, editable villages, and bill series such as FR, SR and PR. |
| Receive stock | Post a purchase bill directly to update stock, or receive goods first and match a supplier bill later. Add missing products and batches during entry. |
| Choose stock | Select product and batch separately. See on-hand quantity, manufacturing date and expiry. Missing batch details print blank. Automatic allocation uses the oldest eligible stock first. |
| Price a bill | Fetch product rates and GST, edit rates, update product prices on posting and set a selling rate during purchase. Review up to five previous party-specific rates, below-cost warnings, optional profit and margin, and suggested retail prices. |
| Calculate totals | GST-inclusive entry, local CGST and SGST or interstate IGST, discounts, hamali, freight, other charges and default nearest-rupee rounding. Eligible charges are distributed across lines by value. |
| Settle payment | Start with cash or combine cash, UPI, card and credit. See previous outstanding balances, collect earlier dues during a sale and carry unpaid amounts to the relevant party ledger. |
| Pause and resume | Automatic draft recovery, multiple held bills and resume controls for sales and purchases. |
| Review or correct | Duplicate checks, date and party filters, invoice lookup by number, eligible edits, returns, cancellations, collections and refunds. Linked activity can restrict edits. |

For example, type `FR/101` in **Invoice No** and press Enter to open a retail bill in the active year. Older `SV/FR/101` references are also recognized. For purchases, enter a supplier invoice or delivery challan number and choose **Open previous entry**.

### Inventory

- Review batch movements, opening quantities, stock removals, minimum levels and low-stock alerts. Allow a sale before receipt when needed, then review and match the shortage to incoming stock.
- Expired batches cannot be sold, even on a bill with an earlier date.
- Check expired batches and the next 30, 31–60 and 61–90 days. Missing dates are counted separately.
- Review dead stock over 30, 60 or 90 days and suggested reorder quantities based on demand, coverage and usable stock. Suggestions require review before ordering.
- Count stock by batch and confirm differences as inventory movements. Blank counts skip a batch and zero clears the recorded quantity.

### Accounts and collections

- Compare prior closing balances with current openings, record revisions, review customer and supplier ledgers, and track outstanding amounts by age and village.
- Allocate collections to outstanding openings and eligible bills. Prepare editable WhatsApp reminders for manual sending and export party ledgers to PDF.
- Correct a wrong voucher, collection or refund with **Reverse**. It posts a linked, equal opposite entry with a reason, and both stay in the books.
- Maintain cash and bank openings, expenses, deposits, withdrawals, receipts, payments and supplier payment methods. Review daily cash by denomination and explain differences.
- Reconcile bank, UPI and card activity against a statement. Closing and reconciliation reviews preserve the underlying transactions.

### Dashboard and reports

The dashboard shows sales, purchases, collections, receivables, payables, held bills, stock alerts and recent activity. Profit visibility can be toggled. Select a month or financial year to explore performance.

| Report | How to interpret it |
| --- | --- |
| Product profitability | Rank products by sales, gross profit or margin. Historical estimates use the cost saved at sale. Missing costs can make profit unavailable. |
| Village sales | Compare net sales, returns, customers and share by current customer village. Walk-ins and unassigned records are shown separately. |
| Monthly comparisons | Compare two months or review consecutive trends. Current-month figures can be partial. |
| Financial performance | Compare turnover, purchases, collections, gross profit and recorded expenses. The result is an estimate based on available records. |
| Operational reports | Review transaction registers, expenses, stock, party balances, returns and payment history. Supported views offer printing, PDF and Excel export. |

### GST and invoice printing

**GST reports** includes sales and purchase registers, HSN summaries, credits and cancellations, reconciliation and manual comparison with GSTR-2B figures. **GST verification** flags standard GSTIN format and checksum issues, missing or unusual HSN lengths, supply mismatches, duplicate sale references and differences in recalculated amounts. Check registration separately on the [GST portal](https://tutorial.gst.gov.in/userguide/taxpayersdashboard/Search_Taxpayer.htm).

Under **Business → Invoice printing**, upload a PNG or JPEG logo, choose English or తెలుగు and set A4, A5 or 80 mm thermal paper. Sales invoices support a custom footer, print preview, PDF and Excel export. Telugu changes labels while preserving names as entered.

An optional UPI ID enables a payment QR for the remaining invoice balance. Verify the recipient before sharing and reprint after a balance change. Payments require manual confirmation. The QR does not post a collection. Paper, language, logo, UPI and bank-detail settings are saved with the records and included in backups.

Invoices show their title (Tax Invoice or Bill of Supply), state code, licence number, amount in words, an HSN tax summary on A4 and A5, and original, duplicate or triplicate copies. After official billing starts, a GST bill cannot be saved with a missing HSN or rate. **GST reports → HSN & rates** lists products for the accountant to check. ShopDesk never changes a rate.

### Legacy records

Inspect extracted DBF folders, preview migration by financial year and search original documents. The project includes product and batch reconciliation, a product-to-HSN lookup from a local file and business profile import tools. Imported bill corrections use separate local copies and preserve the original archive, stock and balances. Reconcile opening dues separately before collecting. Archive-only turnover does not establish unpaid debt.

## Keyboard shortcuts

| Key | Action where available |
| --- | --- |
| F2 / F3 / F4 | Product, customer or supplier, and batch respectively |
| F5 | Start a fresh entry after confirmation |
| F6 / F7 | Previous or next bill |
| F8 | Sales payment or purchase amount and note |
| F9 | Review, then confirm on the review screen |
| F10 | Review and print, then confirm and print |
| Esc | Return from review to editing |
| Ctrl+P | Open print preview on a supported document |

## Backup and recovery

The active database is normally `%APPDATA%\shopdesk\workspace.sqlite`. The SQLite file itself is unencrypted. Protect the Windows account and keep the database and its related files together.

- Set a **backup password** in Backups. It needs at least 12 characters and is separate from the sign-in password, which can stay short. ShopDesk keeps the derived key under Windows encryption, so hourly copies need no prompt. Until it is set, copies open with the sign-in password.
- Write the backup password down and keep it away from the PC. It cannot be recovered. Setting it can also protect the copies already in the backup folder. Copies on other drives keep their old password, so replace or destroy them.
- Create and verify encrypted `.shopdesk` snapshots and keep a separate copy off the computer.
- Choose a USB drive or other folder under **Copy outside this PC**. ShopDesk copies the newest encrypted backup there once a day while it is open, checks it and warns when a day is missed or the folder is on the same disk.
- After restoring an older copy, confirm the last printed bill numbers in **Safety & settings**. Billing waits until this is done, so no number is issued twice.
- Versions before 0.18.0 cannot open copies made with a backup password. Later versions open both kinds. Version 0.18.0 cannot open the 0.19.0 database, so use **Go back to an earlier version** first.
- The backup password does not protect the live database. Bank account numbers, and any full Aadhaar numbers kept from earlier versions, are encrypted with a Windows key. Turn on BitLocker or Windows device encryption for everything else. ShopDesk warns when it is off.
- Snapshots are compressed. Versions built before this change cannot open new snapshots, while this version opens both formats.
- Hourly copies are kept in full for two days, then one per day for 90 days and one per month after that. Manual and safety copies are never removed automatically.
- A draft saved under a different Windows profile cannot be decrypted. Backups skip it, and recovery history shows how many were skipped. Posted records are always included.
- If ShopDesk cannot open the workspace, close it and copy the whole `%APPDATA%\shopdesk` folder to another drive first. Then move `workspace.sqlite`, `workspace.sqlite-wal` and `workspace.sqlite-shm` out of that folder, start ShopDesk, and choose **Recover from backup**.
- Backups that contain a year opening cannot be restored by versions built before Year opening was added.
- Unexpected failures are recorded in `%APPDATA%\shopdesk\errors.log` with the operation and code location, without form values.
- Use **Check database** to review SQLite integrity, transaction reconstruction and movement links. Check the draft and held-bill counts before restoring.
- Verify the shop, period and snapshot contents before replacement. Test recovery on an isolated installation. Keep legacy source files separately.
- GitHub stores source code. Local databases, the shop product catalogue, raw legacy folders, exports, backups and installed dependencies are excluded from this checkout.

See the [owner guide for Phases 1–6](docs/owner-guide.md) for recovery steps, pricing examples, stock calculations, reconciliation, reports and printing. [Earlier walkthroughs](docs/earlier-walkthroughs.md) preserve historical acceptance scenarios.

## Development and testing

ShopDesk uses Electron, React, TypeScript, Rsbuild and SQLite. [desktop](desktop) contains database and desktop services, [shared](shared) contains business calculations and validation, [src](src) contains the interface and [tests](tests) contains regression and desktop workflows.

```powershell
npm run build
npm test
npm run smoke
npm run dist
```

For a focused Electron print and GST check, run the following after building.

```powershell
$env:SHOP_PRINT_TEST = '1'
npm run smoke
Remove-Item Env:SHOP_PRINT_TEST
```

`npm test` runs 165 automated cases and a React workflow. `npm run smoke` drives the real desktop app through sales, purchases, year opening, locking, off-PC copies, official invoices, PDF sizes and going back after an update. `npm run dist` builds the installer and tests the packaged app. Physical printer output, live UPI settlement and a clean PC remain unverified.
