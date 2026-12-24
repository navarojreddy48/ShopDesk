# ShopDesk 0.20.0 release notes

[Return to the project overview](../README.md)

This release acts on the bill review of version 0.19.2. Install it over 0.18.0 or later. The notes for [0.19.2](release-notes-0.19.2.md) still apply.

## Before you update

The database format changes from 12 to 13. ShopDesk makes a verified copy first. Earlier versions cannot open the updated records or backups made by this version. To go back, use **Backups → Go back to an earlier version** before running the earlier installer.

## Changed

- **Half-page retail bills.** Retail bills print on half an A4 sheet. A second retail bill or the shop copy can share the sheet. A bill that does not fit prints on full A4. If your paper setting was A4, the update changes it to half page for retail. Wholesale bills stay on full A4.
- **Official bills are locked.** They cannot be edited after they are saved. Correct them with a cancellation or return.
- **Equal CGST and SGST.** Both are now calculated the same way, so they always match. With GST-inclusive prices the bill total does not change. With prices that exclude GST, a line total can differ by one paisa from the earlier method.
- **Exact credits.** A returned item is credited at the price paid. Earlier versions could add a paisa.
- **Part paid** is a separate status from Unpaid.
- **Bills of Supply** no longer show taxable value, CGST, SGST or "GST inclusive". They state that no GST is charged. Bills with both kinds of goods show taxable and exempt values separately.
- **Freight, hamali and other charges** show the share added to each item.
- Unused payment methods and zero amounts are left out. Bank details and the payment code appear only when money is due, and the payment code only on the customer's copy.
- Pages after the first show the bill number and page count. Totals, payment code and signature stay together.
- Refund receipts name the credit note. Receipts show the balance before and after the entry. Cancellation records show when they were recorded.
- Official bills to a GSTIN holder need the customer's address, and official bills of ₹50,000 or more need the customer's name and address. Bills above ₹50,000 show an e-way bill reminder on screen.

## Unchanged

Saved bills and credit notes keep their amounts and still pass every check. They use the new layout when you open them again.
