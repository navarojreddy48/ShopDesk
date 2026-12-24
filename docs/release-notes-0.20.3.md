# ShopDesk 0.20.3 release notes

[Return to the project overview](../README.md)

Six items now fit on a half-page retail bill. Calculations, saved entries and the database format are unchanged. Install it over 0.18.0 or later. The notes for [0.20.2](release-notes-0.20.2.md) still apply.

## Changed

- A retail bill that is too tall for half a page is set closer in up to four steps before it moves to full A4. Type goes from 9 point to 8.5, 8, 7.5 and at most 7 point. Each bill uses the largest size that fits.
- From the second step, the totals print in two columns with the signature under them.
- Half-page bills start 5 mm from the paper edge instead of 6 mm.
- Bills that already fitted keep their size and layout.
