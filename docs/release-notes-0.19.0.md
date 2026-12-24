# ShopDesk 0.19.0 release notes

[Return to the project overview](../README.md)

## Before you update

- Choose **Back up now** in the version you use today.
- The database format changes from 11 to 12. ShopDesk makes a verified copy first and stops if it cannot.
- Version 0.18.0 cannot open the updated database. To return, use **Backups → Go back to an earlier version**, then run the earlier installer.
- The installer is not code-signed, so Windows may show a warning.

## New

- **Official billing:** a checklist with the accountant's name and approval date removes the test-copy label from new bills.
- **Invoice format:** title, state code, licence number, amount in words, HSN summary, optional bank details and extra copies.
- **Reversals:** wrong vouchers, collections and refunds are cancelled by a linked opposite entry.
- **Opening balances:** all dues in one table with totals.
- **Copy outside this PC:** a daily encrypted copy to a drive you choose, with a warning when it is missed.
- **Safety & settings:** idle lock, books lock, last printed numbers, Aadhaar erasing and a support file without customer data.
- **HSN & rates:** a list for your accountant.

## Changed behaviour

- Expired stock can no longer be sold, even on a bill with an earlier date.
- Full Aadhaar numbers are no longer collected. Saved ones stay until you erase them. Older backups may still contain them.
- Entries on a day whose cash was counted need a reason.
- After a restore, billing waits until you confirm the last printed numbers.
- The screen locks after 10 minutes without use.
- Print settings are saved with your records instead of on the device.
- An 80 mm receipt is one page as long as the bill.

## Checks only you can complete

| Check | How | Who |
| --- | --- | --- |
| Invoice and GST approval | Print a sample bill and send the HSN & rates list. Ask about returns and supplier bills that cross 31 March, and about the one-paisa difference that can appear between CGST and SGST on tax-inclusive prices | Accountant |
| Opening dues, cash and bank | Enter them and compare the totals with the old books | Owner |
| Stock count | Inventory → Physical count | Owner |
| Printer | Print one A4, one A5 and one 80 mm bill, and check margins, cutting and the QR code | Owner |
| UPI | Scan the QR on a small bill and confirm the payee and amount | Owner |
| Another PC | Install, restore a USB copy with the backup password, and compare totals | Owner |
| Signing certificate | Buy one, then follow the signing steps in the README | Owner |
