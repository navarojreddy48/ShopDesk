# ShopDesk 0.20.7 release notes

[Return to the project overview](../README.md)

Stock without a batch number is kept and shown correctly, and new bills allow negative stock. Install it over 0.18.0 or later. The notes for [0.20.6](release-notes-0.20.6.md) still apply.

## Changed

- Batch lists, bills being entered, stock counts and reports say **No batch** where they were empty or showed an internal code. Printed bills still leave it out.
- Stock without a batch number or dates no longer joins a blank batch that has dates, so it cannot take over the wrong Mfg or Exp date.
- A product can have several blank batches with different dates.
- A purchase of a product that has only numbered batches asks for the batch. It no longer picks the old batch by itself.
- Mfg and Exp dates are marked optional. Either, both or neither can be entered.
- **Allow negative stock** is ticked on every new bill. It was called Allow sale before stock receipt. Untick it on a bill to stop at the recorded stock.

## Know before you bill

With negative stock allowed, a mistyped quantity is not stopped. The item shows how far short the stock will be. A bill saved before this version keeps its batch and dates as printed.
