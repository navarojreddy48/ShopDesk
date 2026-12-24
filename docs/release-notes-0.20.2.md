# ShopDesk 0.20.2 release notes

[Return to the project overview](../README.md)

Bills now print only what applies to them. Calculations, saved entries and the database format are unchanged. Install it over 0.18.0 or later. The notes for [0.20.1](release-notes-0.20.1.md) still apply.

## Changed

- **No UPI code.** The UPI QR code, its text and the UPI ID setting are gone from bills. UPI is still a payment method, and a UPI payment still prints as received.
- The **Discount** column prints only when the bill has a discount. It is headed **Charges** when the bill has only freight, hamali or other charges. An item without either is left blank.
- **Gross** prints only when a discount or charge changes the total, and **Due at sale** only when something is due.
- The note about shared charges names only the charges on that bill.
- Exempt goods show a dash instead of zero tax in the HSN summary.
- **Balance now** still prints as zero after a later payment, return or cancellation, because it shows that nothing more is owed.
