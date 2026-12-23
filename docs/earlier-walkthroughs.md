# Earlier ShopDesk walkthroughs

> Historical reference for module tests and migration examples. Screen names, restrictions, backup formats and test counts reflect earlier builds. Start with the [current README](../README.md) and [owner guide](owner-guide.md).

## Customer lookup in Sales Entry

Type a name, village or code directly into Customer name and select a match with a click or the arrow keys and Enter. Existing customers can be selected without a phone number. For a new customer, a name is enough. If results match another person, choose Create separate customer. For automatic phone lookup, enter a 10-digit phone number with or without +91. Select the matching person if a family shares a number. For a new customer enter the name and optionally village and 12-digit Aadhaar. Confirm sale saves the customer and invoice together. Clear customer keeps a fully paid walk-in anonymous. A supplier-only contact needs a combined account type before use in sales.

Aadhaar is optional. The full value is encrypted with the workspace password and excluded from invoice records. Show Aadhaar displays it in the signed-in session. Sign out when leaving the computer. Use sample details during testing. Old records with only a suffix require manual entry to complete. The app checks the number format, without verifying identity.

## Editing business details

In Business, edit your name, address and PIN, GSTIN, contact numbers, licences and bank details. Save business details applies changes across financial years. Reset changes discards unsaved edits. Leave the account field blank to preserve the existing number. Enter a full replacement to save it encrypted or select Remove saved account to clear it. Prior invoices keep their original details.

## Business setup

The legacy import reads the selected year’s SETUP business fields from the encrypted archive. ShopDesk uses one business profile across years. The office phone, address including PIN, shop name and GSTIN are used as current details. The Business screen also shows the alternate phone, licences, bank, branch, IFSC and final four account digits. Review the original spelling and details before issuing any documents. Existing invoices keep their original snapshots.

## Working data in 0.17.0

Sign in with the existing owner account. Select FY 2026–2027 for the latest year. The dashboard shows net sales for the selected year above the calendar-month figures. A later month without postings will show zero. Dashboard and reports include historical invoice totals. Goods receipts carry quantities, and do not establish purchase value. Outstanding, cash book, GST and payment summaries only reflect ShopDesk postings. Historical profit is unavailable.

Sales Entry and Purchase Entry use full-width forms. Cash is the default for sales. Type in Item to match names, SKUs, barcodes or batches. F2 focuses this field. Select the product and then choose its batch. A single available batch is selected automatically. Save Invoice opens a review and Confirm sale posts the transaction. Save changes before choosing Back to return to the dashboard. In sales, choose a category, payment mode and customer. Find items by product, SKU or batch. Select a batch and check its rate, unit and tax before adding it. Only positive product and batch balances are available to sell. Expiry and manufacture date checks apply on posting. In purchases, select the supplier and record a goods receipt before entering a bill against it. Payment entries record money already paid.

The import preserved distinct records. Older codes include a year suffix to keep records unique. Farmer accounts have generated codes. Blank names and batch numbers have row labels. ITEMRATE supplies the initial selling rate, absent purchase rates default to zero, and unmapped units use unit. Review rates and units before use. Financial openings were not inferred.

Signed year-end stock is used as a starting balance for new activity. Product differences appear as [UNALLOCATED] and cannot be sold. Rows with invalid dates are marked [CHECK] and excluded from sale. Unlinked batch rows remain in the archive only. Original documents are searchable in Invoices and View Purchases. They remain read-only and are not posted a second time. Keep legacy.sqlite and its encrypted backup with the workspace. New ShopDesk entries remain in test mode.

## Module 15 · Original records

Save your work, close the older ShopDesk window and reopen Open ShopDesk.cmd. Sign in with the same owner and choose a working year. Open Legacy records from the dashboard or sidebar. Its source year selector is independent of the billing year. It includes all ten original years and the three empty top-level DBF tables.

Select a table and search by original row number, name, reference, code or batch. Use View row to inspect additional columns. Active is the default. Deleted and All show preserved deletion markers. Date strings and quantities follow the legacy format. Some older text may require a different code page. The raw source bytes are unchanged.

The import stores the original DBF tables in an encrypted SQLite archive. All rows are retained, including those marked deleted. The viewer hides the system rows in SETUP, TRST and FOXUSER and suppresses selected sensitive fields. It does not merge, correct, renumber, or repost original transactions. The separate viewer remains available alongside the working import described above. Index files and programs remain in the original folder.

The active archive is legacy.sqlite beside workspace.sqlite in the Windows ShopDesk application data folder. An identical encrypted copy is in the project under legacy-data. Both are bound to this Windows user and workspace. Regular ShopDesk snapshots cover live work separately. Keep the original ZIP and DBFs for recovery or moving to another PC. Do not distribute either database. The downloadable source archive excludes customer data, database files and keys.

## Module 14 walkthrough

Open Migration preview under Backup & Restore. Choose Preview year folder and select one extracted LGF folder. The source financial year comes from SETUP. A different active ShopDesk year produces a warning. This separate read-only preview leaves the Business scan, saved data and original files unchanged. Leaving the screen discards the preview.

