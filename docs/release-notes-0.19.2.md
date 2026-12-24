# ShopDesk 0.19.2 release notes

[Return to the project overview](../README.md)

This release completes the credit note, refund receipt, payment receipt and cancellation record. The database format and all calculations are unchanged. Install it over 0.18.0 or later. The notes for [0.19.1](release-notes-0.19.1.md) still apply.

## Changed

- All four documents now use the same layout as the bill, with your logo, GSTIN, state and licence number.
- They show the customer's GSTIN and place of supply, the original invoice number and date, the amount in words and a signature line.
- Credit notes and cancellation records show the HSN code, GST rate, tax and amount for each item, and the tax totals.
- Payment and refund receipts show the invoice total, the balance after the entry and the payment method. Refund receipts also have a line for the customer's signature.
- Documents for earlier entries use the new layout when you open them again. The saved entries are not changed.
