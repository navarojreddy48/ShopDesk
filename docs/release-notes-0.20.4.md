# ShopDesk 0.20.4 release notes

[Return to the project overview](../README.md)

Screens no longer repeat what is already visible. Bills, calculations, saved entries and the database format are unchanged. Install it over 0.18.0 or later. The notes for [0.20.3](release-notes-0.20.3.md) still apply.

## Changed

- The line with the shop name, report and year no longer shows above reports, the cash book, GST reports and sales or purchase history. Prints, PDFs and Excel files still carry it, with the test-copy label where it applies.
- The financial year is written one way everywhere, such as 2026–27.
- Repeated headings, labels and notes are removed from the sign-in, dashboard, history, stock, activity, business and backup screens.
- Excel files no longer repeat the title row.

## Fixed

- The dashboard profit chart had two notes that disagreed about the purchase rate. It uses the rate saved with each sale, and now says so once.
- Stock review prints now name the shop and the financial year.