Search by DBF row number, code, name or batch. Filter by issue and use Next page for more than 40 records. Use the stock checks section to see table hashes, active rows and deleted markers. Names and localities are private. Only masked phone suffixes are displayed. No Aadhaar, PAN, bank or password fields are mapped.

- MASTER uses TYPE for suppliers and customers. Other ledger types are excluded. PARTY names are provisional farmer candidates. Generated codes depend on physical row number and year. Never merge on a shared phone or name alone.
- ITEM maps SKU, description, pack, group, stock unit and technical code. Codes F, P, S, COTT and MAZE map to fertilizer, pesticide or seed. Check packing and sale units before converting any quantities. Prices, HSN and tax rates need separate verification.
- BATCH uses SKU plus batch number and dated fields MFGDATE1 and EXPDATE1. Blank opening quantities count as zero only in the arithmetic check. Stock uses exact thousandths. SALES2 adds DR and SR, subtracts SV and RP, and includes OP only for batches. PV and unknown types are excluded. Negative balances, missing links and conflicting batch rows require review.
- The two CSV summaries compare each folder independently against an empty destination. ShopDesk also checks your current directory and catalogue. Flags overlap and years repeat records. The summaries contain no individual names. A row without flags has passed only these checks.

The preview flags negative balances, repeated batch keys and product totals that differ from batch totals. Check physical stock and source documents before any future opening entries. The preview itself does not write records. See Module 15 to browse imported data.

## Module 13 walkthrough

Back up the closed workspace before the first launch. The upgrade adds master records in schema 11. Save a new encrypted snapshot after upgrading. The original legacy files remain separate.

Open an individual master from the dashboard. Account and Item open directly in the editor. Place, Broker, Technical and Party Name show the entry form alongside the list. Save changes before selecting Back.

1. Create place and broker codes. In Technical Master enter a technical name and optional HSN. Codes are permanent. Archive a code to exclude it from new links. Existing links remain available. Renaming a record does not overwrite values already copied to contacts or items.
2. Account Master shows all customers, farmers and suppliers. Choose Add account or View and Edit profile. Expand Place, broker and account details to assign codes. Selecting a place copies its name into the village field. The optional identity and bank account fields accept only the last four digits. Keep full identifiers out of free text. Manage yearly opening balances through View.
3. Party Name Master shares the directory and focuses on customers and farmers. Search by phone, name, code or locality. Combined accounts appear in both customer and supplier views.
4. Item Master shares the product catalogue. Expand Technical code, wholesale pricing and item details. Selecting a technical code copies the technical name and available HSN. Review before saving. Set quantity openings through Inventory by batch. Independent opening stock valuation is unavailable.
5. Wholesale sales default to the wholesale rate when provided and otherwise use the normal selling rate. Taxable sales can use the item GST default. Verify the actual rate before posting. MRP, conversion, grace days and account codes are reference fields. They do not enforce prices, convert stock units or create accounting entries.

## Module 12 walkthrough

The dashboard follows the portal's category shortcuts and Sales / Purchase Data Retrieval flow. All records come from the selected local financial year.

- Under Sales Entry choose a retail or wholesale series for fertilizer, seed or pesticide. Point of sale remains available for any series. A shortcut preselects the series. You can still change it before adding items.
- Sales Return opens the original invoice search. Choose Open and Return items for eligible goods. Check the invoice and remaining quantities before confirming.
- Under Purchase Entry choose a category to limit new batch and source choices. Supplier payments and balances apply to the whole supplier. Use Purchases to work across all categories.
- View Sales and View Purchases search by reference, name, product, SKU or batch. From and Through include both dates. Clear filters restores the full year. Open a row for details and use the back button to keep the current search.
- Sales amounts show original invoices. Current balances include later activity. The Credit filter finds invoices with a balance at checkout even if settled later. Payment matches original tenders and subsequent collections. Refunds are separate.
- Supplier payments remain separate from bills. The payment filter uses the latest Cash book classification. Open a purchase for source document references and line values. Goods receipts are quantity-only.
- Save PDF or Save Excel exports the filtered rows. A purchase detail can also be exported on its own. The test copies contain private business data and are unencrypted.

## Module 11 walkthrough

Back up the closed workspace before upgrading. Sign in with the existing owner username and password. Select a financial year and choose Continue to System. New years start empty. The year button on the dashboard lets you switch. Inside a module, choose Dashboard to return. This flow follows the linked secure-billing-portal design at commit 729a8b7 while retaining the local database and owner account. The portal was used as a design reference only.

The dashboard uses local sales less returns and cancellations, billed purchases less returns, and positive net party balances. Today's and current-month figures are blank outside the selected financial year. Hover over a monthly bar to see amounts.

Choose GST reports under Reports. Pick a month or the whole year. Sales register includes signed credits and cancellations. HSN summary groups the original outward lines by HSN, GSTIN presence, mode, rate and unit. Cash collections and refunds do not change tax. Check missing codes and verify GST registration separately.

In Purchase register, review each bill and monetary return against its original document. Enter positive base and component amounts, including explicit zeros. The four fields must sum to the document total. Leave unsupported cases such as separate cess or other charges pending. Use Compare with GSTR-2B after checking the supplier, reference and date manually. Save the source or correction reason. Subsequent reviews replace the previous split in reports and keep its history. Purchase totals and inventory are unchanged.

