# ShopDesk 0.19.1 release notes

[Return to the project overview](../README.md)

This release fixes gaps found in a second audit. The database format is unchanged. Install it over 0.18.0 or 0.19.0. The notes for [0.19.0](release-notes-0.19.0.md) still apply.

## Fixed

- **Going back to an earlier version** could repeat bill numbers that were already printed. ShopDesk now remembers them and asks you to confirm. Version 0.18.0 cannot remember them, so the numbers are shown for you to write down.
- **Restoring an old backup after 31 March** could restart the new year's bills at 1. Billing in the new year now waits for the last printed numbers too.
- **Locked books** still allowed stock changes in a locked year and new GST reviews of locked purchase bills.
- **Official billing** accepted an off-PC copy on the same disk as ShopDesk. It now needs another disk.
- **Last printed numbers** accepted a mistyped number, which could never be lowered. Skipping more than 1,000 numbers now needs a tick.
