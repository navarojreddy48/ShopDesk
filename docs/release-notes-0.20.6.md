# ShopDesk 0.20.6 release notes

[Return to the project overview](../README.md)

Billing a customer now takes one step to save and print. Calculations and saved entries are unchanged. Install it over 0.18.0 or later. The notes for [0.20.5](release-notes-0.20.5.md) still apply.

## Changed

- **Save & Print**, or F10, saves the bill, sends it to the printer without a preview or Windows dialog, and opens the next bill.
- A confirmation appears only for a bill that is below cost, dated in the future or a likely repeat.
- Business → Invoice printing has a **Bill printer** choice. It stays on this PC and is not part of backups.
- Print on a saved bill or receipt goes straight to the printer. **Preview** shows it first.
- The test-copy label is removed from bills, receipts, reports, Excel files and the dashboard.

## Know before you bill

Without the label, a bill made before **Start official billing** looks the same as an official one, but it can still be edited and is not checked for every official detail. Bills printed earlier keep the label on paper. Reprints do not.