Reconciliation compares net sales with HSN totals and shows book amounts less entered statement figures. It only covers documents in ShopDesk. There is no portal login, statement download, automatic matching, credit eligibility decision or return submission. These internal test exports are not filing templates. See the GST portal guides for [GSTR-1](https://tutorial.gst.gov.in/userguide/returns/Creation_of_Outward_Supplies_Return_in_GSTR-1.htm) and [GSTR-2B reconciliation](https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm).

## Module 10 walkthrough

Open a saved invoice. Choose A4 or 80 mm receipt paper and optionally type a footer. The footer and paper choice apply only to the current view. The original invoice stays unchanged. Receipt pages are 80 by 200 mm. Long receipts can span multiple pages. Match the printer driver paper size before printing.

Use Print for the system dialog, Save PDF for a local PDF or Save Excel for an XLSX workbook. Invoice follow-up documents use A4. Under Reports choose a report and the desired daily, monthly or expiry filter before saving. Under Cash book select Party ledger and a customer or supplier for a financial-year statement. Day book and Expenses also have export controls.

All files are test copies. Exports are unencrypted. Save them in a private folder. Excel files contain displayed values and headings, without live formulas. Currency cells are numeric where compatible with spreadsheet precision. Each export supports up to 50,000 rows. Use encrypted backups for recovery.

The Windows test generated invoice, receipt, sales, stock and statement PDFs and reopened sample workbooks to check figures and labels. It used temporary paths in place of the file picker. Physical printers have not been tested.

## Module 9 walkthrough

Close ShopDesk. Preserve a copy of the closed workspace before upgrading to database version 11. Use sample data and make a new encrypted snapshot after upgrading.

1. Choose a financial year under Business. Open Cash book and choose New voucher. Use Opening once for Cash and once for Bank. These amounts apply on 1 April. Without an opening the account starts at zero. Year openings do not carry forward automatically.
2. Choose the book date. Record operating costs as Expense. Use Deposit for cash paid into bank and Withdrawal for cash taken from bank. Other receipt and Other payment are for unrelated transactions only. Enter a reason, review and confirm. Check the Expenses tab for the annual register. Ordinary vouchers are permanent. An opposite transaction changes cash flow but does not remove the original expense.
3. Sales tenders, collections and refunds flow into the day book automatically. UPI and card are grouped with Bank on the transaction date. Actual bank settlement dates and fees can differ. Under Supplier method assign Cash or Bank to each supplier payment. Unassigned payments affect the party ledger immediately and are excluded from cash and bank until assigned. A warning marks provisional balances.
4. At the end of a day, choose Count and record physical cash. Difference equals counted cash less current book closing. Counts do not change balances or freeze a day. The next day starts with the book closing. Backdated activity can change earlier comparisons. The latest opening per account, count per date and method per payment apply. Earlier selections remain visible.
5. Party ledger displays the whole year for one customer, supplier or combined account. It uses the latest signed opening and lists invoice amounts separately from tenders. Positive balances are due to the shop. Negative balances are owed by the shop. Same-day rows are grouped by source and should not be used to infer exact posting time.

This local cash book does not send money, connect to banks or provide a full general ledger. Gross profit in Reports excludes these expenses. Automated checks covered daily carry, transfer direction, recovery, payment reassignment, split payments and a saved expense across restart.

## Module 8 walkthrough

Choose a financial year under Business. Overview displays totals for that year. Open Reports to inspect them. Switching between daily and monthly groups changes the rows while keeping the yearly totals. Dates without activity may be omitted.

- Sales include tax and rounding. Credits include returns and cancellations on their posting dates. Received includes original tenders and later collections. Refunds are shown separately.
- Purchase summary counts bills less returns. Supplier payments appear separately. Unbilled receipts affect inventory only.
- Stock & expiry shows selected-year quantities by batch. Expiry warnings compare against the computer date, including the next 30 days. The urgent filter includes positive stock only. The minimum list uses product totals.
- Outstanding shows unsettled accounts. Positive means money owed to the shop. Negative means money owed by the shop. Combined contacts use their latest signed opening once, plus unpaid sales after credits and collections, less unpaid purchases. Walk-in refunds appear separately. Check individual invoices before collecting or paying.
- Estimated gross profit uses each saved line’s GST-exclusive selling base less the purchase rate captured at posting, excluding GST. It excludes operating expenses. Missing, zero and pre-upgrade costs suppress affected estimates. This is a product-rate estimate, not batch-level inventory valuation.

Reports are read-only and use schema 11. The React and Electron tests exercised all five views in disposable profiles. Calculation tests include cross-month returns, combined balances, missing costs and walk-in refunds.

## Module 7 walkthrough

Close ShopDesk and keep an offline copy of the closed workspace before upgrading. Use sample data only.

1. Select the original financial year. Choose Invoices, then Open beside the sale. The original invoice retains its sale amounts. Use the current balance above it for follow-up payments.
2. Choose Return items for a full or partial return. Enter only quantities suitable for restocking. ShopDesk adds them to their original batches. For a whole sale entered in error, Cancel invoice restores all quantities and preserves the invoice number. Cancellation is unavailable after a return.
3. Enter the date and reason or payment reference. Dates must be chronological within the sale year. Review the effect on the balance, then confirm. Entries are permanent. Use View document for a printable test copy.
4. Credits reduce the outstanding amount first. For example, a sale of Rs 100 with Rs 60 received has Rs 40 due. Returning goods worth Rs 50 leaves Rs 10 to refund. Use Record refund after paying the customer. Use Collect payment for money actually received toward a positive balance. Neither action transfers money.
5. For a partial return the app allocates original discounted amounts and taxes by quantity. The final return reconciles rounding. Each event has its own number and appears in invoice history. Use a new encrypted backup after posting.

The settlement tests cover retries, stale balances, credit limits, tax allocation, failed stock updates and recovery. Electron generated an A4 credit note and reopened a settled invoice after restart. Physical printing remains untested.

Credit notes are test documents. Cancellation is local only. The design references [CGST Act section 34](https://upload.indiacode.nic.in/showfile?actid=AC_CEN_2_2_00042_201712_1517807328102&filename=a2017-12.pdf&type=actfile#page=44) and [CBIC Rule 53 in the 2022 compilation](https://cbic-gst.gov.in/pdf/amended-01012022-CGST-Rules-2017-Part-A.pdf#page=62). Validate current rules and documents before live use.

## Opening the project

The installed development copy is in D:\Billing Software\ShopDesk. Close the previous build before opening Open ShopDesk.cmd. This launcher needs the built project and local Electron dependencies. The native Electron test passed with a disposable Windows profile. Do not rely on this preview for live business records.

For a source checkout use Windows x64, Node 22.15 and npm 11 or a compatible runtime. Run these from the extracted project in PowerShell. Installation requires internet.

    npm.cmd ci
    node node_modules/electron/install.js
    npm.cmd test
    npm.cmd run smoke
    npm.cmd start

## Point of sale | Test workflow

Use a disposable workspace with sample records. Confirm ShopDesk 0.17.0 in the title bar. Back up the previous workspace with the application closed before first launch. The automatic upgrade creates schema 11. Reopening a restored older database can change the next invoice number. Reconcile numbering before any future live use.

1. Select a year under Business. Enter products and batches, then opening inventory or goods receipts. For GST examples enter the business address, GSTIN and relevant product HSN. Do not use a real customer for testing.
2. Open Point of sale. Select a category and retail or wholesale series before adding items. FR/FW, PR/PW and SR/SW represent fertilizer, pesticide and seed. OR/OW are for other products. The series has a separate annual sequence. Only one category is allowed per invoice. Wholesale initially uses the same master selling rate. Adjust each line manually as needed.
3. Select a named customer for credit, or a walk-in for full payment. Choose the date and tax treatment. Supply state is an explicit two-digit code followed by its name. Local and interstate modes check the code against the supplier GSTIN prefix. This simple consistency check cannot determine place of supply for complex transactions.
4. Press F2 to find a product, SKU, barcode or batch. Enter adds a single matching batch. Confirm lot dates, quantities and rates. Only positive available stock is shown. Expired and future-manufactured batches are rejected against the invoice date.
5. Enter rupee discounts on lines or the invoice. Enter the combined GST percentage on each line for a tax example. Choose inclusive or exclusive pricing. No tax rate catalogue is supplied. The default non-GST choice is a test mode, not a classification of the shop or product.
6. Record cash, UPI and card amounts. Fill remaining cash completes the total after the other tenders. No external payment is initiated or verified. A positive remainder is credit. For a named customer a defined credit limit is checked against unpaid sales plus the latest signed opening in that year. Record collections against individual invoices. Combined accounts have separate purchase and sale views. The opening is shared and these views should not be added together.
7. Review the totals and confirm once. The main process recalculates the amount, checks stock and credit, and commits a snapshot, recorded tenders, stock changes and audit event together. General journal entries remain outside this preview. Navigation discards an unposted basket.
8. Open Invoices to search by number, name or date. Print / PDF uses the system print dialog. Choose a PDF printer if available. The A4 test copy uses the saved snapshot. Reopening or printing does not post another sale. Physical and thermal printers have not been validated.
9. Create a new snapshot in Backups after upgrade. Version 7 covers sales across all years. Older formats cannot replace a workspace already containing sales. A restore replaces all selected-workspace records across years and makes a safety copy first.

### Calculation assumptions for review

Quantity and rate have three decimal places. Monetary amounts are stored as integer paise. The gross product is rounded half up to paise. Line discounts come first. The invoice discount is allocated by cumulative proportional shares, preserving the full invoice discount. This is a new policy. The historical first-line deduction pattern has not been reproduced as a live tax rule. Included tax uses discounted amount times rate divided by 100 plus rate. Additional tax uses discounted amount times rate divided by 100. Tax is rounded once per line. In local mode CGST receives the lower half and SGST receives any remaining paisa. Interstate mode records IGST. Optional final rounding uses the nearest rupee with ties upward. These candidate rules require approval against masked original invoices, applicable tax guidance and accounting review.

### Tax review boundary

Every invoice is labelled TEST COPY. This is not a certified GST invoicing system. The official references below informed serial numbering, visible particulars, discount recording, supply-state selection and the need for an e-invoice applicability decision. They do not establish a complete current rule set for this shop. Before live use check registration and scheme, product rates and exemptions, state and place of supply, HSN detail, recipient data, signatures, reverse charge, IRN and QR obligations, any agricultural licences, e-way bills and required invoice layouts. No IRP submission, QR code or GST filing is provided.

- [CBIC CGST Rules, Chapter VI, 2022 compilation](https://cbic-gst.gov.in/pdf/amended-01012022-CGST-Rules-2017-Part-A.pdf#page=56)
- [India Code CGST Act, section 15](https://www.indiacode.nic.in/bitstream/123456789/15689/5/A2017-12.pdf#page=26)
- [India Code IGST Act, sections 7, 8 and 10](https://upload.indiacode.nic.in/showfile?actid=AC_CEN_2_2_00043_201713_1517807328116&filename=a2017-13.pdf&type=actfile#page=10)
- [GST invoice registration portal, e-invoicing applicability](https://einvoice6.gst.gov.in/content/einvoice-mandate/)

## Purchasing workflow

Close the previous build, retain a backup and use Open ShopDesk.cmd. Check 0.17.0 in the title. Work in a test workspace until you have compared sample outputs against the existing registers. This version assumes physical receipt precedes billing and uses recorded supplier document amounts. No live bank connection or automated tax determination is included.

1. Choose the April–March year in Business. Add a supplier, product and batch. Enter any actual opening quantity before the first receipt for the batch. Do not manually increase stock for goods that will be received through Purchases.
2. Open Purchases and select a supplier. Goods receipt records a DC reference, document date, batch and positive quantity. Use Add line for other batches. Review, then confirm. This increases stock, leaves the payable unchanged and adds unbilled quantities.
3. Purchase bill matches one or more eligible DC lines, including partial quantities. Enter the final tax-inclusive line totals exactly as recorded by the supplier, in rupees with at most two decimals. Allocate any document-level adjustments across the lines before entry and verify that the review total equals the invoice. There is no separate GST split, input-credit report, unit-cost update or direct bill without receipt. Confirming increases the supplier balance and leaves stock unchanged.
4. Purchase return requires a reason. Select a DC for an unbilled return and a bill for a billed return. The former reduces the unbilled remainder only, with no monetary credit. For the latter enter the supplier credit amount. Both reduce on-hand stock. Return quantity is capped by the remaining source and current lot stock. Total credits cannot exceed the billed line value. A return against a billed quantity never reopens its DC.
5. Supplier payment records an external payment already made. Enter a unique payment reference, date and amount. A payment reduces the net supplier balance. Overpayment appears as supplier credit. Payments apply to the supplier overall. There is no per-invoice settlement allocation, automated payment, cashbook entry or general journal in this preview.
6. Review the supplier activity list, expandable line detail, pending DC quantities and balance. Positive opening credit plus bills less returns and payments gives the net amount owed. A debit opening reduces this figure. Opening values and activity are limited to the selected financial year. This version does not match across years or automatically bring prior DCs forward.
7. Dates must fall inside the selected financial year. Bills and returns cannot predate their source. Use a distinct reference for each supplier, year and document type. Case-only differences do not make a new reference. Stock timestamps reflect recording time. Check each review screen carefully. Use the previous entry lookup for eligible bills and receipts. Unsaved entries do not survive navigation.
8. Make a new format 7 snapshot after upgrading. It contains all years, purchases and sales links. Restoring replaces all years. Older versions are rejected when they would omit existing purchase records.

### Example for acceptance testing

Start with zero opening stock and a supplier credit opening of ₹300.50. Receive 10 units, bill 8 for ₹80.50 and return one billed unit for ₹10.50 credit. Expect 9 units on hand, 2 units pending billing, and ₹370.50 owed. Recording a ₹70.50 payment leaves ₹300.00 owed without changing stock.

## Customer and supplier workflow

1. Close the previous build and open ShopDesk 0.17.0. Select a financial year under Business. The upgrade creates new tables in the same workspace. Before using a new version, keep an offline copy of the closed workspace folder.
2. In Customers or Suppliers choose Add. Enter a name and a permanent account code such as C001. Select Farmer, Customer or Supplier. A combined type is visible in both lists and uses one net opening balance. Separate accounts may share a phone number. Optional contact numbers support 6–15 digits with spaces, parentheses, hyphen and a leading plus sign.
3. Enter village, mandal, address and optional GSTIN if needed. GSTIN receives a format check only. A blank credit limit means unset. Zero sets a zero limit. Credit limits apply to the profile across all periods. Avoid personal data during testing.
4. Search by name, account code, phone, village, mandal or GSTIN. Use Farmers only to narrow the customer list. View opens the account detail and Edit profile updates it. Changing the account type can move a record between lists.
5. Under View record the opening amount as of 1 April. Debit means the contact owes the shop. Credit means the shop owes the contact. Amounts use integer paise internally. A positive debit above the recorded credit limit shows a warning. The sales check includes opening debit less credit and unpaid sales for the selected year.
6. To correct an opening enter a replacement value and a reason. Only the latest revision applies. History remains visible. No value is carried forward automatically. Openings do not create journals, payments or invoices.
7. Back up after upgrading. Format 7 contains all years and revisions. The verification screen shows contact and revision counts. A format 3 or 4 snapshot cannot replace a populated contact list. Review counts before restoring a format 7 snapshot, which replaces the entire directory.

## Product and batch workflow

Close older ShopDesk windows before launching. Confirm ShopDesk 0.17.0 in the title bar. The next launch upgrades the local database to schema 11. Preserve an offline copy of the application data folder with ShopDesk closed before using this development preview.

1. Choose Business and select a financial year. Products and batch definitions are shared across years. Each year starts with no movements. Balances do not automatically roll forward.
2. In Products choose Add product. Enter a unique SKU, name, category, unit, purchase and selling rates and a low-stock threshold. Optional fields include technical name, manufacturer, HSN and barcode. HSN receives a format check only. The unit is fixed once a batch exists. Search by code, name, category, manufacturer, technical name, HSN or barcode. Edit updates the catalogue.
3. Under Inventory select the product, add a batch, and enter manufacture and expiry dates where available. Batch numbers are unique per product. Check dates before saving. Batch metadata editing is outside this release.
4. Select a batch. Opening stock is available only for its first movement in each year. Enter a positive quantity and a reason. Increase or decrease adjusts a count without creating a purchase or sale. To correct a mistake, enter a compensating movement with a reason. Stock cannot fall below zero. Movement timestamps reflect when entries were recorded. Rates and quantities support three decimal places.
5. Check Overview for low-stock and expiry counts. Low means at or below the product threshold. Expiry alerts cover positive balances expired or due within 30 days using the workstation date. On-hand counts include expired stock. Check individual batch dates before use.
6. Take a new backup after upgrading. Older format 3 snapshots contain no inventory. The app blocks restoring them over a populated catalogue. Format 4 snapshots cover products, batches and all years of stock movements. The preview shows total products and movements. Restoring replaces the complete inventory across years. A safety copy is created first in an existing workspace.

## Operating guide

1. Create a single owner account or sign in. Keep a secure record of your password. No default password is provided.
2. Open Business. Select the starting year for an April–March period, then save the business address, contact and optional GSTIN. GSTIN has a format check only. Changing year does not transfer balances, post entries or close books.
3. Optional inventory check uses an already extracted single year folder. It reads supported DBF headers and row flags and records a file hash and counts. The latest scan replaces the previous inventory in one transaction. The source files are read-only. No products, invoices or personal records are migrated. Files must have supported names and versions, with at most 500 tables and 64 MiB per file.
4. Open Backups and choose Back up now. The main process checks SQLite integrity and foreign keys, creates an encrypted logical snapshot, reads and authenticates it, then publishes the completed file. Check recovery history and use Open folder to copy a verified snapshot to a separate protected drive.
5. The timer checks once per minute. The first signed-in check creates a snapshot. Further checks run at hourly intervals while signed in and running. A failed automatic attempt retries after about five minutes. Refresh the history to see scheduled events. No backups run when the application is closed. Local copies have no automatic deletion policy. Monitor storage.
6. To verify, choose a local copy or browse to a .shopdesk file. Enter the password used when the backup was made. Check the shop, time, period count and staged table count before proceeding. Cancel leaves current records unchanged.
7. To restore the same workspace, supply the current owner password and type RESTORE. A verified safety snapshot is required before writes. The shop, profile, period list, latest staging inventory, stock records, contacts, opening revisions and purchase records and sales are replaced transactionally. Current credentials and activity history remain. Restore the safety copy the same way to undo.
8. On an empty installation use Recover from backup before creating an account. Verify with the historical password and set a new owner password. This retains the original username and snapshot activity. A populated installation rejects other workspace IDs. Do not delete an existing database to reach this screen.

## Coverage and limitations

The active database is workspace.sqlite in Electron userData, normally %APPDATA%\shopdesk. Keep the database, WAL and related files intact. The local database is not encrypted. The snapshot folder is workspace.sqlite.backups next to it. Snapshots use AES-256-GCM and a password-derived scrypt key. Old snapshots require their original password. There is no password bypass or external key escrow.

Snapshots are format version 11 and limited to 64 MiB. They cover owner name, business profile, years, DBF scan metadata, product catalogue, lots, movements, contacts, opening revisions, purchase documents, supplier payments, sales, payment splits, invoice snapshots, returns, cancellations, collections, refunds, cash vouchers, counts, supplier payment methods, GST reviews, master directories, linked details, stock links and audit history. Password hashes, archived staff data, recovery log and the legacy files are excluded. This is not a raw database image. Future business tables require explicit snapshot and migration upgrades. A damaged live database that cannot start requires separate recovery on a fresh installation. Do not overwrite the failed original.

## Implementation and QA

- shared/sales.ts provides exact calculations. desktop/sales.ts handles posting, annual sequencing, validation, movement links and snapshot restoration. src/sales.tsx provides the basket, invoice search and printing. tests/sales.cjs covers fractional amounts, tax modes, retry, stale master edits, stock rejection, credit checks, simulated failure and restore. React tests exercise sale and retrieval. The native Windows test also confirms a sale, reopens it, renders A4 PDF bytes in memory and retrieves the invoice after restart. No physical print was sent.

- desktop/purchases.ts owns schema 6, validation, duplicate request handling, source allocations and linked movements. desktop/store.ts commits each document with stock effects and audit history in one SQLite transaction. shared/payables.ts derives supplier balances using integer paise. src/purchases.tsx contains the review and register screens. tests/purchases.cjs covers multiple DCs, partial billing, duplicate submission, year boundaries, rejected returns, atomic rollback, supplier balances and recovery.

- desktop/parties.ts manages schema 5, account validation and opening revisions. src/parties.tsx provides both directories and the opening history. tests/parties.cjs covers duplicate contact numbers, codes, paise, year isolation, encrypted recovery and older snapshot protection.

- desktop/store.ts manages authorization and version 1 through 11 migration. Old staff records remain archived and cannot sign in. The first enabled legacy administrator is the owner.
- desktop/inventory.ts owns stock migration, scaled-integer validation, movement retry checks and restore validation. src/inventory.tsx contains Products, Inventory and Overview alerts.
- desktop/recovery.ts handles the profile, financial years, staging inventory, integrity checks, encryption, scheduling logic and transactional recovery.
- desktop/main.ts and desktop/preload.ts restrict file selection to native dialogs, schedule backups and expose named IPC methods. shared/types.ts defines contracts.
- src/recovery.tsx contains the Business and Backups screens. src/index.tsx integrates navigation, owner sign-in and first-run recovery.
- npm test passed the TypeScript and Rsbuild build, 60 backend cases and a React Testing Library flow with a temporary SQLite file. Cases include disabled legacy access, corrupted data, wrong password, wrong workspace, password rotation, safety copy, forced rollback, fresh recovery, simulated schedule and truncated DBF. A separate in-memory parser check covered annual DBFs and deletion flags.
- Native Playwright passed setup, product and stock entry, supplier creation, opening balance, DC, bill, return, resulting payable, backup, integrity check, restart and owner sign-in. Native file dialogs, real hour-long scheduling and recovery after actual power loss remain unverified. The separate React test includes a combined farmer and supplier, correction, credit warning, search, restore and reopen.

Inventory tests cover SKU and barcode collisions, date order, fixed units, duplicate requests, negative stock, year isolation, cross-year backup, safety rollback, format 3 protection and schema upgrade. The UI scenario adds a product and batch, records movements, checks a warning and recovers the history.

Tracker - Module 16 delivered. Active contacts, products and stock are in the billing workspace. Original invoices are linked to the year through the encrypted archive.

## Print preview

Choose Print to inspect pages locally, zoom, or save a PDF. Print… opens the Windows printer dialog, which may not display a second preview. Select the same paper size in your printer settings.

## Sales references

Sales display series/number per financial year. The starting point is the highest original sale number in each series. Original ShopDesk year-specific references remain searchable and link payments and stock movements. Old printed copies are unchanged.

## Sales entry update

Local CGST + SGST is the default. Choose IGST and enter the supply state for an interstate sale. Rates include GST. Enter GST in Products. A missing rate blocks adding an item. A saved zero is used as entered. If HSN is missing you can enter it for this invoice only. Payment mode is below the invoice items.

## Purchase entry
Search for a product on each line, then select the batch. A single eligible batch or source line is selected automatically. Bills and returns show the originating document beside each batch. GST % shows the current product rate for reference. Not set means the product needs a rate. Enter the supplier's final line total including tax. The displayed rate does not add a second tax charge.

## New batches during purchase entry
In Goods receipt, choose a product and click New batch. Enter a batch number and optionally the manufacture and expiry dates. Save and select batch keeps the receipt draft. Saved batches remain at zero stock until a receipt or stock movement is posted. Bills and returns use existing source lines.

## New products during purchase entry
On a goods receipt, type a name and click New product. Save the product to select it on the current line and load its GST percentage. Click New batch to enter the first batch. The product and batch stay in the catalogue even if you discard the receipt.

## Business Management
Open Business for shop details, GST, licences, banking and financial years. Edit the shop name in Business. My password controls startup sign-in. Passwords must have at least four characters. Keep a strong password for encrypted backups.
Enter the current password to disable or enable the prompt. With the prompt off, anyone using this Windows account can access ShopDesk after restarting it, even after sign-out. Windows protects the local unlock key. Changing the password enables the prompt again.

## Retail invoice lookup
In Invoice No, type a saved bill number such as 101 or FR/101 (older SV/FR/101 references also work). Press Enter or Tab, or click Open. Lookup uses the active financial year and retail series. Back to draft returns to the unfinished sale. Reset restores the next automatic invoice number. Lookup never renumbers posted bills.

Retail lookup opens the bill in the entry form. Review changes and confirm to update a ShopDesk bill. Its number is fixed. Stock, checkout payments and totals update together, and the prior invoice snapshot is retained. Bills with linked events are read-only.
For an imported sale, Save local copy stores a separate editable version for this lookup. View Sales continues to show the original. Copies are included in encrypted snapshots and do not affect stock, reports or balances.

## Previous purchase entries
Enter a saved supplier invoice or DC number in Purchase bill or Goods receipt. Press Enter or click Open previous entry. Choose the supplier and date if there are several matches. The search covers the active financial year across categories.
Review changes and confirm to replace the entry. The supplier and reference stay fixed. Bills update the amount owed and the allocation of receipts. Receipt edits replace the original stock increase. Linked returns, GST reviews, billed receipts and later movements on a receipt batch can prevent edits. Imported purchases open as local copies and never alter supplier or stock records.

## Batch reconciliation
Financial years stay separate. The importer supplements BATCH with numbered batches from the same year's SALES2 records. Historical line quantities never become opening stock. Dates are filled from consistent records only. Products without a matching legacy master are flagged for review. Sales lists all products in the selected category, with available stock first. A disabled batch cannot be used for the selected transaction. Manufacturing and expiry dates use day-month-year.

## Remaining stock and optional batch details
Within a financial year, receiving another batch leaves the earlier quantity available. In Sales enter the full quantity before Add Item. Automatic allocation uses the oldest eligible stock movements first, including replenishments, and splits lines as needed. Legacy closing stock uses import order where receipt chronology is unavailable. Selecting a particular batch limits the line to that batch.
In Goods receipt select the product and enter quantity directly. No batch is automatic for a product without batches and selectable for a product with numbered stock. In Inventory you can leave the number and dates empty. Reuse No batch for later receipts. Missing details print blank. To remove stock select the product and batch in Inventory, choose Remove stock, enter the quantity and reason, then Record movement. This retains the adjustment history.

## Print saved returns and vouchers
Open View Purchases, find a purchase return and choose Open. The A4 sheet lists the reason, supplier, quantities, source receipt or bill, and supplier credit. Imported returns display their recorded amount and original rate. Unbilled goods reduce stock without creating credit.
Open Cash book and choose Vouchers. Search by reference, date, note or supplier, then choose Open voucher. The list covers expenses, other receipts and payments, deposits, withdrawals and supplier payments. Opening balances and closing counts are excluded. Manual voucher references use the financial year and the beginning of the saved transaction ID. Supplier payments retain their original reference and use the latest assigned payment method.
Both views provide Print, Save PDF and Save Excel. Reprinting reads saved entries and current shop and supplier details. It does not post another transaction. The test-copy watermark remains.

## Compact sales and purchase entry

Use F2 for product search, F3 for customer or supplier, F4 for batch and F8 for the first enabled sales amount or purchase amount / note. Enter advances through fields. On sales, Enter moves from quantity to rate and Enter on rate adds the item. On purchases, Ctrl+Enter from quantity adds a line.

F5 starts a fresh draft after confirmation. Where available, F6 and F7 select the previous or next reference. Press Enter to open it.

F9 or Ctrl+S opens review. Check the totals and press F9 again to confirm or Esc to edit. On a new sale F10 requests print preview after confirmation. Ctrl+P opens printing on the saved document.

## Billing adjustments and late stock receipts

New sales default to full cash and nearest-rupee rounding. UPI also fills the full total. Tick additional methods to split payment, including Credit for a named customer. Existing bills retain saved rounding and payment amounts.

Fertilizer sales support GST-inclusive Hamali, freight and other charges. Charges and bill discount are allocated proportionally to each item after its item discount. Line taxes and returns use the allocated amounts. Missing batch numbers and dates print blank.

Allow sale before stock receipt is optional. Automatic allocation uses the oldest eligible stock, then puts the shortfall against unnumbered stock when possible. Manually selecting a batch keeps the shortage there. A goods receipt in the same batch and financial year offsets it. For another incoming batch, select Inventory → Stock Status → Batch shortages, select the product and negative batch, choose the incoming batch and quantity, and click Match shortage. Matching records two inventory movements without rewriting the invoice. Verify the batch before matching.

## Purchase bills and payment controls

Purchase bill is the default. A direct bill adds stock and updates supplier balances on confirmation. For previously received goods select Match existing goods receipt before adding items. This links the bill to the receipt without adding stock twice. In Purchase bill, enter GST-inclusive line amounts before discounts and charges. Item discounts are applied first. Hamali, freight, other charges and the bill discount are shared proportionally by the remaining line values. New bills round to the nearest rupee by default. The final amounts feed supplier balances and the purchase register. Reopening an older bill without stored adjustments preserves its original amount.

Cash is checked initially. Tick UPI, Card or Credit to enable its amount field. Enter a partial amount and the other checked method balances the difference. For a single payment method leave only that method checked. Credit requires a named customer. F8 focuses the first enabled amount.

## Purchase payments

Cash covers new purchase bills by default. Check UPI, Card or Credit to split a payment. A smaller single payment carries the remainder as credit. Check Credit before entering multiple partial payments to leave the balance due. The unpaid amount increases supplier dues. Use Supplier payment for subsequent payments only. UPI and card are recorded against Bank. Bills saved before these controls were added retain the original full amount payable and their separate payment records.

On hand is the selected batch balance in the active financial year. A shortage appears separately when this balance is negative. Quantity is the amount being purchased.
