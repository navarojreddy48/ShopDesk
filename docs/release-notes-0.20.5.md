# ShopDesk 0.20.5 release notes

[Return to the project overview](../README.md)

These changes follow the accountant's answers to the bill samples. Calculations and saved entries are unchanged. Install it over 0.18.0 or later. The notes for [0.20.4](release-notes-0.20.4.md) still apply.

## Changed

- Fertilizer bills print the brand name when the product has one in its Manufacturer field, and a line for the purchaser's signature. The brand prints on bills saved from this version on.
- New official fertilizer bills need the customer's name, a village or address, and the shop's licence number. This follows Form M of the Fertiliser (Control) Order, 1985.
- An official bill for a customer with a GSTIN cannot mix items with GST and items without GST. ShopDesk asks for two bills.
- A return of last year's sale dated after 30 November shows a reminder that GST can usually no longer be reduced.
- Start official billing accepts the accountant's name or initials.

Test copies can still be made without these details.

## Going back

Earlier versions cannot restore a backup that contains a fertilizer bill with a brand name. Use Backups → Go back to an earlier version if you need 0.20.4.
